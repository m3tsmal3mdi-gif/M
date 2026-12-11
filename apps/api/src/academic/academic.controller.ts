import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Res,
} from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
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
import { AnyRole, Roles } from "../access/roles.decorator";
import { ApiErrorResponse } from "../common/errors/api-error";
import { requestIdOf } from "../common/http/request-id";
import { CurrentSession } from "../identity/request-session";
import { SESSION_COOKIE } from "../identity/session-token";
import type { AuthenticatedSession } from "../identity/session.service";
import { type Actor, AcademicService } from "./academic.service";
import {
  BookView,
  CreateBookInput,
  CreateOfferingInput,
  CreateSubjectInput,
  CreateTermInput,
  CreateTopLevelInput,
  CreateYearInput,
  DepartmentView,
  LevelIdParams,
  OfferingView,
  PlanView,
  ReorderBooksInput,
  ReorderOfferingsInput,
  ReorderSubjectsInput,
  ReorderTermsInput,
  ReorderTopLevelInput,
  ReorderYearsInput,
  StageView,
  SubjectView,
  TermView,
  UpdateNamedInput,
  UpdateOfferingInput,
  YearView,
} from "./academic.dto";
import { planOf, toView } from "./academic-views";

/**
 * The academic structure (articles 31 to 35). Everyone signed in reads the plan; only the owner
 * and the supervisor change it (D-021). Each level has the same four operations: add, edit,
 * delete (refused while something depends on the record) and reorder.
 */

/** The roles that may change the plan (D-021). */
const EDITORS = [Role.owner, Role.supervisor] as const;

function actorOf(session: AuthenticatedSession, response: Response): Actor {
  return { userId: session.userId, role: session.role, requestId: requestIdOf(response) };
}

@ApiTags("academic")
@ApiBearerAuth()
@ApiCookieAuth(SESSION_COOKIE)
@ApiUnauthorizedResponse({ type: ApiErrorResponse, description: "لا جلسة، أو انتهت" })
@Controller({ path: "academic", version: "1" })
export class AcademicPlanController {
  constructor(private readonly academic: AcademicService) {}

  @Get("plan")
  @AnyRole()
  @ApiOperation({
    summary: "الخطة الدراسية كاملة، مرتبة (لكل مستخدم داخل)",
    description: "حين لا بيانات تُعاد القائمتان فارغتين.",
  })
  @ApiOkResponse({ type: PlanView })
  async plan(): Promise<PlanView> {
    return planOf(await this.academic.plan());
  }
}

@ApiTags("academic")
@ApiBearerAuth()
@ApiCookieAuth(SESSION_COOKIE)
@ApiUnauthorizedResponse({ type: ApiErrorResponse, description: "لا جلسة، أو انتهت" })
@ApiForbiddenResponse({ type: ApiErrorResponse, description: "الجلسة ليست بدور المالك أو المشرف" })
@Controller({ path: "academic/stages", version: "1" })
@Roles(...EDITORS)
export class AcademicStagesController {
  constructor(private readonly academic: AcademicService) {}

  @Post()
  @ApiOperation({ summary: "إضافة مرحلة، في آخر الترتيب" })
  @ApiCreatedResponse({ type: StageView, description: "أُضيف" })
  @ApiOkResponse({ type: StageView, description: "موجود من قبل بالمعرّف نفسه، ولم يتغير شيء" })
  @ApiNotFoundResponse({ type: ApiErrorResponse })
  @ApiConflictResponse({ type: ApiErrorResponse })
  async create(
    @Body() input: CreateTopLevelInput,
    @CurrentSession() session: AuthenticatedSession,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StageView> {
    const { record, created } = await this.academic.create(
      "stage",
      {
        id: input.id,
        parentId: null,
        name: input.name,
        note: input.note,
      },
      actorOf(session, response),
    );
    response.status(created ? HttpStatus.CREATED : HttpStatus.OK);
    return toView("stage", record);
  }

  @Patch(":id")
  @ApiOperation({ summary: "تعديل مرحلة" })
  @ApiOkResponse({ type: StageView })
  @ApiNotFoundResponse({ type: ApiErrorResponse })
  async update(
    @Param() params: LevelIdParams,
    @Body() input: UpdateNamedInput,
    @CurrentSession() session: AuthenticatedSession,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StageView> {
    const record = await this.academic.update(
      "stage",
      params.id,
      input,
      actorOf(session, response),
    );
    return toView("stage", record);
  }

  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: "حذف مرحلة. يُمنع إن كان له ما يتبعه" })
  @ApiNoContentResponse({ description: "حُذف" })
  @ApiNotFoundResponse({ type: ApiErrorResponse })
  @ApiConflictResponse({ type: ApiErrorResponse, description: "له ما يتبعه" })
  async remove(
    @Param() params: LevelIdParams,
    @CurrentSession() session: AuthenticatedSession,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.academic.remove("stage", params.id, actorOf(session, response));
  }

