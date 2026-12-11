import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from "@nestjs/common";
import type { Response } from "express";

import { requestIdOf } from "../http/request-id";
import type { ApiErrorResponse } from "./api-error";
import { ApiException } from "./api-error";
import { ERROR_MESSAGES, ErrorCode, errorCodeForStatus } from "./error-codes";

/**
 * Turns every thrown error into the unified error envelope. Only the code, the Arabic message,
 * the request id and validated field names reach the client: exception messages, stacks and
 * driver errors stay in the server log.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger("Errors");

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const requestId = requestIdOf(response);
    const { status, body } = this.toResponse(exception, requestId);

    if (status >= 500) {
      this.logger.error({
        message: "Request failed",
        requestId,
        code: body.error.code,
        error: describe(exception),
      });
    }

    if (response.headersSent) {
      return;
    }
    response.status(status).json(body);
  }

  private toResponse(
    exception: unknown,
    requestId: string,
  ): { status: number; body: ApiErrorResponse } {
    if (exception instanceof ApiException) {
      return {
        status: exception.getStatus(),
        body: {
          error: {
            code: exception.code,
            message: exception.userMessage,
            requestId,
            ...(exception.details === undefined ? {} : { details: [...exception.details] }),
          },
        },
      };
    }

    const status = statusOf(exception);
    const code = isBodyParseError(exception) ? ErrorCode.MalformedBody : errorCodeForStatus(status);
    return { status, body: { error: { code, message: ERROR_MESSAGES[code], requestId } } };
  }
}

function statusOf(exception: unknown): number {
  if (exception instanceof HttpException) {
    return exception.getStatus();
  }
  // Errors raised by Express middleware (body-parser) carry an HTTP status of their own.
  const status = (exception as { status?: unknown } | null)?.status;
  if (typeof status === "number" && status >= 400 && status < 600) {
    return status;
  }
  return HttpStatus.INTERNAL_SERVER_ERROR;
}

/** body-parser marks unreadable bodies with this type; Nest wraps them in BadRequestException. */
function isBodyParseError(exception: unknown): boolean {
  const isParseFailure = (value: unknown): boolean =>
    (value as { type?: unknown } | null)?.type === "entity.parse.failed";
  return (
    isParseFailure(exception) || (exception instanceof Error && isParseFailure(exception.cause))
  );
}

function describe(exception: unknown): { name: string; message: string; stack?: string } {
  if (exception instanceof Error) {
    return { name: exception.name, message: exception.message, stack: exception.stack };
  }
  return { name: typeof exception, message: "Non-error value thrown" };
}
