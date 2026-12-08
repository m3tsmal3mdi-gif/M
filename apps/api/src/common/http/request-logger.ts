import { Logger } from "@nestjs/common";
import type { NextFunction, Request, Response } from "express";

import { requestIdOf } from "./request-id";

const logger = new Logger("HTTP");

/**
 * Logs one structured line per request. Only the method, the path without its query string,
 * the status and the duration are logged: no headers, cookies, bodies or query parameters,
 * which may carry tokens or personal data.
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
    });
  });
  next();
}
