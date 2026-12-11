import {
  type CanActivate,
  type ExecutionContext,
  HttpStatus,
  Inject,
  Injectable,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Request, Response } from "express";

import { ApiException } from "../common/errors/api-error";
import { ErrorCode } from "../common/errors/error-codes";
import { APP_CONFIG, type AppConfig } from "../config/app-config";
import { IS_PUBLIC_KEY } from "./public.decorator";
import { attachSession } from "./request-session";
import {
  isTrustedCookieRequest,
  readSessionToken,
  SESSION_COOKIE,
  SESSION_LIFETIME_MS,
  sessionCookieOptions,
} from "./session-token";
import { SessionService } from "./session.service";

/**
 * Global guard: every request needs a valid session, except on endpoints marked {@link Public}.
 * Runs before the roles guard. Authentication only: what the session may do is the roles guard's
 * decision (article 43).
 */
@Injectable()
export class AuthenticationGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: SessionService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean | undefined>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic === true) {
      return true;
    }

    const http = context.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();

    const found = readSessionToken(request);
    if (found === null) {
      throw new ApiException(HttpStatus.UNAUTHORIZED, ErrorCode.Unauthenticated);
    }
    if (found.source === "cookie" && !isTrustedCookieRequest(request, this.config)) {
      throw new ApiException(HttpStatus.FORBIDDEN, ErrorCode.Forbidden);
    }

    const session = await this.sessions.authenticate(found.token);
    if (session === null) {
      if (found.source === "cookie") {
        response.clearCookie(SESSION_COOKIE, sessionCookieOptions(this.config));
      }
      throw new ApiException(
        HttpStatus.UNAUTHORIZED,
        ErrorCode.Unauthenticated,
        "انتهت الجلسة. سجّل الدخول من جديد.",
      );
    }
    if (session.refreshed && found.source === "cookie") {
      response.cookie(
        SESSION_COOKIE,
        found.token,
        sessionCookieOptions(this.config, SESSION_LIFETIME_MS),
      );
    }

    attachSession(request, session);
    return true;
  }
}
