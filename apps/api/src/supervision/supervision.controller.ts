import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Put,
  Res,
} from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import type { Response } from "express";

import { Role } from "../access/roles";
import { Roles } from "../access/roles.decorator";
import { ApiErrorResponse } from "../common/errors/api-error";
import { requestIdOf } from "../common/http/request-id";
import { CurrentSession } from "../identity/request-session";
import { SESSION_COOKIE } from "../identity/session-token";
import type { AuthenticatedSession } from "../identity/session.service";
import { AddScopeInput, ScopeParams, ScopesView, ScopeView } from "./supervision.dto";
import { type ScopeActor, SupervisionService } from "./supervision.service";

function actorOf(session: AuthenticatedSession, response: Response): ScopeActor {
  return { userId: session.userId, role: session.role, requestId: requestIdOf(response) };
}

/** The supervisors' scopes (D-031): set by the owner, read by each supervisor for themself. */
@ApiTags("supervision")
@ApiBearerAuth()
@ApiCookieAuth(SESSION_COOKIE)
@ApiUnauthorizedResponse({ type: ApiErrorResponse, description: "لا جلسة، أو انتهت" })
@ApiForbiddenResponse({ type: ApiErrorResponse, description: "الدور لا يملك هذه العملية" })
@Controller({ path: "supervision", version: "1" })
export class SupervisionController {
  constructor(private readonly supervision: SupervisionService) {}

  @Get("scopes")
  @Roles(Role.owner)
  @ApiOperation({ summary: "نطاقات المشرفين كلها، ومن يملك دور المشرف (المالك فقط)" })
  @ApiOkResponse({ type: ScopesView })
  async overview(): Promise<ScopesView> {
    return this.supervision.overview();
  }

  @Put("scopes")
  @Roles(Role.owner)
  @ApiOperation({
    summary: "إضافة مرحلة أو سنة أو قسم إلى نطاق مشرف (المالك فقط)",
    description: "تكرار الطلب لا يغيّر شيئاً، ويُعيد النطاق الموجود.",
  })
  @ApiOkResponse({ type: ScopeView })
  @ApiNotFoundResponse({
    type: ApiErrorResponse,
    description: "المرحلة أو السنة أو القسم غير موجود",
  })
  @ApiConflictResponse({ type: ApiErrorResponse, description: "المستخدم لا يملك دور المشرف" })
  async add(
    @Body() input: AddScopeInput,
    @CurrentSession() session: AuthenticatedSession,
    @Res({ passthrough: true }) response: Response,
  ): Promise<ScopeView> {
    return this.supervision.add(input, actorOf(session, response));
  }

  @Delete("scopes/:id")
  @Roles(Role.owner)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: "إزالة جزء من نطاق مشرف (المالك فقط)",
    description: "تكرار الطلب لا يغيّر شيئاً.",
  })
  @ApiNoContentResponse({ description: "أُزيل، أو لم يكن موجوداً" })
  async remove(
    @Param() params: ScopeParams,
    @CurrentSession() session: AuthenticatedSession,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.supervision.remove(params.id, actorOf(session, response));
  }

  @Get("mine")
  @Roles(Role.supervisor)
  @ApiOperation({ summary: "نطاق المشرف صاحب الجلسة" })
  @ApiOkResponse({ type: [ScopeView] })
  async mine(@CurrentSession() session: AuthenticatedSession): Promise<ScopeView[]> {
    return this.supervision.scopesOf(session.userId);
  }
}
