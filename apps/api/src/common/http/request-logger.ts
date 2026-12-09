import { Logger } from "@nestjs/common";
import type { NextFunction, Request, Response } from "express";

import { requestIdOf } from "./request-id";

const logger = new Logger("HTTP");

/**
 * Logs one structured line per request. Only the method, the path without its query string,
 * the status and the duration are logged: no headers, cookies, bodies or query parameters,
 * which may carry tokens or personal data. Of X-Forwarded-For only the number of addresses is
 * logged, never the addresses: it tells how many proxies a request passed through, which is the
 * value TRUST_PROXY_HOPS needs.
 */
export function logRequests(request: Request, response: Response, next: NextFunction): void {
  const startedAt = process.hrtime.bigint();
  response.on("finish", () => {
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
    logger.log({
      message: "Request completed",
      requestId: requestIdOf(response),
      method: request.method,
      path: request.path,
      status: response.statusCode,
      durationMs: Math.round(durationMs * 10) / 10,
      forwardedFor: countForwardedFor(request.headers["x-forwarded-for"]),
    });
  });
  next();
}

/** Number of addresses in X-Forwarded-For (0 without the header). */
export function countForwardedFor(header: string | string[] | undefined): number {
  const values = Array.isArray(header) ? header : header === undefined ? [] : [header];
  return values.flatMap((value) => value.split(",")).filter((address) => address.trim() !== "")
    .length;
}
