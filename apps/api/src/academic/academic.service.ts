import { HttpStatus, Injectable } from "@nestjs/common";
import { AuditAction, AuditOutcome, Prisma, type Role } from "@prisma/client";

import { type AuditEntry, AuditReason, AuditService } from "../audit/audit.service";
import { ApiException } from "../common/errors/api-error";
import { ErrorCode } from "../common/errors/error-codes";
import { PrismaService } from "../database/prisma.service";
import {
  delegateOf,
  LEVELS,
  type LevelKind,
  type LevelRow,
  type LevelSpec,
  type Tx,
} from "./academic-levels";

/**
 * Key of the PostgreSQL advisory lock that serialises changes to the academic structure, so a
 * child cannot be added to a record being deleted, and two reorderings or creations cannot
 * interleave their positions. Edits are rare; one lock for the whole structure is enough.
 */
const ACADEMIC_CHANGE_LOCK = 0x5_20_01;

/** Who is changing the structure: the owner or the supervisor (D-021, checked by the guard). */
const OFFERING_HAS_TEACHERS = "لا يمكن حذف طرح المادة لأن له مدرسين مُسندين. ألغِ إسنادهم أولاً.";

const IN_SUPERVISION_SCOPE = "لا يمكن الحذف لأنه ضمن نطاق مشرف. أزِله من نطاقات الإشراف أولاً.";

export interface Actor {
  readonly userId: string;
  readonly role: Role;
  readonly requestId: string;
}

export interface CreateLevel {
  /** Optional id chosen by the client, so a repeated request does not create twice. */
  readonly id?: string;
  /** Id of the parent record; null for stages and departments. */
  readonly parentId: string | null;
  /** Absent for an offering, which takes its subject's name. */
  readonly name?: string;
  readonly note?: string | null;
  /** Offerings only: the subject offered. */
  readonly subjectId?: string;
}

export interface UpdateLevel {
  readonly name?: string;
  /** null clears the note; absent leaves it unchanged. */
  readonly note?: string | null;
}

/** Stored fields every view is made from. */
export type LevelRecord = LevelRow;

/** Thrown inside a transaction to roll it back; turned into a response (and audited) outside. */
class Rejection extends Error {
  constructor(
    readonly status: HttpStatus,
    readonly code: ErrorCode,
    readonly userMessage: string,
    readonly reason: AuditReason,
    readonly entityId: string | null,
  ) {
    super(reason);
  }
}

/**
 * Adding, editing, deleting and reordering the records of every level of the academic
 * structure, and reading the whole plan. Every change runs in one transaction with its audit
 * entry (article 54).
 */
