import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { ERROR_MESSAGES, ErrorCode, errorCodeForStatus } from "../../src/common/errors/error-codes";

describe("error codes", () => {
  it("has an Arabic message for every code", () => {
    for (const code of Object.values(ErrorCode)) {
      const message = ERROR_MESSAGES[code];
      assert.match(message, /\p{Script=Arabic}/u, code);
    }
  });

  it("uses upper snake case codes", () => {
    for (const code of Object.values(ErrorCode)) {
      assert.match(code, /^[A-Z]+(?:_[A-Z]+)*$/);
    }
  });

  it("maps HTTP statuses to codes", () => {
    assert.equal(errorCodeForStatus(400), ErrorCode.BadRequest);
    assert.equal(errorCodeForStatus(401), ErrorCode.Unauthenticated);
    assert.equal(errorCodeForStatus(403), ErrorCode.Forbidden);
    assert.equal(errorCodeForStatus(404), ErrorCode.NotFound);
    assert.equal(errorCodeForStatus(413), ErrorCode.PayloadTooLarge);
    assert.equal(errorCodeForStatus(418), ErrorCode.BadRequest);
    assert.equal(errorCodeForStatus(503), ErrorCode.ServiceUnavailable);
    assert.equal(errorCodeForStatus(502), ErrorCode.InternalError);
  });
});
