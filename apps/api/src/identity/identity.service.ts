import { HttpStatus, Injectable, Logger } from "@nestjs/common";
import { AuditAction, AuditOutcome, Prisma, type Role } from "@prisma/client";

import { ROLE_NAMES } from "../access/roles";
import { AuditReason, AuditService } from "../audit/audit.service";
import { ApiException } from "../common/errors/api-error";
import { ErrorCode } from "../common/errors/error-codes";
import { PrismaService } from "../database/prisma.service";
import {
  type GoogleIdentity,
  GoogleIdTokenVerifier,
  GoogleKeysUnavailableError,
  InvalidGoogleTokenError,
} from "./google-id-token.verifier";
import { type AuthenticatedSession, SessionService } from "./session.service";

export interface SignInRequest {
  readonly idToken: string;
  readonly role: Role;
  readonly requestId: string;
}

export interface SignedIn {
  readonly token: string;
  readonly userId: string;
  readonly role: Role;
  readonly roles: readonly Role[];
  readonly expiresAt: Date;
  readonly name: string | null;
}

/** Sign-in with Google only (D-010), then a check that the account holds the chosen role (D-008). */
@Injectable()
export class IdentityService {
  private readonly logger = new Logger("Identity");

  constructor(
    private readonly prisma: PrismaService,
    private readonly google: GoogleIdTokenVerifier,
    private readonly sessions: SessionService,
    private readonly audit: AuditService,
  ) {}

  async signIn({ idToken, role, requestId }: SignInRequest): Promise<SignedIn> {
    const reject = async (
      status: number,
      code: ErrorCode,
      reason: AuditReason,
      message: string,
      actorUserId: string | null = null,
    ): Promise<never> => {
      await this.audit.recordRejection({
        action: AuditAction.sign_in,
        outcome: AuditOutcome.failure,
        actorUserId,
        role,
        reason,
        requestId,
      });
      throw new ApiException(status, code, message);
    };

    if (!this.google.isConfigured) {
      return reject(
        HttpStatus.SERVICE_UNAVAILABLE,
        ErrorCode.ServiceUnavailable,
        AuditReason.GoogleSignInNotConfigured,
        "الدخول بحساب Google غير مهيأ بعد في هذا الخادم.",
      );
    }

    let identity: GoogleIdentity;
    try {
      identity = await this.google.verify(idToken);
    } catch (error) {
      if (error instanceof InvalidGoogleTokenError) {
        return reject(
          HttpStatus.UNAUTHORIZED,
          ErrorCode.Unauthenticated,
          AuditReason.InvalidGoogleToken,
          "تعذر التحقق من حساب Google. أعد المحاولة.",
        );
      }
      if (!(error instanceof GoogleKeysUnavailableError)) {
        throw error;
      }
      // Google is down or unreachable: the user should retry later, not sign in again (503).
      this.logger.error({
        message: "Google signing keys unavailable",
        requestId,
        error: describeCause(error.cause),
      });
      throw new ApiException(
        HttpStatus.SERVICE_UNAVAILABLE,
        ErrorCode.ServiceUnavailable,
        "تعذر التحقق من حساب Google الآن. حاول مرة أخرى بعد قليل.",
        undefined,
        { cause: error },
      );
    }

    const user = await this.findUser(identity);
    if (user === null) {
      return reject(
        HttpStatus.FORBIDDEN,
        ErrorCode.Forbidden,
        AuditReason.AccountNotRegistered,
        "هذا الحساب غير مسجل في المعهد. تواصل مع إدارة المعهد.",
      );
    }
    if (!user.roles.includes(role)) {
      return reject(
        HttpStatus.FORBIDDEN,
        ErrorCode.Forbidden,
        AuditReason.RoleNotHeld,
        `هذا الحساب لا يملك واجهة «${ROLE_NAMES[role]}». اختر الواجهة المخصصة لك.`,
        user.id,
      );
    }

    const name = identity.name ?? null;
    const opened = await this.prisma.$transaction(async (tx) => {
      if (name !== null) {
        // Keeps the name of the Google account current; a missing name leaves the stored one.
        // OR with null: in SQL, NOT (name = x) is not true for a NULL name.
        await tx.user.updateMany({
          where: { id: user.id, OR: [{ name: null }, { NOT: { name } }] },
          data: { name },
        });
      }
      const session = await this.sessions.open(user.id, role, tx);
      await this.audit.record(
        {
          action: AuditAction.sign_in,
          outcome: AuditOutcome.success,
          actorUserId: user.id,
          role,
          requestId,
        },
        tx,
      );
      return session;
    });

    return {
      token: opened.token,
      userId: user.id,
      role,
      roles: user.roles,
      expiresAt: opened.expiresAt,
      name: name ?? (await this.nameOf(user.id)),
    };
  }

  /** The stored name of a user, for the session view; null when none is known yet. */
  async nameOf(userId: string): Promise<string | null> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { name: true },
    });
    return user?.name ?? null;
  }

  async signOut(session: AuthenticatedSession, requestId: string): Promise<void> {
    await this.sessions.close(session.sessionId);
    await this.audit.record({
      action: AuditAction.sign_out,
      outcome: AuditOutcome.success,
      actorUserId: session.userId,
      role: session.role,
      requestId,
    });
  }

  /**
   * Finds the registered user of a Google account, by its stable subject. A user the institute
   * registered by email, whose account is not linked yet, is linked on their first sign-in, only
   * when Google verified that email. Never creates a user (article 43).
   */
  private async findUser(identity: GoogleIdentity): Promise<{ id: string; roles: Role[] } | null> {
    const linked = await this.findLinkedUser(identity.subject);
    if (linked !== null) {
      return linked;
    }
    if (identity.verifiedEmail === null) {
      return null;
    }

    const registered = await this.prisma.user.findFirst({
      where: { email: identity.verifiedEmail, googleAccount: null },
      select: { id: true, roles: { select: { role: true } } },
    });
    if (registered === null) {
      return null;
    }
    try {
      await this.prisma.googleAccount.create({
        data: { subject: identity.subject, userId: registered.id },
      });
    } catch (error) {
      // A parallel sign-in linked it first: use whatever that request linked.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        return this.findLinkedUser(identity.subject);
      }
      throw error;
    }
    return { id: registered.id, roles: registered.roles.map(({ role }) => role) };
  }

  private async findLinkedUser(subject: string): Promise<{ id: string; roles: Role[] } | null> {
    const linked = await this.prisma.googleAccount.findUnique({
      where: { subject },
      select: { user: { select: { id: true, roles: { select: { role: true } } } } },
    });
    return linked === null
      ? null
      : { id: linked.user.id, roles: linked.user.roles.map(({ role }) => role) };
  }
}

function describeCause(cause: unknown): string {
  return cause instanceof Error ? `${cause.name}: ${cause.message}` : String(cause);
}
