import { Body, Controller, Delete, Param, Put, Res } from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import type { Response } from "express";

import { ApiErrorResponse } from "../common/errors/api-error";
import { requestIdOf } from "../common/http/request-id";
import { CurrentSession } from "../identity/request-session";
import { SESSION_COOKIE } from "../identity/session-token";
import type { AuthenticatedSession } from "../identity/session.service";
import { GrantRoleInput, UserRoleParams, UserRolesView } from "./access.dto";
import { AccessService } from "./access.service";
import { Role } from "./roles";
import { Roles } from "./roles.decorator";

/**
 * Granting roles by email and revoking them by user id. In phase 01 only the owner may do either
 * (D-017). Both
 * operations are idempotent, so a repeated request cannot apply a change twice (article 48).
 */
@ApiTags("access")
@ApiBearerAuth()
@ApiCookieAuth(SESSION_COOKIE)
@ApiUnauthorizedResponse({ type: ApiErrorResponse, description: "لا جلسة، أو انتهت" })
@ApiForbiddenResponse({ type: ApiErrorResponse, description: "الجلسة ليست بدور المالك" })
@Controller({ path: "access", version: "1" })
@Roles(Role.owner)
export class AccessController {
  constructor(private readonly access: AccessService) {}

  @Put("roles")
  @ApiOperation({
    summary: "منح دور لشخص ببريده (المالك فقط)",
    description:
      "إن لم يكن البريد مسجلاً يُسجَّل به مستخدم جديد دون ربط بحساب Google، ويُربط عند أول دخول له. تكرار الطلب لا يغيّر شيئاً.",
  })
  @ApiOkResponse({ type: UserRolesView })
  async grant(
    @Body() input: GrantRoleInput,
    @CurrentSession() session: AuthenticatedSession,
    @Res({ passthrough: true }) response: Response,
  ): Promise<UserRolesView> {
    const result = await this.access.grant({
      actorUserId: session.userId,
      email: input.email,
      role: input.role,
      requestId: requestIdOf(response),
    });
    return { userId: result.userId, roles: result.roles };
  }

  @Delete("users/:userId/roles/:role")
  @ApiNotFoundResponse({ type: ApiErrorResponse, description: "المستخدم غير موجود" })
  @ApiOperation({ summary: "سحب دور من مستخدم (المالك فقط). لا يُسحب دور آخر مالك" })
  @ApiOkResponse({ type: UserRolesView })
  @ApiConflictResponse({ type: ApiErrorResponse, description: "سحب دور آخر مالك في النظام" })
  async revoke(
    @Param() params: UserRoleParams,
    @CurrentSession() session: AuthenticatedSession,
    @Res({ passthrough: true }) response: Response,
  ): Promise<UserRolesView> {
    const roles = await this.access.revoke({
      actorUserId: session.userId,
      userId: params.userId,
      role: params.role,
      requestId: requestIdOf(response),
    });
    return { userId: params.userId, roles };
  }
}
