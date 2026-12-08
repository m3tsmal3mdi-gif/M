import {
  type CanActivate,
  type ExecutionContext,
  HttpStatus,
  Injectable,
  Logger,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { AuditAction, AuditOutcome } from "@prisma/client";
import type { Request, Response } from "express";

import { AuditReason, AuditService } from "../audit/audit.service";
import { ApiException } from "../common/errors/api-error";
import { ErrorCode } from "../common/errors/error-codes";
import { requestIdOf } from "../common/http/request-id";
import { IS_PUBLIC_KEY } from "../identity/public.decorator";
import { sessionOf } from "../identity/request-session";
import type { Role } from "./roles";
import { ROLES_KEY } from "./roles.decorator";

/**
 * Global guard, after authentication: the role of the caller's session must be one of the roles
 * the endpoint declares with {@link Roles}. Endpoints that declare none are refused (least
 * privilege, article 39). Checked on the server for every request (articles 9 and 38); every
 * refusal is written to the audit log (article 54).
 */
@Injectable()
export class RolesGuard implements CanActivate {
  private readonly logger = new Logger("Access");

  constructor(
    private readonly reflector: Reflector,
    private readonly audit: AuditService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean | undefined>(IS_PUBLIC_KEY, targets) === true) {
      return true;
    }

    const http = context.switchToHttp();
    const request = http.getRequest<Request>();
    const session = sessionOf(request);
    if (session === undefined) {
      // The authentication guard runs first; reaching here without a session is a wiring bug.
      throw new ApiException(HttpStatus.UNAUTHORIZED, ErrorCode.Unauthenticated);
    }

    const allowed = this.reflector.getAllAndOverride<readonly Role[] | undefined>(
      ROLES_KEY,
      targets,
    );
    if (allowed === undefined) {
      this.logger.warn({
        message: "Endpoint declares no roles and is refused",
        route: routeOf(request),
      });
    }
    if (allowed?.includes(session.role) === true) {
      return true;
    }

    await this.audit.recordRejection({
      action: AuditAction.access_denied,
      outcome: AuditOutcome.failure,
      actorUserId: session.userId,
      role: session.role,
      reason: AuditReason.RoleNotHeld,
      route: routeOf(request),
      requestId: requestIdOf(http.getResponse<Response>()),
    });
    throw new ApiException(HttpStatus.FORBIDDEN, ErrorCode.Forbidden);
  }
}

/** The matched route pattern, never the actual path: ids in it are not logged. */
function routeOf(request: Request): string {
  const route = (request.route as { path?: unknown } | undefined)?.path;
  return `${request.method} ${typeof route === "string" ? route : "unknown"}`;
}
