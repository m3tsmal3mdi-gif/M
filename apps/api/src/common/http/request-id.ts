import { randomUUID } from "node:crypto";

import type { NextFunction, Request, Response } from "express";

export const REQUEST_ID_HEADER = "X-Request-Id";

/**
 * Gives every request a server-generated id, returned in the `X-Request-Id` header and in error
 * bodies, so a user report can be matched to the server log. Client-sent ids are ignored.
 */
export function assignRequestId(_request: Request, response: Response, next: NextFunction): void {
  const requestId = randomUUID();
  response.locals.requestId = requestId;
  response.setHeader(REQUEST_ID_HEADER, requestId);
  next();
}

export function requestIdOf(response: Response): string {
  const value: unknown = response.locals.requestId;
  return typeof value === "string" ? value : "unknown";
}
