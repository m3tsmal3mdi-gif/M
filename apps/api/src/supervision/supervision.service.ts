import { HttpStatus, Injectable } from "@nestjs/common";
import { AuditAction, AuditOutcome, Prisma, Role, ScopeKind } from "@prisma/client";

import { AuditReason, AuditService } from "../audit/audit.service";
import { ApiException } from "../common/errors/api-error";
import { ErrorCode } from "../common/errors/error-codes";
import { PrismaService } from "../database/prisma.service";
import type { ScopeKindValue } from "./supervision.dto";

type Tx = Prisma.TransactionClient;

export interface ScopeActor {
  readonly userId: string;
  readonly role: Role;
  readonly requestId: string;
}

export interface ScopeRecord {
  id: string;
  supervisorId: string;
  kind: ScopeKindValue;
  targetId: string;
}

const TARGET_NOT_FOUND = {
  stage: "المرحلة المطلوبة غير موجودة.",
  year: "السنة المطلوبة غير موجودة.",
  department: "القسم المطلوب غير موجود.",
} as const;
const NOT_A_SUPERVISOR = "هذا المستخدم لا يملك دور المشرف. امنحه الدور أولاً من صفحة المستخدمين.";

const scopeSelect = {
  id: true,
  supervisorId: true,
  kind: true,
  stageId: true,
  yearId: true,
  departmentId: true,
} as const;

function toRecord(row: {
  id: string;
  supervisorId: string;
  kind: ScopeKind;
  stageId: string | null;
  yearId: string | null;
  departmentId: string | null;
}): ScopeRecord {
  const targetId = row.stageId ?? row.yearId ?? row.departmentId ?? "";
  return { id: row.id, supervisorId: row.supervisorId, kind: row.kind, targetId };
}

/**
 * The supervisors' scopes (D-031): the owner gives each supervisor stages, years (cohorts) or
 * departments, and the supervisor's work is limited to what they cover. A supervisor with no
 * scope covers nothing. Adding and removing are idempotent and audited (articles 48 and 54).
 */
@Injectable()
export class SupervisionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async overview() {
    const [scopes, supervisors] = await Promise.all([
      this.prisma.supervisionScope.findMany({ select: scopeSelect, orderBy: { createdAt: "asc" } }),
      this.prisma.user.findMany({
        where: { roles: { some: { role: Role.supervisor } } },
        select: { id: true, email: true, name: true },
        orderBy: { email: "asc" },
      }),
    ]);
    return {
      scopes: scopes.map(toRecord),
      supervisors: supervisors.map(({ id, email, name }) => ({ userId: id, email, name })),
    };
  }

  async scopesOf(supervisorId: string): Promise<ScopeRecord[]> {
    const rows = await this.prisma.supervisionScope.findMany({
      where: { supervisorId },
      select: scopeSelect,
      orderBy: { createdAt: "asc" },
    });
    return rows.map(toRecord);
  }

  /**
   * The offerings a session may work on: every offering for the owner, and for a supervisor
   * those in a stage, year or department of their scope. Null means no limit.
   */
  async offeringFilter(actor: {
    userId: string;
    role: Role;
  }): Promise<Prisma.SubjectOfferingWhereInput | null> {
    if (actor.role !== Role.supervisor) return null;
    const scopes = await this.scopesOf(actor.userId);
    const ids = (kind: ScopeKindValue) =>
      scopes.filter((scope) => scope.kind === kind).map((scope) => scope.targetId);
    return {
      OR: [
        { term: { year: { stageId: { in: ids("stage") } } } },
        { term: { yearId: { in: ids("year") } } },
        { subject: { departmentId: { in: ids("department") } } },
      ],
    };
  }

  async add(
    input: { supervisorId: string; kind: ScopeKindValue; targetId: string },
    actor: ScopeActor,
  ): Promise<ScopeRecord> {
    type Outcome = { record: ScopeRecord } | { failure: "supervisor" | "target" };
    const outcome = await this.prisma.$transaction(async (tx): Promise<Outcome> => {
      const supervisor = await tx.userRole.count({
        where: { userId: input.supervisorId, role: Role.supervisor },
      });
      if (supervisor === 0) return { failure: "supervisor" };
      if (!(await targetExists(tx, input.kind, input.targetId))) {
        return { failure: "target" };
      }
      const column = columnOf(input.kind);
      const existing = await tx.supervisionScope.findFirst({
        where: { supervisorId: input.supervisorId, [column]: input.targetId },
        select: scopeSelect,
      });
      if (existing !== null) return { record: toRecord(existing) };
      const created = await tx.supervisionScope.create({
        data: {
          supervisorId: input.supervisorId,
          kind: input.kind,
          [column]: input.targetId,
          givenById: actor.userId,
        },
        select: scopeSelect,
      });
      await this.audit.record(
        entry(
          AuditAction.supervision_scope_added,
          actor,
          input.supervisorId,
          input.targetId,
          input.kind,
        ),
        tx,
      );
      return { record: toRecord(created) };
    });
    if ("record" in outcome) return outcome.record;
    await this.audit.recordRejection({
      ...entry(
        AuditAction.supervision_scope_added,
        actor,
        input.supervisorId,
        input.targetId,
        input.kind,
      ),
      outcome: AuditOutcome.failure,
      reason: outcome.failure === "supervisor" ? AuditReason.RoleNotHeld : AuditReason.NotFound,
    });
    if (outcome.failure === "supervisor") {
      throw new ApiException(HttpStatus.CONFLICT, ErrorCode.Conflict, NOT_A_SUPERVISOR);
    }
    throw new ApiException(HttpStatus.NOT_FOUND, ErrorCode.NotFound, TARGET_NOT_FOUND[input.kind]);
  }

  async remove(id: string, actor: ScopeActor): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const scope = await tx.supervisionScope.findUnique({ where: { id }, select: scopeSelect });
      if (scope === null) return;
      await tx.supervisionScope.delete({ where: { id } });
      const record = toRecord(scope);
      await this.audit.record(
        entry(
          AuditAction.supervision_scope_removed,
          actor,
          record.supervisorId,
          record.targetId,
          record.kind,
        ),
        tx,
      );
    });
  }
}

function columnOf(kind: ScopeKindValue): "stageId" | "yearId" | "departmentId" {
  return kind === "stage" ? "stageId" : kind === "year" ? "yearId" : "departmentId";
}

async function targetExists(tx: Tx, kind: ScopeKindValue, id: string): Promise<boolean> {
  switch (kind) {
    case "stage":
      return (await tx.academicStage.count({ where: { id } })) > 0;
    case "year":
      return (await tx.academicYear.count({ where: { id } })) > 0;
    case "department":
      return (await tx.department.count({ where: { id } })) > 0;
  }
}

const ENTITY_TYPES = { stage: "academic_stage", year: "academic_year", department: "department" };

function entry(
  action: AuditAction,
  actor: ScopeActor,
  supervisorId: string,
  targetId: string,
  kind: ScopeKindValue,
) {
  return {
    action,
    outcome: AuditOutcome.success,
    actorUserId: actor.userId,
    targetUserId: supervisorId,
    role: actor.role,
    requestId: actor.requestId,
    entityType: ENTITY_TYPES[kind],
    entityId: targetId,
  };
}
