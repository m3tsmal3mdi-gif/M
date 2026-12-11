import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import {
  ApiCookieAuth,
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import type { Request, Response } from "express";

import { AnyRole } from "../access/roles.decorator";
import { ApiErrorResponse } from "../common/errors/api-error";
import { ErrorCode } from "../common/errors/error-codes";
import { requestIdOf } from "../common/http/request-id";
import { APP_CONFIG, type AppConfig } from "../config/app-config";
import { ApiException } from "../common/errors/api-error";
import { AuditAction, AuditOutcome } from "@prisma/client";
import { AuditReason, AuditService } from "../audit/audit.service";
import { SessionView, SignInInput, SignInResult } from "./identity.dto";
import { IdentityService } from "./identity.service";
import { Public } from "./public.decorator";
import { SignInRateLimitGuard } from "./sign-in-rate-limit.guard";
import { CurrentSession } from "./request-session";
import {
  isAllowedOrigin,
  SESSION_COOKIE,
  SESSION_LIFETIME_MS,
  sessionCookieOptions,
} from "./session-token";
import type { AuthenticatedSession } from "./session.service";

@ApiTags("identity")
@Controller({ path: "identity", version: "1" })
export class IdentityController {
  constructor(
    private readonly identity: IdentityService,
    private readonly audit: AuditService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  @Post("sign-in")
  @Public()
  @UseGuards(SignInRateLimitGuard)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "الدخول بحساب Google إلى إحدى الواجهات الأربع",
    description:
      "يتحقق الخادم من رمز Google، ثم من أن الحساب مسجل في المعهد ويملك الدور المختار. لا يُنشأ مستخدم ولا دور عند الدخول.",
  })
  @ApiOkResponse({ type: SignInResult })
  @ApiUnauthorizedResponse({ type: ApiErrorResponse, description: "رمز Google غير صالح" })
  @ApiForbiddenResponse({
    type: ApiErrorResponse,
    description: "الحساب غير مسجل في المعهد، أو لا يملك الدور المختار",
  })
  @ApiTooManyRequestsResponse({
    type: ApiErrorResponse,
    description: "محاولات دخول كثيرة من العنوان نفسه. الترويسة Retry-After تذكر الثواني الباقية",
  })
  @ApiServiceUnavailableResponse({
    type: ApiErrorResponse,
    description: "الدخول بحساب Google غير مهيأ، أو تعذر الوصول إلى مفاتيح Google",
  })
  async signIn(
    @Body() input: SignInInput,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<SignInResult> {
    const requestId = requestIdOf(response);
    // The web client receives a cookie, so only the allowed origins may ask for one.
    if (input.platform === "web" && !isAllowedOrigin(request.headers.origin, this.config)) {
      await this.audit.recordRejection({
        action: AuditAction.sign_in,
        outcome: AuditOutcome.failure,
        role: input.role,
        reason: AuditReason.UntrustedOrigin,
        requestId,
      });
      throw new ApiException(HttpStatus.FORBIDDEN, ErrorCode.Forbidden);
    }

    const signedIn = await this.identity.signIn({
      idToken: input.idToken,
      role: input.role,
      requestId,
    });
    const session: SessionView = {
      userId: signedIn.userId,
      role: signedIn.role,
      roles: [...signedIn.roles],
      expiresAt: signedIn.expiresAt.toISOString(),
      ...(signedIn.name === null ? {} : { name: signedIn.name }),
    };

    if (input.platform === "web") {
      response.cookie(
        SESSION_COOKIE,
        signedIn.token,
        sessionCookieOptions(this.config, SESSION_LIFETIME_MS),
      );
      return { session };
    }
    return { session, token: signedIn.token };
  }

  @Get("session")
  @AnyRole()
  @ApiBearerAuth()
  @ApiCookieAuth(SESSION_COOKIE)
  @ApiOperation({ summary: "الجلسة الحالية: المستخدم والواجهة التي دخل إليها" })
  @ApiOkResponse({ type: SessionView })
  @ApiUnauthorizedResponse({ type: ApiErrorResponse, description: "لا جلسة، أو انتهت" })
  async current(@CurrentSession() session: AuthenticatedSession): Promise<SessionView> {
    const name = await this.identity.nameOf(session.userId);
    return {
      userId: session.userId,
      role: session.role,
      roles: [...session.roles],
      expiresAt: session.expiresAt.toISOString(),
      ...(name === null ? {} : { name }),
    };
  }

  @Post("sign-out")
  @AnyRole()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth()
  @ApiCookieAuth(SESSION_COOKIE)
  @ApiOperation({ summary: "الخروج: تُلغى الجلسة في الخادم" })
  @ApiNoContentResponse()
  @ApiUnauthorizedResponse({ type: ApiErrorResponse, description: "لا جلسة، أو انتهت" })
  async signOut(
    @CurrentSession() session: AuthenticatedSession,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.identity.signOut(session, requestIdOf(response));
    response.clearCookie(SESSION_COOKIE, sessionCookieOptions(this.config));
  }
}
