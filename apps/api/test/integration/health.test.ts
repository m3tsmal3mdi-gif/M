import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";

import { ERROR_MESSAGES } from "../../src/common/errors/error-codes";
import { type ErrorBody, startTestApp, type TestApp, UNREACHABLE_DATABASE_URL } from "./test-app";

describe("GET /v1/health with PostgreSQL available", () => {
  let server: TestApp;
  before(async () => {
    server = await startTestApp();
  });
  after(() => server.close());

  it("reports the server and the database as up", async () => {
    const response = await fetch(`${server.baseUrl}/v1/health`);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { status: "ok", database: "up" });
  });

  it("is only served under /v1", async () => {
    const response = await fetch(`${server.baseUrl}/health`);
    assert.equal(response.status, 404);
  });
});

describe("GET /v1/health with the database unreachable", () => {
  let server: TestApp;
  before(async () => {
    server = await startTestApp({ databaseUrl: UNREACHABLE_DATABASE_URL });
  });
  after(() => server.close());

  it("still starts and returns DATABASE_UNAVAILABLE", async () => {
    const response = await fetch(`${server.baseUrl}/v1/health`);
    assert.equal(response.status, 503);
    const body = (await response.json()) as ErrorBody;
    assert.equal(body.error.code, "DATABASE_UNAVAILABLE");
    assert.equal(body.error.message, ERROR_MESSAGES.DATABASE_UNAVAILABLE);
    assert.equal(body.error.requestId, response.headers.get("x-request-id"));
    assert.ok(!JSON.stringify(body).includes("127.0.0.1"));
  });
});
