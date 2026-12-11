import { HttpStatus, Injectable } from "@nestjs/common";
import { AuditAction, AuditOutcome, Prisma, Role } from "@prisma/client";

import { AuditReason, AuditService } from "../audit/audit.service";
import { ApiException } from "../common/errors/api-error";
import { ErrorCode } from "../common/errors/error-codes";
import { PrismaService } from "../database/prisma.service";
import { SupervisionService } from "../supervision/supervision.service";

export interface TeachingActor {
  readonly userId: string;
  readonly role: Role;
  readonly requestId: string;
}

const OFFERING_NOT_FOUND = "طرح المادة المطلوب غير موجود.";
const OUT_OF_SCOPE = "هذه المادة خارج نطاق إشرافك. يحدد المالك نطاق كل مشرف.";
const NOT_A_TEACHER = "هذا المستخدم لا يملك دور المعلم. امنحه الدور أولاً من صفحة المستخدمين.";

/**
 * Assigning teachers to the subjects offered in a term (D-030). The owner and the supervisor
 * assign; a teacher sees only their own subjects. Assigning and unassigning are idempotent
 * (article 48), and every change is written to the audit log in the same transaction.
 */
@Injectable()
export class TeachingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly supervision: SupervisionService,
  ) {}

  /**
   * The assignments the session may see, and the teachers. A supervisor sees only the offerings
   * of their scope (D-031): `offeringIds` lists them; for the owner it is null (every offering).
   */
  async overview(actor: TeachingActor) {
    const filter = await this.supervision.offeringFilter(actor);
    const offeringIds =
      filter === null
        ? null
        : (await this.prisma.subjectOffering.findMany({ where: filter, select: { id: true } })).map(
            ({ id }) => id,
          );
    const [assignments, teachers] = await Promise.all([
      this.prisma.teachingAssignment.findMany({
        where: offeringIds === null ? {} : { offeringId: { in: offeringIds } },
        select: { offeringId: true, teacherId: true },
        orderBy: [{ offeringId: "asc" }, { createdAt: "asc" }],
      }),
      this.prisma.user.findMany({
        where: { roles: { some: { role: Role.teacher } } },
        select: { id: true, email: true, name: true },
        orderBy: { email: "asc" },
      }),
    ]);
    return {
      assignments,
      teachers: teachers.map(({ id, email, name }) => ({ userId: id, email, name })),
      offeringIds,
    };
  }

  async assign(offeringId: string, teacherId: string, actor: TeachingActor): Promise<void> {
    await this.requireInScope(offeringId, teacherId, actor, AuditAction.teaching_assigned);
    const failure = await this.prisma.$transaction(async (tx) => {
      const offering = await tx.subjectOffering.count({ where: { id: offeringId } });
      if (offering === 0) return "offering" as const;
      const teacher = await tx.userRole.count({ where: { userId: teacherId, role: Role.teacher } });
      if (teacher === 0) return "teacher" as const;
      const existing = await tx.teachingAssignment.count({ where: { offeringId, teacherId } });
      if (existing > 0) return null;
      try {
        await tx.teachingAssignment.create({
          data: { offeringId, teacherId, assignedById: actor.userId },
        });
      } catch (error) {
        // A parallel request assigned it first: nothing more to do.
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
          return null;
        }
        throw error;
      }
      await this.audit.record(
        entry(AuditAction.teaching_assigned, actor, offeringId, teacherId),
        tx,
      );
      return null;
    });
    if (failure === "offering") {
      await this.reject(actor, offeringId, teacherId, AuditReason.NotFound);
      throw new ApiException(HttpStatus.NOT_FOUND, ErrorCode.NotFound, OFFERING_NOT_FOUND);
    }
    if (failure === "teacher") {
      await this.reject(actor, offeringId, teacherId, AuditReason.RoleNotHeld);
      throw new ApiException(HttpStatus.CONFLICT, ErrorCode.Conflict, NOT_A_TEACHER);
    }
  }

  async unassign(offeringId: string, teacherId: string, actor: TeachingActor): Promise<void> {
    await this.requireInScope(offeringId, teacherId, actor, AuditAction.teaching_unassigned);
    await this.prisma.$transaction(async (tx) => {
      const removed = await tx.teachingAssignment.deleteMany({ where: { offeringId, teacherId } });
      if (removed.count > 0) {
        await this.audit.record(
          entry(AuditAction.teaching_unassigned, actor, offeringId, teacherId),
          tx,
        );
      }
    });
  }

  /** The subjects a teacher is assigned to, in the plan's order. */
  async mine(teacherId: string) {
    const rows = await this.prisma.teachingAssignment.findMany({
      where: { teacherId },
      select: {
        offering: {
          select: {
            id: true,
            position: true,
            subject: { select: { name: true } },
            term: {
              select: {
                name: true,
                position: true,
                year: {
                  select: {
                    name: true,
                    position: true,
                    stage: { select: { name: true, position: true } },
                  },
                },
              },
            },
          },
        },
      },
    });
    const key = (row: (typeof rows)[number]) => {
      const { offering } = row;
      return [
        offering.term.year.stage.position,
        offering.term.year.position,
        offering.term.position,
        offering.position,
      ];
    };
    return rows
      .sort((a, b) => {
        const [ka, kb] = [key(a), key(b)];
        for (let index = 0; index < ka.length; index += 1) {
          const difference = (ka[index] ?? 0) - (kb[index] ?? 0);
          if (difference !== 0) return difference;
        }
        return 0;
      })
      .map(({ offering }) => ({
        offeringId: offering.id,
        subjectName: offering.subject.name,
        termName: offering.term.name,
        yearName: offering.term.year.name,
        stageName: offering.term.year.stage.name,
      }));
  }

  /**
   * Refuses a supervisor an offering outside their scope (D-031). An offering that does not
   * exist is left to the caller, which answers 404 as it does for the owner.
   */
  private async requireInScope(
    offeringId: string,
    teacherId: string,
    actor: TeachingActor,
    action: AuditAction,
  ): Promise<void> {
    const filter = await this.supervision.offeringFilter(actor);
    if (filter === null) return;
    const exists = await this.prisma.subjectOffering.count({ where: { id: offeringId } });
    if (exists === 0) return;
    const inScope = await this.prisma.subjectOffering.count({
      where: { AND: [{ id: offeringId }, filter] },
    });
    if (inScope > 0) return;
    await this.audit.recordRejection({
      ...entry(action, actor, offeringId, teacherId),
      outcome: AuditOutcome.failure,
      reason: AuditReason.OutOfScope,
    });
    throw new ApiException(HttpStatus.FORBIDDEN, ErrorCode.Forbidden, OUT_OF_SCOPE);
  }

  private async reject(
    actor: TeachingActor,
    offeringId: string,
    teacherId: string,
    reason: AuditReason,
  ): Promise<void> {
    await this.audit.recordRejection({
      ...entry(AuditAction.teaching_assigned, actor, offeringId, teacherId),
      outcome: AuditOutcome.failure,
      reason,
    });
  }
}

function entry(action: AuditAction, actor: TeachingActor, offeringId: string, teacherId: string) {
  return {
    action,
    outcome: AuditOutcome.success,
    actorUserId: actor.userId,
    targetUserId: teacherId,
    role: actor.role,
    requestId: actor.requestId,
    entityType: "subject_offering",
    entityId: offeringId,
  };
}
