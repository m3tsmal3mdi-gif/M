import { HttpStatus, Injectable } from "@nestjs/common";
import { AuditAction, AuditOutcome, type Prisma, Role } from "@prisma/client";

import { AuditReason, AuditService } from "../audit/audit.service";
import { ApiException } from "../common/errors/api-error";
import { ErrorCode } from "../common/errors/error-codes";
import { PrismaService } from "../database/prisma.service";
import { lockRoleChanges } from "./role-change-lock";
import { ROLES } from "./roles";

export interface RoleChange {
  readonly actorUserId: string;
  readonly userId: string;
  readonly role: Role;
  readonly requestId: string;
}

export interface RoleGrant {
  readonly actorUserId: string;
  readonly email: string;
  readonly role: Role;
  readonly requestId: string;
}

type Outcome =
  | { readonly kind: "done"; readonly roles: Role[] }
  | { readonly kind: "user-not-found" }
  | { readonly kind: "last-owner" };

export interface UsersQuery {
  /** Part of the email or the name, matched without regard to case. Empty lists everyone. */
  readonly search: string;
  readonly page: number;
  readonly pageSize: number;
}

export interface UserSummary {
  readonly userId: string;
  readonly email: string;
  /** The name from the user's Google account, or null before their first sign-in. */
  readonly name: string | null;
  readonly roles: Role[];
  readonly lastSignInAt: Date | null;
}

export interface UsersPage {
  readonly items: UserSummary[];
  readonly total: number;
}

