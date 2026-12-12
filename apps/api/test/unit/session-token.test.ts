import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { Request } from "express";

import type { AppConfig } from "../../src/config/app-config";
import {
  generateSessionToken,
  hashSessionToken,
  isTrustedCookieRequest,
  readSessionToken,
  SESSION_COOKIE,
  sessionCookieOptions,
} from "../../src/identity/session-token";

const config = (nodeEnv: AppConfig["nodeEnv"]): AppConfig => ({
  nodeEnv,
  port: 3000,
  databaseUrl: "postgresql://user:pass@localhost:5432/db",
  corsOrigins: ["https://app.example.org"],
  logLevel: "error",
  googleClientIds: [],
  trustProxyHops: 0,
  initialOwnerEmail: null,
  webDistDir: null,
});

const request = (headers: Record<string, string>, method = "GET") =>
  ({ headers, method }) as unknown as Request;

describe("session tokens", () => {
  it("are random, URL-safe and stored only as a SHA-256 hash", () => {
    const a = generateSessionToken();
    const b = generateSessionToken();
    assert.notEqual(a, b);
    assert.match(a, /^[A-Za-z0-9_-]{43}$/);
    assert.match(hashSessionToken(a), /^[0-9a-f]{64}$/);
    assert.notEqual(hashSessionToken(a), a);
  });

  it("are read from a bearer header (apps) before the cookie (web)", () => {
    assert.deepEqual(readSessionToken(request({ authorization: "Bearer abc_D-1" })), {
      token: "abc_D-1",
      source: "header",
    });
    assert.deepEqual(readSessionToken(request({ cookie: `x=1; ${SESSION_COOKIE}=tok-2; y=2` })), {
      token: "tok-2",
      source: "cookie",
    });
    assert.equal(
      readSessionToken(request({ authorization: "Bearer a", cookie: `${SESSION_COOKIE}=b` }))
        ?.source,
      "header",
    );
  });

  it("are refused when malformed", () => {
    for (const authorization of ["Basic abc", "Bearer", "Bearer a b", "Bearer a;b"]) {
      assert.equal(readSessionToken(request({ authorization })), null, authorization);
    }
    assert.equal(readSessionToken(request({ cookie: `${SESSION_COOKIE}=a%20b` })), null);
    assert.equal(readSessionToken(request({})), null);
  });
});

describe("session cookie", () => {
  it("is HttpOnly everywhere, and Secure with SameSite=None in production", () => {
    assert.deepEqual(sessionCookieOptions(config("production"), 1000), {
      httpOnly: true,
      secure: true,
      sameSite: "none",
      path: "/",
      maxAge: 1000,
    });
    assert.deepEqual(sessionCookieOptions(config("development")), {
      httpOnly: true,
      secure: false,
      sameSite: "lax",
      path: "/",
    });
  });

  it("may change data only from an allowed origin", () => {
    const production = config("production");
    assert.equal(isTrustedCookieRequest(request({}, "GET"), production), true);
    assert.equal(isTrustedCookieRequest(request({}, "POST"), production), false);
    assert.equal(
      isTrustedCookieRequest(request({ origin: "https://evil.example" }, "DELETE"), production),
      false,
    );
    assert.equal(
      isTrustedCookieRequest(request({ origin: "https://app.example.org" }, "PUT"), production),
      true,
    );
  });
});