  @Put("order")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: "إعادة ترتيب المراحل" })
  @ApiNoContentResponse({ description: "رُتِّبت" })
  @ApiNotFoundResponse({ type: ApiErrorResponse })
  @ApiConflictResponse({ type: ApiErrorResponse, description: "القائمة لا تطابق العناصر الحالية" })
  async reorder(
    @Body() input: ReorderTopLevelInput,
    @CurrentSession() session: AuthenticatedSession,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.academic.reorder("stage", null, input.ids, actorOf(session, response));
  }
}

@ApiTags("academic")
@ApiBearerAuth()
@ApiCookieAuth(SESSION_COOKIE)
@ApiUnauthorizedResponse({ type: ApiErrorResponse, description: "لا جلسة، أو انتهت" })
@ApiForbiddenResponse({ type: ApiErrorResponse, description: "الجلسة ليست بدور المالك أو المشرف" })
@Controller({ path: "academic/years", version: "1" })
@Roles(...EDITORS)
export class AcademicYearsController {
  constructor(private readonly academic: AcademicService) {}

  @Post()
  @ApiOperation({ summary: "إضافة سنة في مرحلة، في آخر الترتيب" })
  @ApiCreatedResponse({ type: YearView, description: "أُضيف" })
  @ApiOkResponse({ type: YearView, description: "موجود من قبل بالمعرّف نفسه، ولم يتغير شيء" })
  @ApiNotFoundResponse({ type: ApiErrorResponse })
  @ApiConflictResponse({ type: ApiErrorResponse })
  async create(
    @Body() input: CreateYearInput,
    @CurrentSession() session: AuthenticatedSession,
    @Res({ passthrough: true }) response: Response,
  ): Promise<YearView> {
    const { record, created } = await this.academic.create(
      "year",
      {
        id: input.id,
        parentId: input.stageId,
        name: input.name,
        note: input.note,
      },
      actorOf(session, response),
    );
    response.status(created ? HttpStatus.CREATED : HttpStatus.OK);
    return toView("year", record);
  }

  @Patch(":id")
  @ApiOperation({ summary: "تعديل سنة في مرحلة" })
  @ApiOkResponse({ type: YearView })
  @ApiNotFoundResponse({ type: ApiErrorResponse })
  async update(
    @Param() params: LevelIdParams,
    @Body() input: UpdateNamedInput,
    @CurrentSession() session: AuthenticatedSession,
    @Res({ passthrough: true }) response: Response,
  ): Promise<YearView> {
    const record = await this.academic.update("year", params.id, input, actorOf(session, response));
    return toView("year", record);
  }

  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: "حذف سنة في مرحلة. يُمنع إن كان له ما يتبعه" })
  @ApiNoContentResponse({ description: "حُذف" })
  @ApiNotFoundResponse({ type: ApiErrorResponse })
  @ApiConflictResponse({ type: ApiErrorResponse, description: "له ما يتبعه" })
  async remove(
    @Param() params: LevelIdParams,
    @CurrentSession() session: AuthenticatedSession,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.academic.remove("year", params.id, actorOf(session, response));
  }

  @Put("order")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: "إعادة ترتيب سنوات المرحلة" })
  @ApiNoContentResponse({ description: "رُتِّبت" })
  @ApiNotFoundResponse({ type: ApiErrorResponse })
  @ApiConflictResponse({ type: ApiErrorResponse, description: "القائمة لا تطابق العناصر الحالية" })
  async reorder(
    @Body() input: ReorderYearsInput,
    @CurrentSession() session: AuthenticatedSession,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.academic.reorder("year", input.stageId, input.ids, actorOf(session, response));
  }
}

