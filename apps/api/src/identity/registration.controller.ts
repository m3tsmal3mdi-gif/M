import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Res,
  UseGuards,
} from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import type { Response } from "express";

import { Role } from "../access/roles";
import { Roles } from "../access/roles.decorator";
import { ApiErrorResponse } from "../common/errors/api-error";
import { requestIdOf } from "../common/http/request-id";
import { Public } from "./public.decorator";
import {
  GoogleRegistrationInput,
  ListRegistrationsQuery,
  PasswordRegistrationInput,
  RegistrationPageView,
  RegistrationParams,
  RegistrationResult,
  REGISTRATIONS_PAGE_SIZE_DEFAULT,
} from "./registration.dto";
import { RegistrationService } from "./registration.service";
import { CurrentSession } from "./request-session";
import { SESSION_COOKIE } from "./session-token";
import type { AuthenticatedSession } from "./session.service";
import { SignInRateLimitGuard } from "./sign-in-rate-limit.guard";

/**
 * Students creating their own account (D-027), and the owner accepting or rejecting it (D-028).
 * Registering opens no session: the account waits, without any role, for the owner.
 */
@ApiTags("registration")
@Controller({ path: "registration", version: "1" })
export class RegistrationController {
  constructor(private readonly registration: RegistrationService) {}

  @Post("google")
  @Public()
  @UseGuards(SignInRateLimitGuard)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: "إنشاء حساب طالب بحساب Google",
    description: "الاسم والبريد من حساب Google. ينتظر الحساب قبول الإدارة ولا يُمنح دوراً قبله.",
  })
  @ApiCreatedResponse({ type: RegistrationResult })
  @ApiBadRequestResponse({ type: ApiErrorResponse, description: "بيانات غير صالحة" })
  @ApiUnauthorizedResponse({ type: ApiErrorResponse, description: "رمز Google غير صالح" })
  @ApiConflictResponse({ type: ApiErrorResponse, description: "الحساب مسجل بالفعل" })
  @ApiTooManyRequestsResponse({ type: ApiErrorResponse, description: "محاولات كثيرة" })
  @ApiServiceUnavailableResponse({ type: ApiErrorResponse, description: "Google غير متاح" })
  async withGoogle(
    @Body() input: GoogleRegistrationInput,
    @Res({ passthrough: true }) response: Response,
  ): Promise<RegistrationResult> {
    await this.registration.registerWithGoogle(input, requestIdOf(response));
    return { status: "pending" };
  }

  @Post("password")
  @Public()
  @UseGuards(SignInRateLimitGuard)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: "إنشاء حساب طالب بالبريد وكلمة المرور (D-027)",
    description: "تُحفظ كلمة المرور مجزأة. ينتظر الحساب قبول الإدارة ولا يُمنح دوراً قبله.",
  })
  @ApiCreatedResponse({ type: RegistrationResult })
  @ApiBadRequestResponse({ type: ApiErrorResponse, description: "بيانات غير صالحة" })
  @ApiConflictResponse({ type: ApiErrorResponse, description: "البريد مسجل بالفعل" })
  @ApiTooManyRequestsResponse({ type: ApiErrorResponse, description: "محاولات كثيرة" })
  async withPassword(
    @Body() input: PasswordRegistrationInput,
    @Res({ passthrough: true }) response: Response,
  ): Promise<RegistrationResult> {
    await this.registration.registerWithPassword(input, requestIdOf(response));
    return { status: "pending" };
  }

  @Get("students")
  @Roles(Role.owner)
  @ApiBearerAuth()
  @ApiCookieAuth(SESSION_COOKIE)
  @ApiOperation({
    summary: "طلبات تسجيل الطلاب (المالك فقط)",
    description: "بحالة واحدة، الأقدم أولاً، مقسمة إلى صفحات. للقراءة فقط.",
  })
  @ApiOkResponse({ type: RegistrationPageView })
  @ApiUnauthorizedResponse({ type: ApiErrorResponse, description: "لا جلسة، أو انتهت" })
  @ApiForbiddenResponse({ type: ApiErrorResponse, description: "الجلسة ليست بدور المالك" })
  async list(@Query() query: ListRegistrationsQuery): Promise<RegistrationPageView> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? REGISTRATIONS_PAGE_SIZE_DEFAULT;
    const result = await this.registration.list(query.status ?? "pending", page, pageSize);
    return { ...result, page, pageSize };
  }

  @Post("students/:userId/accept")
  @Roles(Role.owner)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth()
  @ApiCookieAuth(SESSION_COOKIE)
  @ApiOperation({ summary: "قبول طلب تسجيل: يُمنح دور الطالب (المالك فقط، D-028)" })
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ type: ApiErrorResponse, description: "لا طلب بهذا المعرّف" })
  @ApiConflictResponse({ type: ApiErrorResponse, description: "حُسم الطلب من قبل" })
  async accept(
    @Param() params: RegistrationParams,
    @CurrentSession() session: AuthenticatedSession,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.registration.decide(params.userId, true, session.userId, requestIdOf(response));
  }

  @Post("students/:userId/reject")
  @Roles(Role.owner)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth()
  @ApiCookieAuth(SESSION_COOKIE)
  @ApiOperation({ summary: "رفض طلب تسجيل (المالك فقط، D-028)" })
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ type: ApiErrorResponse, description: "لا طلب بهذا المعرّف" })
  @ApiConflictResponse({ type: ApiErrorResponse, description: "حُسم الطلب من قبل" })
  async reject(
    @Param() params: RegistrationParams,
    @CurrentSession() session: AuthenticatedSession,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.registration.decide(params.userId, false, session.userId, requestIdOf(response));
  }
}
