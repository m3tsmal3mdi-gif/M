import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";

import { ERROR_MESSAGES } from "../../src/common/errors/error-codes";
import { type ErrorBody, startTestApp, type TestApp } from "./test-app";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

describe("unified error format and input validation", () => {
  let server: TestApp;
  before(async () => {
    server = await startTestApp();
  });
  after(() => server.close());

  const post = (body: string) =>
    fetch(`${server.baseUrl}/v1/test-probe`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
    });

  it("returns the error envelope for unknown routes", async () => {
    const response = await fetch(`${server.baseUrl}/v1/does-not-exist`);
    assert.equal(response.status, 404);
    const body = (await response.json()) as ErrorBody;
    assert.deepEqual(Object.keys(body), ["error"]);
    assert.equal(body.error.code, "NOT_FOUND");
    assert.equal(body.error.message, ERROR_MESSAGES.NOT_FOUND);
    assert.match(body.error.requestId, UUID);
    assert.equal(body.error.requestId, response.headers.get("x-request-id"));
  });

  it("ignores request ids sent by the client", async () => {
    const response = await fetch(`${server.baseUrl}/v1/health`, {
      headers: { "x-request-id": "client-chosen" },
    });
    assert.match(response.headers.get("x-request-id") ?? "", UUID);
  });

  it("accepts valid input and converts declared types", async () => {
    const response = await post(JSON.stringify({ name: "Ali", count: 3, address: { city: "X" } }));
    assert.equal(response.status, 201);
    assert.deepEqual(await response.json(), { name: "Ali", count: 3, address: { city: "X" } });
  });

  it("rejects fields that the input does not declare", async () => {
    const response = await post(JSON.stringify({ name: "Ali", isAdmin: true }));
    assert.equal(response.status, 400);
    const body = (await response.json()) as ErrorBody;
    assert.equal(body.error.code, "VALIDATION_FAILED");
    assert.equal(body.error.message, ERROR_MESSAGES.VALIDATION_FAILED);
    assert.deepEqual(body.error.details, [{ field: "isAdmin", rules: ["whitelistValidation"] }]);
  });

  it("rejects invalid values with one detail per field", async () => {
    const marker = "rejected-value-marker";
    const response = await post(JSON.stringify({ name: 5, count: marker, address: { city: 1 } }));
    assert.equal(response.status, 400);
    const body = (await response.json()) as ErrorBody;
    assert.equal(body.error.code, "VALIDATION_FAILED");
    assert.deepEqual(
      body.error.details?.map((detail) => detail.field),
      ["name", "count", "address.city"],
    );
    assert.ok(!JSON.stringify(body).includes(marker), "rejected values are not echoed");
  });

  it("rejects a missing body", async () => {
    const response = await post("");
    assert.equal(response.status, 400);
    assert.equal(((await response.json()) as ErrorBody).error.code, "VALIDATION_FAILED");
  });

  it("rejects unknown query parameters", async () => {
    const response = await fetch(`${server.baseUrl}/v1/test-probe?q=a&role=owner`);
    assert.equal(response.status, 400);
    const body = (await response.json()) as ErrorBody;
    assert.deepEqual(body.error.details, [{ field: "role", rules: ["whitelistValidation"] }]);
  });

  it("reports malformed JSON as MALFORMED_BODY", async () => {
    const response = await post("{not json");
    assert.equal(response.status, 400);
    const body = (await response.json()) as ErrorBody;
    assert.equal(body.error.code, "MALFORMED_BODY");
    assert.ok(!JSON.stringify(body).toLowerCase().includes("unexpected"));
  });

  it("reports oversized bodies as PAYLOAD_TOO_LARGE", async () => {
    const response = await post(JSON.stringify({ name: "x".repeat(200_000) }));
    assert.equal(response.status, 413);
    assert.equal(((await response.json()) as ErrorBody).error.code, "PAYLOAD_TOO_LARGE");
  });

  it("hides internal details of unexpected errors", async () => {
    const response = await fetch(`${server.baseUrl}/v1/test-probe/crash`);
    assert.equal(response.status, 500);
    const text = await response.text();
    const body = JSON.parse(text) as ErrorBody;
    assert.equal(body.error.code, "INTERNAL_ERROR");
    assert.equal(body.error.message, ERROR_MESSAGES.INTERNAL_ERROR);
    for (const leak of ["hunter2", "db.internal", "Error", "stack"]) {
      assert.ok(!text.includes(leak), leak);
    }
  });
});