@ApiTags("academic")
@ApiBearerAuth()
@ApiCookieAuth(SESSION_COOKIE)
@ApiUnauthorizedResponse({ type: ApiErrorResponse, description: "لا جلسة، أو انتهت" })
@ApiForbiddenResponse({ type: ApiErrorResponse, description: "الجلسة ليست بدور المالك أو المشرف" })
@Controller({ path: "academic/terms", version: "1" })
@Roles(...EDITORS)
export class AcademicTermsController {
  constructor(private readonly academic: AcademicService) {}

  @Post()
  @ApiOperation({ summary: "إضافة فصل في سنة، في آخر الترتيب" })
  @ApiCreatedResponse({ type: TermView, description: "أُضيف" })
  @ApiOkResponse({ type: TermView, description: "موجود من قبل بالمعرّف نفسه، ولم يتغير شيء" })
  @ApiNotFoundResponse({ type: ApiErrorResponse })
  @ApiConflictResponse({ type: ApiErrorResponse })
  async create(
    @Body() input: CreateTermInput,
    @CurrentSession() session: AuthenticatedSession,
    @Res({ passthrough: true }) response: Response,
  ): Promise<TermView> {
    const { record, created } = await this.academic.create(
      "term",
      {
        id: input.id,
        parentId: input.yearId,
        name: input.name,
        note: input.note,
      },
      actorOf(session, response),
    );
    response.status(created ? HttpStatus.CREATED : HttpStatus.OK);
    return toView("term", record);
  }

  @Patch(":id")
  @ApiOperation({ summary: "تعديل فصل في سنة" })
  @ApiOkResponse({ type: TermView })
  @ApiNotFoundResponse({ type: ApiErrorResponse })
  async update(
    @Param() params: LevelIdParams,
    @Body() input: UpdateNamedInput,
    @CurrentSession() session: AuthenticatedSession,
    @Res({ passthrough: true }) response: Response,
  ): Promise<TermView> {
    const record = await this.academic.update("term", params.id, input, actorOf(session, response));
    return toView("term", record);
  }

  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: "حذف فصل في سنة. يُمنع إن كان له ما يتبعه" })
  @ApiNoContentResponse({ description: "حُذف" })
  @ApiNotFoundResponse({ type: ApiErrorResponse })
  @ApiConflictResponse({ type: ApiErrorResponse, description: "له ما يتبعه" })
  async remove(
    @Param() params: LevelIdParams,
    @CurrentSession() session: AuthenticatedSession,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.academic.remove("term", params.id, actorOf(session, response));
  }

  @Put("order")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: "إعادة ترتيب فصول السنة" })
  @ApiNoContentResponse({ description: "رُتِّبت" })
  @ApiNotFoundResponse({ type: ApiErrorResponse })
  @ApiConflictResponse({ type: ApiErrorResponse, description: "القائمة لا تطابق العناصر الحالية" })
  async reorder(
    @Body() input: ReorderTermsInput,
    @CurrentSession() session: AuthenticatedSession,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.academic.reorder("term", input.yearId, input.ids, actorOf(session, response));
  }
}

@ApiTags("academic")
@ApiBearerAuth()
@ApiCookieAuth(SESSION_COOKIE)
@ApiUnauthorizedResponse({ type: ApiErrorResponse, description: "لا جلسة، أو انتهت" })
@ApiForbiddenResponse({ type: ApiErrorResponse, description: "الجلسة ليست بدور المالك أو المشرف" })
@Controller({ path: "academic/departments", version: "1" })
@Roles(...EDITORS)
export class AcademicDepartmentsController {
  constructor(private readonly academic: AcademicService) {}

