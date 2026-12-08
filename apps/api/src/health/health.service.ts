import { HttpStatus, Injectable } from "@nestjs/common";

import { ApiException } from "../common/errors/api-error";
import { ErrorCode } from "../common/errors/error-codes";
import { PrismaService } from "../database/prisma.service";

/** Upper bound for the database check, so /v1/health always answers promptly. */
const DATABASE_CHECK_TIMEOUT_MS = 3_000;

export interface HealthStatus {
  readonly status: "ok";
  readonly database: "up";
}

@Injectable()
export class HealthService {
  constructor(private readonly prisma: PrismaService) {}

  /** Resolves when the server and the database answer; throws DATABASE_UNAVAILABLE otherwise. */
  async check(): Promise<HealthStatus> {
    try {
      await withTimeout(this.prisma.$queryRaw`SELECT 1`, DATABASE_CHECK_TIMEOUT_MS);
    } catch (error) {
      throw new ApiException(
        HttpStatus.SERVICE_UNAVAILABLE,
        ErrorCode.DatabaseUnavailable,
        undefined,
        undefined,
        {
          cause: error,
        },
      );
    }
    return { status: "ok", database: "up" };
  }
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`Timed out after ${String(timeoutMs)} ms`));
    }, timeoutMs);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
