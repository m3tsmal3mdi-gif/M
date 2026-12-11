import { HttpStatus, Injectable, Logger } from "@nestjs/common";
import {
  AuditAction,
  AuditOutcome,
  Prisma,
  RegistrationMethod,
  RegistrationStatus,
  Role,
} from "@prisma/client";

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
import { hashPassword } from "./password";
import type {
  GoogleRegistrationInput,
  PasswordRegistrationInput,
  RegistrationStatusValue,
  RegistrationView,
  StudentDetailsInput,
} from "./registration.dto";

/** The oldest birth date accepted: anything earlier is a typing mistake. */
const EARLIEST_BIRTH_DATE = Date.UTC(1900, 0, 1);

const ALREADY_REGISTERED = "هذا الحساب مسجل في المعهد بالفعل. سجّل الدخول.";

export interface RegistrationPage {
  readonly items: RegistrationView[];
  readonly total: number;
}

/**
 * A student creating their own account (D-027): with Google, or with email and password. The
 * account waits, without any role, until the owner accepts it and the student role is granted
 * (D-028). Nothing else is created on the way.
 */
@Injectable()
export class RegistrationService {
  private readonly logger = new Logger("Registration");

  constructor(
    private readonly prisma: PrismaService,
    private readonly google: GoogleIdTokenVerifier,
    private readonly audit: AuditService,
  ) {}