  @Post()
  @ApiOperation({ summary: "إضافة قسم، في آخر الترتيب" })
  @ApiCreatedResponse({ type: DepartmentView, description: "أُضيف" })
  @ApiOkResponse({ type: DepartmentView, description: "موجود من قبل بالمعرّف نفسه، ولم يتغير شيء" })
  @ApiNotFoundResponse({ type: ApiErrorResponse })
  @ApiConflictResponse({ type: ApiErrorResponse })
  async create(
    @Body() input: CreateTopLevelInput,
    @CurrentSession() session: AuthenticatedSession,
    @Res({ passthrough: true }) response: Response,
  ): Promise<DepartmentView> {
    const { record, created } = await this.academic.create(
      "department",
      {
        id: input.id,
        parentId: null,
        name: input.name,
        note: input.note,
      },
      actorOf(session, response),
    );
    response.status(created ? HttpStatus.CREATED : HttpStatus.OK);
    return toView("department", record);
  }

  @Patch(":id")
  @ApiOperation({ summary: "تعديل قسم" })
  @ApiOkResponse({ type: DepartmentView })
  @ApiNotFoundResponse({ type: ApiErrorResponse })
  async update(
    @Param() params: LevelIdParams,
    @Body() input: UpdateNamedInput,
    @CurrentSession() session: AuthenticatedSession,
    @Res({ passthrough: true }) response: Response,
  ): Promise<DepartmentView> {
    const record = await this.academic.update(
      "department",
      params.id,
      input,
      actorOf(session, response),
    );
    return toView("department", record);
  }

  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: "حذف قسم. يُمنع إن كان له ما يتبعه" })
  @ApiNoContentResponse({ description: "حُذف" })
  @ApiNotFoundResponse({ type: ApiErrorResponse })
  @ApiConflictResponse({ type: ApiErrorResponse, description: "له ما يتبعه" })
  async remove(
    @Param() params: LevelIdParams,
    @CurrentSession() session: AuthenticatedSession,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.academic.remove("department", params.id, actorOf(session, response));
  }

  @Put("order")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: "إعادة ترتيب الأقسام" })
  @ApiNoContentResponse({ description: "رُتِّبت" })
  @ApiNotFoundResponse({ type: ApiErrorResponse })
  @ApiConflictResponse({ type: ApiErrorResponse, description: "القائمة لا تطابق العناصر الحالية" })
  async reorder(
    @Body() input: ReorderTopLevelInput,
    @CurrentSession() session: AuthenticatedSession,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.academic.reorder("department", null, input.ids, actorOf(session, response));
  }
}

@ApiTags("academic")
@ApiBearerAuth()
@ApiCookieAuth(SESSION_COOKIE)
@ApiUnauthorizedResponse({ type: ApiErrorResponse, description: "لا جلسة، أو انتهت" })
@ApiForbiddenResponse({ type: ApiErrorResponse, description: "الجلسة ليست بدور المالك أو المشرف" })
@Controller({ path: "academic/subjects", version: "1" })
@Roles(...EDITORS)
export class AcademicSubjectsController {
  constructor(private readonly academic: AcademicService) {}

  @Post()
  @ApiOperation({ summary: "إضافة مادة في قسم، في آخر الترتيب" })
  @ApiCreatedResponse({ type: SubjectView, description: "أُضيف" })
  @ApiOkResponse({ type: SubjectView, description: "موجود من قبل بالمعرّف نفسه، ولم يتغير شيء" })
  @ApiNotFoundResponse({ type: ApiErrorResponse })
  @ApiConflictResponse({ type: ApiErrorResponse })
  async create(
    @Body() input: CreateSubjectInput,
    @CurrentSession() session: AuthenticatedSession,
    @Res({ passthrough: true }) response: Response,
  ): Promise<SubjectView> {
    const { record, created } = await this.academic.create(
      "subject",
      {
        id: input.id,
        parentId: input.departmentId,
        name: input.name,
        note: input.note,
      },
      actorOf(session, response),
    );
    response.status(created ? HttpStatus.CREATED : HttpStatus.OK);
    return toView("subject", record);
  }