@Injectable()
export class AcademicService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /**
   * Adds a record at the end of its siblings. With a client-chosen id that already exists, the
   * existing record is returned unchanged, so a repeated request creates nothing (article 48).
   */
  async create(
    kind: LevelKind,
    input: CreateLevel,
    actor: Actor,
  ): Promise<{ record: LevelRecord; created: boolean }> {
    const spec = LEVELS[kind];
    return this.change<{ record: LevelRecord; created: boolean }>(
      spec,
      AuditAction.academic_created,
      actor,
      input.parentId,
      async (tx) => {
        const table = delegateOf(tx, kind);
        if (input.id !== undefined) {
          const existing = await table.findUnique({ where: { id: input.id } });
          if (existing !== null) {
            return { result: { record: existing, created: false }, logged: null };
          }
        }
        const scope: Record<string, string> = {};
        if (spec.parent !== null) {
          if (input.parentId === null) {
            throw new Error(`A ${kind} needs a parent`);
          }
          await this.requireExisting(tx, spec.parent.kind, input.parentId);
          scope[spec.parent.field] = input.parentId;
        }
        const data: Record<string, unknown> = {
          ...scope,
          position: await nextPosition(tx, kind, scope),
          note: input.note ?? null,
          ...(input.id === undefined ? {} : { id: input.id }),
          ...(spec.named ? { name: input.name } : {}),
        };
        if (kind === "offering") {
          if (input.subjectId === undefined || input.parentId === null) {
            throw new Error("An offering needs a term and a subject");
          }
          await this.requireExisting(tx, "subject", input.subjectId);
          const offered = await tx.subjectOffering.count({
            where: { termId: input.parentId, subjectId: input.subjectId },
          });
          if (offered > 0) {
            throw new Rejection(
              HttpStatus.CONFLICT,
              ErrorCode.Conflict,
              "هذه المادة مطروحة في هذا الفصل من قبل.",
              AuditReason.AlreadyOffered,
              input.parentId,
            );
          }
          data.subjectId = input.subjectId;
        }
        const record = await table.create({ data });
        return { result: { record, created: true }, logged: { entityId: record.id } };
      },
    );
  }

  /** Changes a record's name or note. A request that changes nothing writes nothing. */
  async update(
    kind: LevelKind,
    id: string,
    input: UpdateLevel,
    actor: Actor,
  ): Promise<LevelRecord> {
    const spec = LEVELS[kind];
    return this.change(spec, AuditAction.academic_updated, actor, id, async (tx) => {
      const table = delegateOf(tx, kind);
      const current = await this.requireExisting(tx, kind, id);
      const data: Record<string, unknown> = {};
      if (spec.named && input.name !== undefined && input.name !== current.name) {
        data.name = input.name;
      }
      if (input.note !== undefined && input.note !== current.note) {
        data.note = input.note;
      }
      if (Object.keys(data).length === 0) {
        return { result: current, logged: null };
      }
      return { result: await table.update({ where: { id }, data }), logged: { entityId: id } };
    });
  }

  /** Deletes a record that nothing depends on. */
  async remove(kind: LevelKind, id: string, actor: Actor): Promise<void> {
    const spec = LEVELS[kind];
    await this.change(spec, AuditAction.academic_deleted, actor, id, async (tx) => {
      await this.requireExisting(tx, kind, id);
      for (const child of spec.children) {
        if ((await delegateOf(tx, child.kind).count({ where: { [child.field]: id } })) > 0) {
          throw new Rejection(
            HttpStatus.CONFLICT,
            ErrorCode.HasDependents,
            spec.messages.hasDependents,
            AuditReason.HasDependents,
            id,
          );
        }
      }
      // A stage, year or department in a supervisor's scope stays until the owner removes it
      // from the scope (D-031).
      const scopeColumn =
        kind === "stage"
          ? "stageId"
          : kind === "year"
            ? "yearId"
            : kind === "department"
              ? "departmentId"
              : null;
      if (
        scopeColumn !== null &&
        (await tx.supervisionScope.count({ where: { [scopeColumn]: id } })) > 0
      ) {
        throw new Rejection(
          HttpStatus.CONFLICT,
          ErrorCode.HasDependents,
          IN_SUPERVISION_SCOPE,
          AuditReason.HasDependents,
          id,
        );
      }
      // An offering taught by someone keeps its teachers until they are unassigned (D-030).
      if (
        kind === "offering" &&
        (await tx.teachingAssignment.count({ where: { offeringId: id } })) > 0
      ) {
        throw new Rejection(
          HttpStatus.CONFLICT,
          ErrorCode.HasDependents,
          OFFERING_HAS_TEACHERS,
          AuditReason.HasDependents,
          id,
        );
      }
      await delegateOf(tx, kind).delete({ where: { id } });
      return { result: undefined, logged: { entityId: id } };
    });
  }

  /**
   * Puts the children of one parent (or the top-level records) in the given order. The list
   * must hold every current sibling exactly once, so a screen showing stale data cannot drop or
   * misplace a record. Reapplying the current order writes nothing.
   */
  async reorder(
    kind: LevelKind,
    parentId: string | null,
    ids: readonly string[],
    actor: Actor,
  ): Promise<void> {
    const spec = LEVELS[kind];
    await this.change(spec, AuditAction.academic_reordered, actor, parentId, async (tx) => {
      const scope: Record<string, string> = {};
      if (spec.parent !== null) {
        if (parentId === null) {
          throw new Error(`Reordering ${kind} needs a parent`);
        }
        await this.requireExisting(tx, spec.parent.kind, parentId);
        scope[spec.parent.field] = parentId;
      }
      const table = delegateOf(tx, kind);
      const siblings = await table.findMany({
        where: scope,
        select: { id: true, position: true },
      });
      const current = new Map(siblings.map(({ id, position }) => [id, position]));
      if (ids.length !== current.size || ids.some((id) => !current.has(id))) {
        throw new Rejection(
          HttpStatus.CONFLICT,
          ErrorCode.Conflict,
          "قائمة الترتيب لا تطابق العناصر الحالية. أعد تحميل البيانات ثم حاول مرة أخرى.",
          AuditReason.StaleOrder,
          parentId,
        );
      }
      let changed = false;
      for (const [position, id] of ids.entries()) {
        if (current.get(id) !== position) {
          await table.update({ where: { id }, data: { position } });
          changed = true;
        }
      }
      return { result: undefined, logged: changed ? { entityId: parentId } : null };
    });
  }

  /** The whole structure, every level in its order, read in one consistent snapshot. */
  async plan(): Promise<PlanRecords> {
    const order = [
      { position: "asc" as const },
      { createdAt: "asc" as const },
      { id: "asc" as const },
    ];
    return this.prisma.$transaction(
      async (tx) => ({
        stages: await tx.academicStage.findMany({ orderBy: order }),
        years: await tx.academicYear.findMany({ orderBy: order }),
        terms: await tx.academicTerm.findMany({ orderBy: order }),
        offerings: await tx.subjectOffering.findMany({ orderBy: order }),
        departments: await tx.department.findMany({ orderBy: order }),
        subjects: await tx.subject.findMany({ orderBy: order }),
        books: await tx.book.findMany({ orderBy: order }),
      }),
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  private async requireExisting(tx: Tx, kind: LevelKind, id: string): Promise<LevelRecord> {
    const record = await delegateOf(tx, kind).findUnique({ where: { id } });
    if (record === null) {
      throw new Rejection(
        HttpStatus.NOT_FOUND,
        ErrorCode.NotFound,
        LEVELS[kind].messages.notFound,
        AuditReason.NotFound,
        id,
      );
    }
    return record;
  }

  /**
   * Runs one change under the academic lock, writing its audit entry in the same transaction.
   * `logged` names the record to log, or is null when nothing changed (nothing is logged then).
   * A rejection rolls the change back, is logged as a failure, and is returned to the user in
   * Arabic.
   */
  private async change<T>(
    spec: LevelSpec,
    action: AuditAction,
    actor: Actor,
    targetId: string | null,
    work: (tx: Tx) => Promise<{ result: T; logged: { entityId: string | null } | null }>,
  ): Promise<T> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(${ACADEMIC_CHANGE_LOCK})`;
        const { result, logged } = await work(tx);
        if (logged !== null) {
          await this.audit.record(
            entryOf(spec, action, actor, AuditOutcome.success, logged.entityId),
            tx,
          );
        }
        return result;
      });
    } catch (error) {
      if (!(error instanceof Rejection)) {
        throw error;
      }
      await this.audit.recordRejection({
        ...entryOf(spec, action, actor, AuditOutcome.failure, error.entityId ?? targetId),
        reason: error.reason,
      });
      throw new ApiException(error.status, error.code, error.userMessage);
    }
  }
}

export interface PlanRecords {
  readonly stages: readonly LevelRecord[];
  readonly years: readonly LevelRecord[];
  readonly terms: readonly LevelRecord[];
  readonly offerings: readonly LevelRecord[];
  readonly departments: readonly LevelRecord[];
  readonly subjects: readonly LevelRecord[];
  readonly books: readonly LevelRecord[];
}

async function nextPosition(
  tx: Tx,
  kind: LevelKind,
  scope: Record<string, string>,
): Promise<number> {
  const last = await delegateOf(tx, kind).findFirst({
    where: scope,
    orderBy: { position: "desc" },
    select: { position: true },
  });
  return last === null ? 0 : last.position + 1;
}

function entryOf(
  spec: LevelSpec,
  action: AuditAction,
  actor: Actor,
  outcome: AuditOutcome,
  entityId: string | null,
): AuditEntry {
  return {
    action,
    outcome,
    actorUserId: actor.userId,
    role: actor.role,
    requestId: actor.requestId,
    entityType: spec.entityType,
    entityId,
  };
}