/** Granting and revoking roles (D-017: the owner only, enforced by the controller). */
@Injectable()
export class AccessService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /**
   * One page of the institute's users, ordered by email, with their roles and last successful
   * sign-in. Read only (a GET never writes). The last sign-in is taken from the audit log
   * (article 54), which records every sign-in; no column is added for it.
   */
  async listUsers(query: UsersQuery): Promise<UsersPage> {
    const where: Prisma.UserWhereInput =
      query.search === ""
        ? {}
        : {
            OR: [
              { email: { contains: escapeLike(query.search), mode: "insensitive" } },
              { name: { contains: escapeLike(query.search), mode: "insensitive" } },
            ],
          };
    const [total, users] = await this.prisma.$transaction([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        orderBy: [{ email: "asc" }, { id: "asc" }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        select: { id: true, email: true, name: true, roles: { select: { role: true } } },
      }),
    ]);
    const ids = users.map(({ id }) => id);
    const signIns =
      ids.length === 0
        ? []
        : await this.prisma.auditEvent.groupBy({
            by: ["actorUserId"],
            where: {
              action: AuditAction.sign_in,
              outcome: AuditOutcome.success,
              actorUserId: { in: ids },
            },
            _max: { occurredAt: true },
          });
    const lastSignIn = new Map(
      signIns.map((entry) => [entry.actorUserId, entry._max.occurredAt] as const),
    );
    return {
      total,
      items: users.map((user) => {
        const held = new Set(user.roles.map(({ role }) => role));
        return {
          userId: user.id,
          email: user.email,
          name: user.name,
          roles: ROLES.filter((role) => held.has(role)),
          lastSignInAt: lastSignIn.get(user.id) ?? null,
        };
      }),
    };
  }

  /**
   * Grants a role to the person with this email, registering them first if the institute has
   * no user with it. Their Google account is linked when they first sign in themselves.
   * Granting a role the user already holds changes nothing (safe to repeat).
   */
  async grant(grant: RoleGrant): Promise<{ userId: string; roles: Role[] }> {
    const email = grant.email.trim().toLowerCase();
    return this.prisma.$transaction(async (tx) => {
      await lockRoleChanges(tx);
      const user = await tx.user.upsert({
        where: { email },
        create: { email },
        update: {},
        select: { id: true },
      });
      const created = await tx.userRole.createMany({
        data: [{ userId: user.id, role: grant.role, grantedById: grant.actorUserId }],
        skipDuplicates: true,
      });
      if (created.count > 0) {
        await this.audit.record(
          auditOf(AuditAction.role_granted, { ...grant, userId: user.id }, AuditOutcome.success),
          tx,
        );
      }
      return { userId: user.id, roles: await rolesOf(tx, user.id) };
    });
  }

  /**
   * Revokes a role and ends the sessions opened with it. Revoking a role the user does not hold
   * changes nothing. The last owner role in the system cannot be revoked.
   */
  async revoke(change: RoleChange): Promise<Role[]> {
    const outcome = await this.prisma.$transaction(async (tx): Promise<Outcome> => {
      await lockRoleChanges(tx);
      if (!(await userExists(tx, change.userId))) {
        return { kind: "user-not-found" };
      }
      if (change.role === Role.owner) {
        const owners = await tx.userRole.findMany({
          where: { role: Role.owner },
          select: { userId: true },
        });
        const isOwner = owners.some(({ userId }) => userId === change.userId);
        if (isOwner && owners.length === 1) {
          return { kind: "last-owner" };
        }
      }
      const deleted = await tx.userRole.deleteMany({
        where: { userId: change.userId, role: change.role },
      });
      if (deleted.count > 0) {
        await tx.session.deleteMany({ where: { userId: change.userId, role: change.role } });
        await this.audit.record(
          auditOf(AuditAction.role_revoked, change, AuditOutcome.success),
          tx,
        );
        if (change.role === Role.teacher) {
          await this.unassignAll(tx, change);
        }
        if (change.role === Role.supervisor) {
          await this.removeScopes(tx, change);
        }
      }
      return { kind: "done", roles: await rolesOf(tx, change.userId) };
    });
    return this.settle(AuditAction.role_revoked, change, outcome);
  }

  /**
   * Someone who is no longer a teacher teaches nothing (D-030): their assignments go with the
   * role, each one logged, so no assignment is left that the screens cannot show or remove.
   */
  private async unassignAll(tx: Tx, change: RoleChange): Promise<void> {
    const assignments = await tx.teachingAssignment.findMany({
      where: { teacherId: change.userId },
      select: { offeringId: true },
    });
    if (assignments.length === 0) return;
    await tx.teachingAssignment.deleteMany({ where: { teacherId: change.userId } });
    for (const { offeringId } of assignments) {
      await this.audit.record(
        {
          ...auditOf(AuditAction.teaching_unassigned, change, AuditOutcome.success),
          entityType: "subject_offering",
          entityId: offeringId,
        },
        tx,
      );
    }
  }

  /** Someone who is no longer a supervisor supervises nothing (D-031): their scope goes too. */
  private async removeScopes(tx: Tx, change: RoleChange): Promise<void> {
    const scopes = await tx.supervisionScope.findMany({
      where: { supervisorId: change.userId },
      select: { kind: true, stageId: true, yearId: true, departmentId: true },
    });
    if (scopes.length === 0) return;
    await tx.supervisionScope.deleteMany({ where: { supervisorId: change.userId } });
    const types = { stage: "academic_stage", year: "academic_year", department: "department" };
    for (const scope of scopes) {
      await this.audit.record(
        {
          ...auditOf(AuditAction.supervision_scope_removed, change, AuditOutcome.success),
          entityType: types[scope.kind],
          entityId: scope.stageId ?? scope.yearId ?? scope.departmentId,
        },
        tx,
      );
    }
  }

  private async settle(action: AuditAction, change: RoleChange, outcome: Outcome): Promise<Role[]> {
    switch (outcome.kind) {
      case "done":
        return outcome.roles;
      case "user-not-found":
        await this.audit.recordRejection(
          auditOf(action, change, AuditOutcome.failure, AuditReason.UserNotFound),
        );
        throw new ApiException(
          HttpStatus.NOT_FOUND,
          ErrorCode.NotFound,
          "المستخدم المطلوب غير موجود.",
        );
      case "last-owner":
        await this.audit.recordRejection(
          auditOf(action, change, AuditOutcome.failure, AuditReason.LastOwner),
        );
        throw new ApiException(
          HttpStatus.CONFLICT,
          ErrorCode.Conflict,
          "لا يمكن سحب دور المالك من آخر مالك في النظام.",
        );
    }
  }
}

type Tx = Prisma.TransactionClient;

/**
 * Prisma passes `contains` to PostgreSQL LIKE as is, so `%`, `_` and the backslash would act as
 * wildcards. They are escaped to be matched literally.
 */
function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, (character) => `\\${character}`);
}

async function userExists(tx: Tx, userId: string): Promise<boolean> {
  return (await tx.user.count({ where: { id: userId } })) > 0;
}

async function rolesOf(tx: Tx, userId: string): Promise<Role[]> {
  const rows = await tx.userRole.findMany({ where: { userId }, select: { role: true } });
  const held = new Set(rows.map(({ role }) => role));
  return ROLES.filter((role) => held.has(role));
}

function auditOf(
  action: AuditAction,
  change: RoleChange,
  outcome: AuditOutcome,
  reason?: AuditReason,
) {
  return {
    action,
    outcome,
    actorUserId: change.actorUserId,
    targetUserId: change.userId,
    role: change.role,
    reason: reason ?? null,
    requestId: change.requestId,
  };
}