  @Patch(":id")
  @ApiOperation({ summary: "تعديل مادة في قسم" })
  @ApiOkResponse({ type: SubjectView })
  @ApiNotFoundResponse({ type: ApiErrorResponse })
  async update(
    @Param() params: LevelIdParams,
    @Body() input: UpdateNamedInput,
    @CurrentSession() session: AuthenticatedSession,
    @Res({ passthrough: true }) response: Response,
  ): Promise<SubjectView> {
    const record = await this.academic.update(
      "subject",
      params.id,
      input,
      actorOf(session, response),
    );
    return toView("subject", record);
  }

  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: "حذف مادة في قسم. يُمنع إن كان له ما يتبعه" })
  @ApiNoContentResponse({ description: "حُذف" })
  @ApiNotFoundResponse({ type: ApiErrorResponse })
  @ApiConflictResponse({ type: ApiErrorResponse, description: "له ما يتبعه" })
  async remove(
    @Param() params: LevelIdParams,
    @CurrentSession() session: AuthenticatedSession,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.academic.remove("subject", params.id, actorOf(session, response));
  }

  @Put("order")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: "إعادة ترتيب مواد القسم" })
  @ApiNoContentResponse({ description: "رُتِّبت" })
  @ApiNotFoundResponse({ type: ApiErrorResponse })
  @ApiConflictResponse({ type: ApiErrorResponse, description: "القائمة لا تطابق العناصر الحالية" })
  async reorder(
    @Body() input: ReorderSubjectsInput,
    @CurrentSession() session: AuthenticatedSession,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.academic.reorder(
      "subject",
      input.departmentId,
      input.ids,
      actorOf(session, response),
    );
  }
}

@ApiTags("academic")
@ApiBearerAuth()
@ApiCookieAuth(SESSION_COOKIE)
@ApiUnauthorizedResponse({ type: ApiErrorResponse, description: "لا جلسة، أو انتهت" })
@ApiForbiddenResponse({ type: ApiErrorResponse, description: "الجلسة ليست بدور المالك أو المشرف" })
@Controller({ path: "academic/offerings", version: "1" })
@Roles(...EDITORS)
export class AcademicOfferingsController {
  constructor(private readonly academic: AcademicService) {}

  @Post()
  @ApiOperation({ summary: "إضافة طرح مادة في فصل، في آخر الترتيب" })
  @ApiCreatedResponse({ type: OfferingView, description: "أُضيف" })
  @ApiOkResponse({ type: OfferingView, description: "موجود من قبل بالمعرّف نفسه، ولم يتغير شيء" })
  @ApiNotFoundResponse({ type: ApiErrorResponse })
  @ApiConflictResponse({ type: ApiErrorResponse })
  async create(
    @Body() input: CreateOfferingInput,
    @CurrentSession() session: AuthenticatedSession,
    @Res({ passthrough: true }) response: Response,
  ): Promise<OfferingView> {
    const { record, created } = await this.academic.create(
      "offering",
      {
        id: input.id,
        parentId: input.termId,
        subjectId: input.subjectId,
        note: input.note,
      },
      actorOf(session, response),
    );
    response.status(created ? HttpStatus.CREATED : HttpStatus.OK);
    return toView("offering", record);
  }

