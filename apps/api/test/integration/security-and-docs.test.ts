import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";

import { ALLOWED_ORIGIN, startTestApp, type TestApp } from "./test-app";

describe("security headers and CORS", () => {
  let server: TestApp;
  before(async () => {
    server = await startTestApp();
  });
  after(() => server.close());

  it("sends protective headers and hides the framework", async () => {
    const response = await fetch(`${server.baseUrl}/v1/health`);
    assert.equal(response.headers.get("x-content-type-options"), "nosniff");
    assert.equal(response.headers.get("x-frame-options"), "SAMEORIGIN");
    assert.ok(response.headers.get("content-security-policy"));
    assert.ok(response.headers.get("strict-transport-security"));
    assert.equal(response.headers.get("x-powered-by"), null);
  });

  it("allows origins from CORS_ORIGINS", async () => {
    const response = await fetch(`${server.baseUrl}/v1/health`, {
      headers: { origin: ALLOWED_ORIGIN },
    });
    assert.equal(response.headers.get("access-control-allow-origin"), ALLOWED_ORIGIN);
  });

  it("does not allow other origins", async () => {
    const response = await fetch(`${server.baseUrl}/v1/health`, {
      headers: { origin: "https://evil.example" },
    });
    assert.equal(response.headers.get("access-control-allow-origin"), null);
  });

  it("answers preflight requests only for allowed origins", async () => {
    const allowed = await fetch(`${server.baseUrl}/v1/health`, {
      method: "OPTIONS",
      headers: { origin: ALLOWED_ORIGIN, "access-control-request-method": "GET" },
    });
    assert.equal(allowed.headers.get("access-control-allow-origin"), ALLOWED_ORIGIN);
    const denied = await fetch(`${server.baseUrl}/v1/health`, {
      method: "OPTIONS",
      headers: { origin: "https://evil.example", "access-control-request-method": "GET" },
    });
    assert.equal(denied.headers.get("access-control-allow-origin"), null);
  });
});

describe("OpenAPI documentation", () => {
  it("is served on /v1/docs in development", async () => {
    const server = await startTestApp({ nodeEnv: "development" });
    try {
      const page = await fetch(`${server.baseUrl}/v1/docs`);
      assert.equal(page.status, 200);
      assert.match(page.headers.get("content-type") ?? "", /text\/html/);
      const spec = await fetch(`${server.baseUrl}/v1/docs-json`);
      assert.equal(spec.status, 200);
      const document = (await spec.json()) as { paths: Record<string, unknown> };
      assert.ok("/v1/health" in document.paths);
    } finally {
      await server.close();
    }
  });

  for (const nodeEnv of ["production", "test"] as const) {
    it(`is not served in ${nodeEnv}`, async () => {
      const server = await startTestApp({ nodeEnv });
      try {
        assert.equal((await fetch(`${server.baseUrl}/v1/docs`)).status, 404);
        assert.equal((await fetch(`${server.baseUrl}/v1/docs-json`)).status, 404);
      } finally {
        await server.close();
      }
    });
  }
});
