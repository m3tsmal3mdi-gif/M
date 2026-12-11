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
import {
  AssignmentParams,
  AssignmentsView,
  AssignTeacherInput,
  MyOfferingView,
} from "./teaching.dto";
import { type TeachingActor, TeachingService } from "./teaching.service";

function actorOf(session: AuthenticatedSession, response: Response): TeachingActor {
  return { userId: session.userId, role: session.role, requestId: requestIdOf(response) };
}

/**
 * Teachers assigned to the subjects offered in each term (D-030): the owner and the supervisor
 * assign and unassign; a teacher reads only their own subjects.
 */
@ApiTags("teaching")
@ApiBearerAuth()
@ApiCookieAuth(SESSION_COOKIE)
@ApiUnauthorizedResponse({ type: ApiErrorResponse, description: "لا جلسة، أو انتهت" })
@ApiForbiddenResponse({ type: ApiErrorResponse, description: "الدور لا يملك هذه العملية" })
@Controller({ path: "teaching", version: "1" })
export class TeachingController {
  constructor(private readonly teaching: TeachingService) {}

  @Get("assignments")
  @Roles(Role.owner, Role.supervisor)
  @ApiOperation({
    summary: "الإسنادات، ومن يملك دور المعلم (المالك والمشرف)",
    description: "المشرف لا يرى إلا مواد نطاقه (D-031)، وتُذكر في offeringIds؛ وهي null للمالك.",
  })
  @ApiOkResponse({ type: AssignmentsView })
  async overview(
    @CurrentSession() session: AuthenticatedSession,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AssignmentsView> {
    return this.teaching.overview(actorOf(session, response));
  }

  @Put("assignments")
  @Roles(Role.owner, Role.supervisor)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: "إسناد مادة مطروحة لمعلم (المالك والمشرف)",
    description: "تكرار الطلب لا يغيّر شيئاً.",
  })
  @ApiNoContentResponse({ description: "أُسند، أو كان مُسنداً" })
  @ApiNotFoundResponse({ type: ApiErrorResponse, description: "طرح المادة غير موجود" })
  @ApiConflictResponse({ type: ApiErrorResponse, description: "المستخدم لا يملك دور المعلم" })
  async assign(
    @Body() input: AssignTeacherInput,
    @CurrentSession() session: AuthenticatedSession,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.teaching.assign(input.offeringId, input.teacherId, actorOf(session, response));
  }

  @Delete("assignments/:offeringId/:teacherId")
  @Roles(Role.owner, Role.supervisor)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: "إلغاء إسناد (المالك والمشرف)",
    description: "تكرار الطلب لا يغيّر شيئاً.",
  })
  @ApiNoContentResponse({ description: "أُلغي، أو لم يكن موجوداً" })
  async unassign(
    @Param() params: AssignmentParams,
    @CurrentSession() session: AuthenticatedSession,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.teaching.unassign(params.offeringId, params.teacherId, actorOf(session, response));
  }

  @Get("mine")
  @Roles(Role.teacher)
  @ApiOperation({ summary: "المواد المسندة للمعلم صاحب الجلسة، بترتيب الخطة" })
  @ApiOkResponse({ type: [MyOfferingView] })
  async mine(@CurrentSession() session: AuthenticatedSession): Promise<MyOfferingView[]> {
    return this.teaching.mine(session.userId);
  }
}
