import { createParamDecorator, type ExecutionContext } from "@nestjs/common";
import type { Request } from "express";

import type { AuthenticatedSession } from "./session.service";

const sessions = new WeakMap<Request, AuthenticatedSession>();

/** Attaches the session found by the authentication guard to the request. */
export function attachSession(request: Request, session: AuthenticatedSession): void {
  sessions.set(request, session);
}

/** The session of the request, or undefined on public endpoints called without one. */
export function sessionOf(request: Request): AuthenticatedSession | undefined {
  return sessions.get(request);
}

/** Injects the caller's session into a controller method of a non-public endpoint. */
export const CurrentSession = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthenticatedSession => {
    const session = sessionOf(context.switchToHttp().getRequest<Request>());
    if (session === undefined) {
      // Only reachable if a public endpoint asks for a session: a programming error.
      throw new Error("CurrentSession used on an endpoint without a session");
    }
    return session;
  },
);
