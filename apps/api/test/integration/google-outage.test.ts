import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";

import { Role } from "@prisma/client";

import { createGoogleSigningKeys } from "../../src/identity/google-id-token.verifier";
import {
  type FakeKeyServer,
  KEY_SERVER_FAILURES,
  startFakeKeyServer,
  UNREACHABLE_KEYS_URL,
} from "../support/fake-key-server";
import { FakeGoogle } from "../support/google-fake";
import { postSignIn } from "../support/sessions";
import { createTestDatabase, seedUser, type TestDatabase } from "../support/test-database";
import { type ErrorBody, startTestApp } from "./test-app";

/** Short, so the timeout case does not slow the suite down. */
const KEYS_TIMEOUT_MS = 300;

describe("sign-in when Google is unavailable", () => {
  let db: TestDatabase;
  let google: FakeGoogle;
  before(async () => {
    db = await createTestDatabase();
    google = await FakeGoogle.create();
  });
  after(() => db.drop());

  /** Signs a registered user in, against the real remote key set at `keysUrl`. */
  const signInAgainst = async (keysUrl: string, idToken?: string) => {
    const server = await startTestApp(
      { databaseUrl: db.url },
      createGoogleSigningKeys(keysUrl, KEYS_TIMEOUT_MS),
    );
    try {
      const user = await seedUser(db.prisma, { roles: [Role.student] });
      const response = await postSignIn(server.baseUrl, {
        idToken: idToken ?? (await google.sign({ sub: user.subject ?? "" })),
        role: Role.student,
        platform: "web",
      });
      return { status: response.status, error: ((await response.json()) as ErrorBody).error };
    } finally {
      await server.close();
    }
  };

  const assertUnavailable = (result: { status: number; error: ErrorBody["error"] }) => {
    assert.equal(result.status, 503);
    assert.equal(result.error.code, "SERVICE_UNAVAILABLE");
    assert.equal(result.error.message, "تعذر التحقق من حساب Google الآن. حاول مرة أخرى بعد قليل.");
  };

  for (const [name, handler] of KEY_SERVER_FAILURES) {
    it(`answers 503, not 401, when Google's key address ${name}`, async () => {
      const keys: FakeKeyServer = await startFakeKeyServer(handler);
      try {
        assertUnavailable(await signInAgainst(keys.url));
      } finally {
        await keys.close();
      }
    });
  }

  it("answers 503 when Google's key address is unreachable", async () => {
    assertUnavailable(await signInAgainst(UNREACHABLE_KEYS_URL));
  });

  it("still answers 401 to a forged token while Google's keys are served", async () => {
    const keys = await startFakeKeyServer((_request, response) => {
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify(google.jwks));
    });
    try {
      const forged = await signInAgainst(keys.url, await google.forge());
      assert.equal(forged.status, 401);
      assert.equal(forged.error.code, "UNAUTHENTICATED");
      // The same server accepts a genuine token, so the 401 is about the forgery only.
      const genuine = await signInAgainst(keys.url);
      assert.equal(genuine.status, 200);
    } finally {
      await keys.close();
    }
  });
});
