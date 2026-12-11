import { Injectable, Logger } from "@nestjs/common";
import type { AuditAction, AuditOutcome, Prisma, Role } from "@prisma/client";

import { PrismaService } from "../database/prisma.service";

/**
 * Stable reason codes written to the audit log: why an operation failed, or why the system
 * performed one with no actor.
 */
export const AuditReason = {
  InvalidGoogleToken: "INVALID_GOOGLE_TOKEN",
  GoogleSignInNotConfigured: "GOOGLE_SIGN_IN_NOT_CONFIGURED",
  AccountNotRegistered: "ACCOUNT_NOT_REGISTERED",
  RoleNotHeld: "ROLE_NOT_HELD",
  UntrustedOrigin: "UNTRUSTED_ORIGIN",
  LastOwner: "LAST_OWNER",
  UserNotFound: "USER_NOT_FOUND",
  /** The owner role granted at startup to INITIAL_OWNER_EMAIL because no owner existed (D-020). */
  InitialOwner: "INITIAL_OWNER",
  /** Academic structure (T02-01). */
  NotFound: "NOT_FOUND",
  HasDependents: "HAS_DEPENDENTS",
  AlreadyOffered: "ALREADY_OFFERED",
  StaleOrder: "STALE_ORDER",
  /** Student registration and password sign-in (D-027, D-028). */
  InvalidPassword: "INVALID_PASSWORD",
  PasswordRoleNotAllowed: "PASSWORD_ROLE_NOT_ALLOWED",
  RegistrationPending: "REGISTRATION_PENDING",
  RegistrationRejected: "REGISTRATION_REJECTED",
  AlreadyRegistered: "ALREADY_REGISTERED",
  AlreadyDecided: "ALREADY_DECIDED",
  /** A supervisor acted outside the stages, years or departments of their scope (D-031). */
  OutOfScope: "OUT_OF_SCOPE",
} as const;
export type AuditReason = (typeof AuditReason)[keyof typeof AuditReason];

/**
 * One audit entry: who did what, with which outcome (article 54). It must never carry tokens,
 * emails or any other personal data: only user and record ids, a role, stable codes and the
 * request id.
 */
export interface AuditEntry {
  readonly action: AuditAction;
  readonly outcome: AuditOutcome;
  readonly actorUserId?: string | null;
  readonly targetUserId?: string | null;
  readonly role?: Role | null;
  readonly reason?: AuditReason | null;
  readonly route?: string | null;
  readonly requestId?: string | null;
  /** Kind of record changed, such as "academic_stage" (academic operations). */
  readonly entityType?: string | null;
  readonly entityId?: string | null;
}

/** A Prisma client or an open transaction, so entries can be written atomically with a change. */
type AuditWriter = Pick<Prisma.TransactionClient, "auditEvent">;

/** The central audit log. The only writer of the audit_events table. */
@Injectable()
export class AuditService {
  private readonly logger = new Logger("Audit");

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Writes an entry. Pass the transaction of the audited change so both commit or fail together.
   */
  async record(entry: AuditEntry, writer: AuditWriter = this.prisma): Promise<void> {
    await writer.auditEvent.create({ data: { ...entry } });
  }

  /**
   * Writes an entry about a request that is being rejected anyway. A failure to write is logged
   * and never replaces the rejection the user should see.
   */
  async recordRejection(entry: AuditEntry): Promise<void> {
    try {
      await this.record(entry);
    } catch (error) {
      this.logger.error({
        message: "Audit entry could not be written",
        action: entry.action,
        reason: entry.reason,
        requestId: entry.requestId,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
}