  async registerWithGoogle(input: GoogleRegistrationInput, requestId: string): Promise<void> {
    const birthDate = parseBirthDate(input.birthDate);
    const identity = await this.verifyGoogle(input.idToken, requestId);
    if (identity.verifiedEmail === null) {
      throw new ApiException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.BadRequest,
        "بريد حساب Google غير موثّق. وثّقه في Google أو سجّل بالبريد وكلمة المرور.",
      );
    }
    const linked = await this.prisma.googleAccount.findUnique({
      where: { subject: identity.subject },
      select: { userId: true },
    });
    if (linked !== null) {
      return this.refuseExisting(requestId, linked.userId);
    }
    await this.create(
      {
        email: identity.verifiedEmail,
        name: identity.name ?? input.fullName,
        googleAccount: { create: { subject: identity.subject } },
      },
      RegistrationMethod.google,
      input,
      birthDate,
      requestId,
    );
  }

  async registerWithPassword(input: PasswordRegistrationInput, requestId: string): Promise<void> {
    const birthDate = parseBirthDate(input.birthDate);
    await this.create(
      {
        email: input.email.toLowerCase(),
        name: input.fullName,
        passwordHash: await hashPassword(input.password),
      },
      RegistrationMethod.password,
      input,
      birthDate,
      requestId,
    );
  }

  /** Registrations in one status, oldest first, for the owner. */
  async list(
    status: RegistrationStatusValue,
    page: number,
    pageSize: number,
  ): Promise<RegistrationPage> {
    const where = { status: RegistrationStatus[status] };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.studentRegistration.count({ where }),
      this.prisma.studentRegistration.findMany({
        where,
        orderBy: [{ createdAt: "asc" }, { userId: "asc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { user: { select: { email: true } } },
      }),
    ]);
    return {
      total,
      items: rows.map((row) => ({
        userId: row.userId,
        email: row.user.email,
        method: row.method,
        fullName: row.fullName,
        birthDate: row.birthDate.toISOString().slice(0, 10),
        gender: row.gender,
        nationality: row.nationality,
        phone: row.phone,
        status: row.status,
        createdAt: row.createdAt.toISOString(),
        decidedAt: row.decidedAt?.toISOString() ?? null,
      })),
    };
  }

  /**
   * Accepts a pending registration, granting the student role, or rejects it (D-028). Only a
   * pending registration can be decided, so a repeated request changes nothing twice.
   */
  async decide(
    userId: string,
    accept: boolean,
    actorUserId: string,
    requestId: string,
  ): Promise<void> {
    const action = accept ? AuditAction.registration_accepted : AuditAction.registration_rejected;
    const outcome = await this.prisma.$transaction(async (tx) => {
      const decided = await tx.studentRegistration.updateMany({
        where: { userId, status: RegistrationStatus.pending },
        data: {
          status: accept ? RegistrationStatus.accepted : RegistrationStatus.rejected,
          decidedById: actorUserId,
          decidedAt: new Date(),
        },
      });
      if (decided.count === 0) {
        const exists = await tx.studentRegistration.count({ where: { userId } });
        return exists === 0 ? "not-found" : "already-decided";
      }
      if (accept) {
        await tx.userRole.upsert({
          where: { userId_role: { userId, role: Role.student } },
          create: { userId, role: Role.student, grantedById: actorUserId },
          update: {},
        });
      }
      await this.audit.record(
        {
          action,
          outcome: AuditOutcome.success,
          actorUserId,
          targetUserId: userId,
          role: Role.student,
          requestId,
        },
        tx,
      );
      return "done";
    });

    if (outcome === "done") return;
    await this.audit.recordRejection({
      action,
      outcome: AuditOutcome.failure,
      actorUserId,
      targetUserId: userId,
      role: Role.student,
      reason: outcome === "not-found" ? AuditReason.NotFound : AuditReason.AlreadyDecided,
      requestId,
    });
    if (outcome === "not-found") {
      throw new ApiException(HttpStatus.NOT_FOUND, ErrorCode.NotFound, "طلب التسجيل غير موجود.");
    }
    throw new ApiException(HttpStatus.CONFLICT, ErrorCode.Conflict, "حُسم هذا الطلب من قبل.");
  }

  private async create(
    user: Omit<Prisma.UserCreateInput, "registration">,
    method: RegistrationMethod,
    details: StudentDetailsInput,
    birthDate: Date,
    requestId: string,
  ): Promise<void> {
    try {
      await this.prisma.$transaction(async (tx) => {
        const created = await tx.user.create({
          data: {
            ...user,
            registration: {
              create: {
                method,
                fullName: details.fullName,
                birthDate,
                gender: details.gender,
                nationality: details.nationality,
                phone: details.phone,
              },
            },
          },
          select: { id: true },
        });
        await this.audit.record(
          {
            action: AuditAction.student_registered,
            outcome: AuditOutcome.success,
            actorUserId: created.id,
            requestId,
          },
          tx,
        );
      });
    } catch (error) {
      // The email (or the Google account) is already registered.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        return this.refuseExisting(requestId, null);
      }
      throw error;
    }
  }

  private async refuseExisting(requestId: string, actorUserId: string | null): Promise<never> {
    await this.audit.recordRejection({
      action: AuditAction.student_registered,
      outcome: AuditOutcome.failure,
      actorUserId,
      reason: AuditReason.AlreadyRegistered,
      requestId,
    });
    throw new ApiException(HttpStatus.CONFLICT, ErrorCode.Conflict, ALREADY_REGISTERED);
  }

  private async verifyGoogle(idToken: string, requestId: string): Promise<GoogleIdentity> {
    if (!this.google.isConfigured) {
      throw new ApiException(
        HttpStatus.SERVICE_UNAVAILABLE,
        ErrorCode.ServiceUnavailable,
        "التسجيل بحساب Google غير مهيأ بعد في هذا الخادم.",
      );
    }
    try {
      return await this.google.verify(idToken);
    } catch (error) {
      if (error instanceof InvalidGoogleTokenError) {
        await this.audit.recordRejection({
          action: AuditAction.student_registered,
          outcome: AuditOutcome.failure,
          reason: AuditReason.InvalidGoogleToken,
          requestId,
        });
        throw new ApiException(
          HttpStatus.UNAUTHORIZED,
          ErrorCode.Unauthenticated,
          "تعذر التحقق من حساب Google. أعد المحاولة.",
        );
      }
      if (!(error instanceof GoogleKeysUnavailableError)) throw error;
      this.logger.error({ message: "Google signing keys unavailable", requestId });
      throw new ApiException(
        HttpStatus.SERVICE_UNAVAILABLE,
        ErrorCode.ServiceUnavailable,
        "تعذر التحقق من حساب Google الآن. حاول مرة أخرى بعد قليل.",
        undefined,
        { cause: error },
      );
    }
  }
}

/** A real calendar date, not in the future and not before 1900; otherwise 400. */
export function parseBirthDate(text: string): Date {
  const date = new Date(`${text}T00:00:00.000Z`);
  const valid =
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === text &&
    date.getTime() >= EARLIEST_BIRTH_DATE &&
    date.getTime() <= Date.now();
  if (!valid) {
    throw new ApiException(
      HttpStatus.BAD_REQUEST,
      ErrorCode.ValidationFailed,
      "تاريخ الميلاد غير صحيح.",
    );
  }
  return date;
}
