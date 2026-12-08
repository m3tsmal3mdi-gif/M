import "reflect-metadata";

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  type ArgumentsHost,
  BadRequestException,
  HttpStatus,
  Logger,
  NotFoundException,
} from "@nestjs/common";

import { AllExceptionsFilter } from "../../src/common/errors/all-exceptions.filter";
import { ApiException } from "../../src/common/errors/api-error";
import { ERROR_MESSAGES, ErrorCode } from "../../src/common/errors/error-codes";

interface Captured {
  status?: number;
  body?: unknown;
}

function run(exception: unknown): Captured {
  const captured: Captured = {};
  const response = {
    headersSent: false,
    locals: { requestId: "req-1" },
    status(code: number) {
      captured.status = code;
      return this;
    },
    json(body: unknown) {
      captured.body = body;
      return this;
    },
  };
  const host = {
    switchToHttp: () => ({ getResponse: () => response }),
  } as unknown as ArgumentsHost;
  new AllExceptionsFilter().catch(exception, host);
  return captured;
}

describe("AllExceptionsFilter", () => {
  it("hides the details of unexpected errors", (t) => {
    t.mock.method(Logger.prototype, "error", () => undefined);
    const { status, body } = run(new Error("password=hunter2 at db.internal"));
    assert.equal(status, 500);
    assert.deepEqual(body, {
      error: { code: "INTERNAL_ERROR", message: ERROR_MESSAGES.INTERNAL_ERROR, requestId: "req-1" },
    });
  });

  it("does not forward Nest exception messages", () => {
    const { status, body } = run(new NotFoundException("Cannot GET /internal/path"));
    assert.equal(status, 404);
    assert.deepEqual(body, {
      error: { code: "NOT_FOUND", message: ERROR_MESSAGES.NOT_FOUND, requestId: "req-1" },
    });
  });

  it("keeps the code, message and details of an ApiException", () => {
    const details = [{ field: "name", rules: ["isString"] }];
    const { status, body } = run(
      new ApiException(HttpStatus.BAD_REQUEST, ErrorCode.ValidationFailed, undefined, details),
    );
    assert.equal(status, 400);
    assert.deepEqual(body, {
      error: {
        code: "VALIDATION_FAILED",
        message: ERROR_MESSAGES.VALIDATION_FAILED,
        requestId: "req-1",
        details,
      },
    });
  });

  it("reports unreadable request bodies as MALFORMED_BODY", () => {
    const parseError = Object.assign(new SyntaxError("Unexpected token"), {
      type: "entity.parse.failed",
    });
    const { status, body } = run(
      new BadRequestException("Unexpected token", { cause: parseError }),
    );
    assert.equal(status, 400);
    assert.equal((body as { error: { code: string } }).error.code, "MALFORMED_BODY");
  });
});
