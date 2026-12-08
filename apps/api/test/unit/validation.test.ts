import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { ValidationError } from "class-validator";

import { flattenValidationErrors } from "../../src/common/errors/validation";

describe("flattenValidationErrors", () => {
  it("returns one entry per field with dotted paths for nested objects", () => {
    const errors: ValidationError[] = [
      { property: "name", constraints: { isString: "", isNotEmpty: "" }, children: [] },
      {
        property: "address",
        children: [{ property: "city", constraints: { isString: "" }, children: [] }],
      },
    ];
    assert.deepEqual(flattenValidationErrors(errors), [
      { field: "name", rules: ["isString", "isNotEmpty"] },
      { field: "address.city", rules: ["isString"] },
    ]);
  });
});
