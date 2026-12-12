import assert from "node:assert/strict";
import { before, describe, it } from "node:test";

import { createLocalJWKSet, decodeProtectedHeader, errors, type JWTVerifyGetKey } from "jose";

import type { AppConfig } from "../../src/config/app-config";
import {
  createGoogleSigningKeys,
  GoogleIdTokenVerifier,
  GoogleKeysUnavailableError,
  InvalidGoogleTokenError,
} from "../../src/identity/google-id-token.verifier";
import {
  KEY_SERVER_FAILURES,
  startFakeKeyServer,
  UNREACHABLE_KEYS_URL,
} from "../support/fake-key-server";
import { FakeGoogle, OTHER_CLIENT_ID, TEST_CLIENT_ID } from "../support/google-fake";

const config: AppConfig = {
  nodeEnv: "test",
  port: 3000,
  databaseUrl: "postgresql://user:pass@localhost:5432/db",
  corsOrigins: ["http://localhost:8081"],
  logLevel: "error",
  googleClientIds: [TEST_CLIENT_ID],
  trustProxyHops: 0,
  initialOwnerEmail: null,
  webDistDir: null,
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
      name: null,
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

  describe("when Google's keys cannot be obtained (an outage, not a bad token)", () => {
    /** The real remote key set, as in production, with a short timeout for the tests. */
    const remoteVerifier = (url: string) =>
      new GoogleIdTokenVerifier(config, createGoogleSigningKeys(url, 300));

    for (const [name, handler] of KEY_SERVER_FAILURES) {
      it(`reports an outage when the key address ${name}`, async () => {
        const server = await startFakeKeyServer(handler);
        try {
          await assert.rejects(
            remoteVerifier(server.url).verify(await google.sign()),
            GoogleKeysUnavailableError,
          );
        } finally {
          await server.close();
        }
      });
    }

    it("reports an outage when the key address is unreachable", async () => {
      await assert.rejects(
        remoteVerifier(UNREACHABLE_KEYS_URL).verify(await google.sign()),
        GoogleKeysUnavailableError,
      );
    });

    it("reports an outage for any failure of the key lookup itself", async () => {
      for (const failure of [
        new TypeError("fetch failed"),
        new errors.JWKSTimeout(),
        new errors.JWKSInvalid(),
        new errors.JOSEError("Expected 200 OK from the JSON Web Key Set HTTP response"),
      ]) {
        const failing: JWTVerifyGetKey = () => Promise.reject(failure);
        await assert.rejects(
          new GoogleIdTokenVerifier(config, failing).verify(await google.sign()),
          GoogleKeysUnavailableError,
          failure.name,
        );
      }
    });

    it("still rejects a forged token as invalid when the keys are served", async () => {
      const server = await startFakeKeyServer((_request, response) => {
        response.writeHead(200, { "content-type": "application/json" });
        response.end(JSON.stringify(google.jwks));
      });
      try {
        const verifier = remoteVerifier(server.url);
        await assert.rejects(verifier.verify(await google.forge()), InvalidGoogleTokenError);
        const identity = await verifier.verify(await google.sign({ sub: "42" }));
        assert.equal(identity.subject, "42");
      } finally {
        await server.close();
      }
    });
  });
});
