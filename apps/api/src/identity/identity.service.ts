import { HttpStatus, Injectable, Logger } from "@nestjs/common";
import { AuditAction, AuditOutcome, Prisma, RegistrationStatus, Role } from "@prisma/client";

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
import { hashForUnknownAccount, verifyPassword } from "./password";
import { type AuthenticatedSession, SessionService } from "./session.service";

export interface SignInRequest {
  readonly idToken: string;
  readonly role: Role;
  readonly requestId: string;
}

export interface PasswordSignInRequest {
  readonly email: string;
  readonly password: string;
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

/**
 * Sign-in with Google (D-010), or with email and password for students who registered that way
 * (D-027), then a check that the account holds the chosen role (D-008). A student whose own
 * registration is not accepted yet holds no role and is told so (D-028).
 */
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
    const reject = (
      status: number,
      code: ErrorCode,
      reason: AuditReason,
      message: string,
      actorUserId: string | null = null,
    ): Promise<never> =>
      this.refuse({ status, code, reason, message, role, requestId, actorUserId });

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
      return this.refuseMissingRole(user.id, role, requestId);
    }

    return this.open(user.id, user.roles, role, requestId, identity.name ?? null);
  }

  /**
   * Sign-in with the email and password a student registered with (D-027), to the student
   * interface only. An unknown email and a wrong password get the same answer, in about the same
   * time, so the answer does not tell whether an account exists.
   */
  async signInWithPassword({
    email,
    password,
    role,
    requestId,
  }: PasswordSignInRequest): Promise<SignedIn> {
    const user = await this.prisma.user.findUnique({
      where: { email: email.toLowerCase() },
      select: { id: true, passwordHash: true, roles: { select: { role: true } } },
    });
    const hash = user?.passwordHash ?? (await hashForUnknownAccount());
    const matches = await verifyPassword(password, hash);
    if (user?.passwordHash == null || !matches) {
      return this.refuse({
        status: HttpStatus.UNAUTHORIZED,
        code: ErrorCode.Unauthenticated,
        reason: AuditReason.InvalidPassword,
        message: "البريد الإلكتروني أو كلمة المرور غير صحيحة.",
        role,
        requestId,
        actorUserId: user?.id ?? null,
      });
    }
    if (role !== Role.student) {
      return this.refuse({
        status: HttpStatus.FORBIDDEN,
        code: ErrorCode.Forbidden,
        reason: AuditReason.PasswordRoleNotAllowed,
        message: "الدخول بالبريد وكلمة المرور متاح لواجهة الطالب وحدها.",
        role,
        requestId,
        actorUserId: user.id,
      });
    }
    const roles = user.roles.map((entry) => entry.role);
    if (!roles.includes(role)) {
      return this.refuseMissingRole(user.id, role, requestId);
    }
    return this.open(user.id, roles, role, requestId, null);
  }

  /** Opens the session, keeps the Google name current, and records the sign-in, atomically. */
  private async open(
    userId: string,
    roles: Role[],
    role: Role,
    requestId: string,
    name: string | null,
  ): Promise<SignedIn> {
    const opened = await this.prisma.$transaction(async (tx) => {
      if (name !== null) {
        // Keeps the name of the Google account current; a missing name leaves the stored one.
        // OR with null: in SQL, NOT (name = x) is not true for a NULL name.
        await tx.user.updateMany({
          where: { id: userId, OR: [{ name: null }, { NOT: { name } }] },
          data: { name },
        });
      }
      const session = await this.sessions.open(userId, role, tx);
      await this.audit.record(
        {
          action: AuditAction.sign_in,
          outcome: AuditOutcome.success,
          actorUserId: userId,
          role,
          requestId,
        },
        tx,
      );
      return session;
    });

    return {
      token: opened.token,
      userId,
      role,
      roles,
      expiresAt: opened.expiresAt,
      name: name ?? (await this.nameOf(userId)),
    };
  }

  /**
   * The account does not hold the chosen role. A student's own registration that is pending or
   * rejected is named, so the student knows why (D-028).
   */
  private async refuseMissingRole(userId: string, role: Role, requestId: string): Promise<never> {
    const registration = await this.prisma.studentRegistration.findUnique({
      where: { userId },
      select: { status: true },
    });
    const base = { role, requestId, actorUserId: userId, status: HttpStatus.FORBIDDEN };
    if (registration?.status === RegistrationStatus.pending) {
      return this.refuse({
        ...base,
        code: ErrorCode.AccountPending,
        reason: AuditReason.RegistrationPending,
        message: "حسابك قيد المراجعة. ستتمكن من الدخول بعد قبول إدارة المعهد.",
      });
    }
    if (registration?.status === RegistrationStatus.rejected) {
      return this.refuse({
        ...base,
        code: ErrorCode.Forbidden,
        reason: AuditReason.RegistrationRejected,
        message: "لم يُقبل طلب التسجيل. تواصل مع إدارة المعهد.",
      });
    }
    return this.refuse({
      ...base,
      code: ErrorCode.Forbidden,
      reason: AuditReason.RoleNotHeld,
      message: `هذا الحساب لا يملك واجهة «${ROLE_NAMES[role]}». اختر الواجهة المخصصة لك.`,
    });
  }

  /** Records a refused sign-in, then throws the answer the user sees. */
  private async refuse(refusal: {
    status: number;
    code: ErrorCode;
    reason: AuditReason;
    message: string;
    role: Role;
    requestId: string;
    actorUserId: string | null;
  }): Promise<never> {
    await this.audit.recordRejection({
      action: AuditAction.sign_in,
      outcome: AuditOutcome.failure,
      actorUserId: refusal.actorUserId,
      role: refusal.role,
      reason: refusal.reason,
      requestId: refusal.requestId,
    });
    throw new ApiException(refusal.status, refusal.code, refusal.message);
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
      // Google has just proved who owns this email; a password was never checked against it
      // (D-027 has no email verification yet, Q-16). So linking removes any password and closes
      // the sessions it opened: whoever registered the email with a password loses the account
      // to its real owner, and the two never share it.
      await this.prisma.$transaction([
        this.prisma.googleAccount.create({
          data: { subject: identity.subject, userId: registered.id },
        }),
        this.prisma.user.update({ where: { id: registered.id }, data: { passwordHash: null } }),
        this.prisma.session.deleteMany({ where: { userId: registered.id } }),
      ]);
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
