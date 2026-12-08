import { HttpStatus, Injectable } from "@nestjs/common";
import { AuditAction, AuditOutcome, type Prisma, Role } from "@prisma/client";

import { AuditReason, AuditService } from "../audit/audit.service";
import { ApiException } from "../common/errors/api-error";
import { ErrorCode } from "../common/errors/error-codes";
import { PrismaService } from "../database/prisma.service";
import { ROLES } from "./roles";

/**
 * Key of the PostgreSQL advisory lock that serialises role changes, so two owners revoking each
 * other at the same moment cannot leave the system without an owner.
 */
const ROLE_CHANGE_LOCK = 0x5_10_05;

export interface RoleChange {
  readonly actorUserId: string;
  readonly userId: string;
  readonly role: Role;
  readonly requestId: string;
}

type Outcome =
  | { readonly kind: "done"; readonly changed: boolean; readonly roles: Role[] }
  | { readonly kind: "user-not-found" }
  | { readonly kind: "last-owner" };

/** Granting and revoking roles (D-017: the owner only, enforced by the controller). */
@Injectable()
export class AccessService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** Grants a role. Granting a role the user already holds changes nothing (safe to repeat). */
  async grant(change: RoleChange): Promise<Role[]> {
    const outcome = await this.prisma.$transaction(async (tx): Promise<Outcome> => {
      await lockRoleChanges(tx);
      if (!(await userExists(tx, change.userId))) {
        return { kind: "user-not-found" };
      }
      const created = await tx.userRole.createMany({
        data: [{ userId: change.userId, role: change.role, grantedById: change.actorUserId }],
        skipDuplicates: true,
      });
      const changed = created.count > 0;
      if (changed) {
        await this.audit.record(
          auditOf(AuditAction.role_granted, change, AuditOutcome.success),
          tx,
        );
      }
      return { kind: "done", changed, roles: await rolesOf(tx, change.userId) };
    });
    return this.settle(AuditAction.role_granted, change, outcome);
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
      const changed = deleted.count > 0;
      if (changed) {
        await tx.session.deleteMany({ where: { userId: change.userId, role: change.role } });
        await this.audit.record(
          auditOf(AuditAction.role_revoked, change, AuditOutcome.success),
          tx,
        );
      }
      return { kind: "done", changed, roles: await rolesOf(tx, change.userId) };
    });
    return this.settle(AuditAction.role_revoked, change, outcome);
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

async function lockRoleChanges(tx: Tx): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(${ROLE_CHANGE_LOCK})`;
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