  @Patch(":id")
  @ApiOperation({ summary: "تعديل طرح مادة في فصل" })
  @ApiOkResponse({ type: OfferingView })
  @ApiNotFoundResponse({ type: ApiErrorResponse })
  async update(
    @Param() params: LevelIdParams,
    @Body() input: UpdateOfferingInput,
    @CurrentSession() session: AuthenticatedSession,
    @Res({ passthrough: true }) response: Response,
  ): Promise<OfferingView> {
    const record = await this.academic.update(
      "offering",
      params.id,
      input,
      actorOf(session, response),
    );
    return toView("offering", record);
  }

  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: "حذف طرح مادة في فصل. يُمنع إن كان له ما يتبعه" })
  @ApiNoContentResponse({ description: "حُذف" })
  @ApiNotFoundResponse({ type: ApiErrorResponse })
  @ApiConflictResponse({ type: ApiErrorResponse, description: "له ما يتبعه" })
  async remove(
    @Param() params: LevelIdParams,
    @CurrentSession() session: AuthenticatedSession,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.academic.remove("offering", params.id, actorOf(session, response));
  }

  @Put("order")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: "إعادة ترتيب المواد المطروحة في الفصل" })
  @ApiNoContentResponse({ description: "رُتِّبت" })
  @ApiNotFoundResponse({ type: ApiErrorResponse })
  @ApiConflictResponse({ type: ApiErrorResponse, description: "القائمة لا تطابق العناصر الحالية" })
  async reorder(
    @Body() input: ReorderOfferingsInput,
    @CurrentSession() session: AuthenticatedSession,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.academic.reorder("offering", input.termId, input.ids, actorOf(session, response));
  }
}

@ApiTags("academic")
@ApiBearerAuth()
@ApiCookieAuth(SESSION_COOKIE)
@ApiUnauthorizedResponse({ type: ApiErrorResponse, description: "لا جلسة، أو انتهت" })
@ApiForbiddenResponse({ type: ApiErrorResponse, description: "الجلسة ليست بدور المالك أو المشرف" })
@Controller({ path: "academic/books", version: "1" })
@Roles(...EDITORS)
export class AcademicBooksController {
  constructor(private readonly academic: AcademicService) {}

  @Post()
  @ApiOperation({ summary: "إضافة كتاب مقرر لمادة، في آخر الترتيب" })
  @ApiCreatedResponse({ type: BookView, description: "أُضيف" })
  @ApiOkResponse({ type: BookView, description: "موجود من قبل بالمعرّف نفسه، ولم يتغير شيء" })
  @ApiNotFoundResponse({ type: ApiErrorResponse })
  @ApiConflictResponse({ type: ApiErrorResponse })
  async create(
    @Body() input: CreateBookInput,
    @CurrentSession() session: AuthenticatedSession,
    @Res({ passthrough: true }) response: Response,
  ): Promise<BookView> {
    const { record, created } = await this.academic.create(
      "book",
      {
        id: input.id,
        parentId: input.subjectId,
        name: input.name,
        note: input.note,
      },
      actorOf(session, response),
    );
    response.status(created ? HttpStatus.CREATED : HttpStatus.OK);
    return toView("book", record);
  }

  @Patch(":id")
  @ApiOperation({ summary: "تعديل كتاب مقرر لمادة" })
  @ApiOkResponse({ type: BookView })
  @ApiNotFoundResponse({ type: ApiErrorResponse })
  async update(
    @Param() params: LevelIdParams,
    @Body() input: UpdateNamedInput,
    @CurrentSession() session: AuthenticatedSession,
    @Res({ passthrough: true }) response: Response,
  ): Promise<BookView> {
    const record = await this.academic.update("book", params.id, input, actorOf(session, response));
    return toView("book", record);
  }

  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: "حذف كتاب مقرر لمادة. يُمنع إن كان له ما يتبعه" })
  @ApiNoContentResponse({ description: "حُذف" })
  @ApiNotFoundResponse({ type: ApiErrorResponse })
  @ApiConflictResponse({ type: ApiErrorResponse, description: "له ما يتبعه" })
  async remove(
    @Param() params: LevelIdParams,
    @CurrentSession() session: AuthenticatedSession,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.academic.remove("book", params.id, actorOf(session, response));
  }

  @Put("order")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: "إعادة ترتيب كتب المادة" })
  @ApiNoContentResponse({ description: "رُتِّبت" })
  @ApiNotFoundResponse({ type: ApiErrorResponse })
  @ApiConflictResponse({ type: ApiErrorResponse, description: "القائمة لا تطابق العناصر الحالية" })
  async reorder(
    @Body() input: ReorderBooksInput,
    @CurrentSession() session: AuthenticatedSession,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.academic.reorder("book", input.subjectId, input.ids, actorOf(session, response));
  }
}
