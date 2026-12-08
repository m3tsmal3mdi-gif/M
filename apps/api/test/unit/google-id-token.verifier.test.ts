import assert from "node:assert/strict";
import { before, describe, it } from "node:test";

import { createLocalJWKSet, decodeProtectedHeader, type JWTVerifyGetKey } from "jose";

import type { AppConfig } from "../../src/config/app-config";
import {
  GoogleIdTokenVerifier,
  InvalidGoogleTokenError,
} from "../../src/identity/google-id-token.verifier";
import { FakeGoogle, OTHER_CLIENT_ID, TEST_CLIENT_ID } from "../support/google-fake";

const config: AppConfig = {
  nodeEnv: "test",
  port: 3000,
  databaseUrl: "postgresql://user:pass@localhost:5432/db",
  corsOrigins: ["http://localhost:8081"],
  logLevel: "error",
  googleClientIds: [TEST_CLIENT_ID],
};

describe("GoogleIdTokenVerifier (simulated keys, no connection to Google)", () => {
  let google: FakeGoogle;
  let verifier: GoogleIdTokenVerifier;
  before(async () => {
    google = await FakeGoogle.create();
    verifier = new GoogleIdTokenVerifier(config, google.keys);
  });

  const rejects = async (token: Promise<string>) => {
    await assert.rejects(verifier.verify(await token), InvalidGoogleTokenError);
  };

  it("accepts a valid token and returns its subject and verified email", async () => {
    const token = await google.sign({
      sub: "1234",
      email: "Name@Example.org",
      email_verified: true,
    });
    assert.deepEqual(await verifier.verify(token), {
      subject: "1234",
      verifiedEmail: "name@example.org",
    });
  });

  it("accepts the short issuer spelling Google also uses", async () => {
    const identity = await verifier.verify(await google.sign({ iss: "accounts.google.com" }));
    assert.equal(typeof identity.subject, "string");
  });

  it("ignores an email Google did not verify", async () => {
    const token = await google.sign({ email: "a@example.org", email_verified: false });
    assert.equal((await verifier.verify(token)).verifiedEmail, null);
  });

  it("rejects a forged signature", () => rejects(google.forge()));

  it("rejects an expired token", () => rejects(google.sign({ expiresIn: -60 })));

  it("rejects a token issued for another client", () =>
    rejects(google.sign({ aud: OTHER_CLIENT_ID })));

  it("rejects a token from another issuer", () =>
    rejects(google.sign({ iss: "https://evil.example.org" })));

  it("rejects an unsigned token", async () => {
    const token = await google.sign();
    const [, payload] = token.split(".");
    const header = Buffer.from(
      JSON.stringify({ ...decodeProtectedHeader(token), alg: "none" }),
    ).toString("base64url");
    await rejects(Promise.resolve(`${header}.${payload ?? ""}.`));
  });

  it("rejects a token signed by a key that is not in Google's set", async () => {
    const empty: JWTVerifyGetKey = createLocalJWKSet({ keys: [] });
    await assert.rejects(
      new GoogleIdTokenVerifier(config, empty).verify(await google.sign()),
      InvalidGoogleTokenError,
    );
  });

  it("is not configured without client ids", () => {
    assert.equal(verifier.isConfigured, true);
    assert.equal(
      new GoogleIdTokenVerifier({ ...config, googleClientIds: [] }, google.keys).isConfigured,
      false,
    );
  });
});
