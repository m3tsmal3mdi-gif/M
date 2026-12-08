import { Injectable } from "@nestjs/common";
import type { Prisma, Role } from "@prisma/client";

import { PrismaService } from "../database/prisma.service";
import {
  generateSessionToken,
  hashSessionToken,
  SESSION_LIFETIME_MS,
  SESSION_REFRESH_INTERVAL_MS,
} from "./session-token";

/** A valid session, as seen by guards and controllers. */
export interface AuthenticatedSession {
  readonly sessionId: string;
  readonly userId: string;
  /** The role (interface) chosen at sign-in. Every check is made against it. */
  readonly role: Role;
  /** All the roles the user holds now (D-013). */
  readonly roles: readonly Role[];
  readonly expiresAt: Date;
  /** True when this request pushed the expiry forward, so the cookie must be renewed. */
  readonly refreshed: boolean;
}

export interface OpenedSession {
  readonly token: string;
  readonly sessionId: string;
  readonly expiresAt: Date;
}

/** Server-side sessions (D-018). Only token hashes are stored. */
@Injectable()
export class SessionService {
  constructor(private readonly prisma: PrismaService) {}

  /** Opens a session for a role the caller has already checked the user holds. */
  async open(
    userId: string,
    role: Role,
    writer: Pick<Prisma.TransactionClient, "session"> = this.prisma,
    now = new Date(),
  ): Promise<OpenedSession> {
    const token = generateSessionToken();
    const expiresAt = new Date(now.getTime() + SESSION_LIFETIME_MS);
    const session = await writer.session.create({
      data: {
        tokenHash: hashSessionToken(token),
        userId,
        role,
        createdAt: now,
        lastUsedAt: now,
        expiresAt,
      },
      select: { id: true },
    });
    return { token, sessionId: session.id, expiresAt };
  }

  /**
   * Resolves a token to its session, or null when it is unknown, expired, or its role has been
   * revoked since sign-in. Expired and orphaned sessions are deleted. Extends the expiry of a
   * session in use (sliding 30 days).
   */
  async authenticate(token: string, now = new Date()): Promise<AuthenticatedSession | null> {
    const session = await this.prisma.session.findUnique({
      where: { tokenHash: hashSessionToken(token) },
      select: {
        id: true,
        userId: true,
        role: true,
        lastUsedAt: true,
        expiresAt: true,
        user: { select: { roles: { select: { role: true } } } },
      },
    });
    if (session === null) {
      return null;
    }

    const roles = session.user.roles.map(({ role }) => role);
    if (session.expiresAt <= now || !roles.includes(session.role)) {
      await this.prisma.session.deleteMany({ where: { id: session.id } });
      return null;
    }

    let expiresAt = session.expiresAt;
    const refreshed = now.getTime() - session.lastUsedAt.getTime() >= SESSION_REFRESH_INTERVAL_MS;
    if (refreshed) {
      expiresAt = new Date(now.getTime() + SESSION_LIFETIME_MS);
      await this.prisma.session.update({
        where: { id: session.id },
        data: { lastUsedAt: now, expiresAt },
      });
    }

    return {
      sessionId: session.id,
      userId: session.userId,
      role: session.role,
      roles,
      expiresAt,
      refreshed,
    };
  }

  /** Ends a session (sign-out). Ending one that is already gone is not an error. */
  async close(sessionId: string): Promise<void> {
    await this.prisma.session.deleteMany({ where: { id: sessionId } });
  }
}
