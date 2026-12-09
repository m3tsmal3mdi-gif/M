import { Inject, Injectable, Logger, type OnApplicationBootstrap } from "@nestjs/common";
import { AuditAction, AuditOutcome, Role } from "@prisma/client";

import { AuditReason, AuditService } from "../audit/audit.service";
import { APP_CONFIG, type AppConfig } from "../config/app-config";
import { PrismaService } from "../database/prisma.service";
import { lockRoleChanges } from "./role-change-lock";

/** What {@link InitialOwnerService.ensure} did. */
export type InitialOwnerOutcome =
  | { readonly kind: "not-configured" }
  | { readonly kind: "owner-exists" }
  | { readonly kind: "granted"; readonly userId: string; readonly userCreated: boolean };

/**
 * The first owner (D-020). At startup, if no user holds the owner role, the person whose email is
 * in INITIAL_OWNER_EMAIL (the institute's official account) is registered if needed and granted
 * it. Once any owner exists this does nothing, even if the variable changes: it never revokes or
 * replaces an owner. Their Google account is linked on their first sign-in, as for any grant.
 */
@Injectable()
export class InitialOwnerService implements OnApplicationBootstrap {
  private readonly logger = new Logger("InitialOwner");

  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /**
   * Runs once the application is initialised, before it listens. A database failure is logged
   * and does not stop the server, which keeps answering /v1/health while the database is down;
   * the next start tries again.
   */
  async onApplicationBootstrap(): Promise<void> {
    if (this.config.initialOwnerEmail === null) {
      return;
    }
    try {
      const outcome = await this.ensure();
      if (outcome.kind === "granted") {
        // The email is personal data and is not logged (article 54); the user id is enough.
        this.logger.log({
          message: "Initial owner granted",
          userId: outcome.userId,
          userCreated: outcome.userCreated,
        });
      }
    } catch (error) {
      this.logger.error({
        message: "Initial owner could not be ensured; it will be tried again on the next start",
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  /**
   * Grants the owner role to INITIAL_OWNER_EMAIL if no owner exists. One transaction under the
   * role-change lock, so several instances starting together grant it, and log it, only once.
   */
  async ensure(): Promise<InitialOwnerOutcome> {
    const email = this.config.initialOwnerEmail;
    if (email === null) {
      return { kind: "not-configured" };
    }
    return this.prisma.$transaction(async (tx): Promise<InitialOwnerOutcome> => {
      await lockRoleChanges(tx);
      if ((await tx.userRole.count({ where: { role: Role.owner } })) > 0) {
        return { kind: "owner-exists" };
      }
      const existing = await tx.user.findUnique({ where: { email }, select: { id: true } });
      const user = existing ?? (await tx.user.create({ data: { email }, select: { id: true } }));
      // No owner exists, so this always adds the role. No one granted it: grantedById stays null.
      await tx.userRole.create({ data: { userId: user.id, role: Role.owner } });
      await this.audit.record(
        {
          action: AuditAction.role_granted,
          outcome: AuditOutcome.success,
          actorUserId: null,
          targetUserId: user.id,
          role: Role.owner,
          reason: AuditReason.InitialOwner,
          requestId: null,
        },
        tx,
      );
      return { kind: "granted", userId: user.id, userCreated: existing === null };
    });
  }
}
