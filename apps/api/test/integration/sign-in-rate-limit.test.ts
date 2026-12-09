import assert from "node:assert/strict";
import { after, afterEach, before, describe, it } from "node:test";

import { AuditAction } from "@prisma/client";

import { ERROR_MESSAGES } from "../../src/common/errors/error-codes";
import { SIGN_IN_RATE_LIMIT_POLICY } from "../../src/identity/sign-in-rate-limit.guard";
import { createTestDatabase, type TestDatabase } from "../support/test-database";
import { type ErrorBody, startTestApp, type TestApp } from "./test-app";

const { limit, windowMs } = SIGN_IN_RATE_LIMIT_POLICY;

/** A JWT-shaped token no one signed: it passes validation and is refused by the verifier. */
const UNSIGNED_TOKEN = [
  Buffer.from('{"alg":"RS256","typ":"JWT"}').toString("base64url"),
  Buffer.from('{"sub":"1"}').toString("base64url"),
  "c2lnbmF0dXJl",
].join(".");

/** A sign-in with a token that is not valid: answered 401, and audited, until limited. */
function attempt(baseUrl: string, forwardedFor?: string): Promise<Response> {
  return fetch(`${baseUrl}/v1/identity/sign-in`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(forwardedFor === undefined ? {} : { "x-forwarded-for": forwardedFor }),
    },
    body: JSON.stringify({ idToken: UNSIGNED_TOKEN, role: "student", platform: "native" }),
  });
}

async function exhaust(baseUrl: string, forwardedFor?: string): Promise<void> {
  for (let i = 0; i < limit; i += 1) {
    const response = await attempt(baseUrl, forwardedFor);
    assert.equal(response.status, 401, `attempt ${String(i + 1)} should not be limited`);
  }
}

async function assertLimited(response: Response): Promise<void> {
  assert.equal(response.status, 429);
  const { error } = (await response.json()) as ErrorBody;
  assert.equal(error.code, "TOO_MANY_REQUESTS");
  assert.equal(error.message, ERROR_MESSAGES.TOO_MANY_REQUESTS);
  const retryAfter = Number(response.headers.get("retry-after"));
  assert.ok(retryAfter >= 1 && retryAfter <= windowMs / 1000, `Retry-After: ${String(retryAfter)}`);
}

describe("sign-in attempts are limited per visitor address", () => {
  let db: TestDatabase;
  let server: TestApp | undefined;
  before(async () => {
    db = await createTestDatabase();
  });
  afterEach(async () => {
    await server?.close();
    server = undefined;
    await db.reset();
  });
  after(() => db.drop());

  /** The application with the production sign-in policy. */
  const start = async (trustProxyHops: number) => {
    server = await startTestApp({ databaseUrl: db.url, trustProxyHops }, undefined, {
      signInRateLimit: SIGN_IN_RATE_LIMIT_POLICY,
    });
    return server.baseUrl;
  };

  it(`allows ${String(limit)} attempts, then answers 429 with Retry-After and the Arabic message`, async () => {
    const baseUrl = await start(0);
    await exhaust(baseUrl);
    await assertLimited(await attempt(baseUrl));
    // Limited attempts cost nothing: not even an audit entry.
    const audited = await db.prisma.auditEvent.count({ where: { action: AuditAction.sign_in } });
    assert.equal(audited, limit);
  });

  it("counts malformed attempts too", async () => {
    const baseUrl = await start(0);
    for (let i = 0; i < limit; i += 1) {
      const response = await fetch(`${baseUrl}/v1/identity/sign-in`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{}",
      });
      assert.equal(response.status, 400);
    }
    await assertLimited(await attempt(baseUrl));
  });

  it("limits sign-in only: other endpoints keep answering", async () => {
    const baseUrl = await start(0);
    await exhaust(baseUrl);
    await assertLimited(await attempt(baseUrl));
    assert.equal((await fetch(`${baseUrl}/v1/identity/session`)).status, 401);
  });

  it("ignores X-Forwarded-For when no proxy is trusted (the default)", async () => {
    const baseUrl = await start(0);
    for (let i = 0; i < limit; i += 1) {
      assert.equal((await attempt(baseUrl, `198.51.100.${String(i)}`)).status, 401);
    }
    // A new forwarded address each time did not help: the connection's address is what counts.
    await assertLimited(await attempt(baseUrl, "198.51.100.250"));
  });

  it("counts each visitor separately behind a trusted proxy", async () => {
    const baseUrl = await start(1);
    await exhaust(baseUrl, "203.0.113.5");
    await assertLimited(await attempt(baseUrl, "203.0.113.5"));
    assert.equal((await attempt(baseUrl, "203.0.113.6")).status, 401);
  });

  it("does not let a visitor pick its address by sending its own X-Forwarded-For", async () => {
    const baseUrl = await start(1);
    await exhaust(baseUrl, "203.0.113.5");
    // The visitor prepends a made-up address; the trusted proxy appended the real one last.
    await assertLimited(await attempt(baseUrl, "198.51.100.1, 203.0.113.5"));
  });
});

describe("the visitor's address behind trusted proxies", () => {
  it("takes the address that the outermost trusted proxy saw", async () => {
    for (const [hops, forwardedFor, expected] of [
      [0, "198.51.100.1, 203.0.113.5", "127.0.0.1"],
      [1, "198.51.100.1, 203.0.113.5", "203.0.113.5"],
      [2, "198.51.100.1, 203.0.113.5", "198.51.100.1"],
      // Pages Function, then two proxies at the host: the function's entry is the visitor.
      [3, "203.0.113.5, 2a06:98c0:3600::103, 10.0.0.7", "203.0.113.5"],
    ] as const) {
      const server = await startTestApp({ trustProxyHops: hops });
      try {
        const app = server.app.getHttpAdapter().getInstance() as {
          get: (name: string) => unknown;
        };
        assert.equal(app.get("trust proxy"), hops);
        const ip = await probeIp(server.baseUrl, forwardedFor);
        assert.equal(ip.replace(/^::ffff:/, ""), expected, `hops ${String(hops)}`);
      } finally {
        await server.close();
      }
    }
  });
});

/** Reads request.ip through the test-only probe route. */
async function probeIp(baseUrl: string, forwardedFor: string): Promise<string> {
  const response = await fetch(`${baseUrl}/v1/test-probe/ip`, {
    headers: { "x-forwarded-for": forwardedFor },
  });
  assert.equal(response.status, 200);
  return ((await response.json()) as { ip: string }).ip;
}
