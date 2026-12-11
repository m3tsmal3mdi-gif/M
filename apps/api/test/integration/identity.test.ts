import assert from "node:assert/strict";
import { after, afterEach, before, describe, it } from "node:test";

import { AuditAction, AuditOutcome, Role } from "@prisma/client";

import { hashSessionToken, SESSION_COOKIE } from "../../src/identity/session-token";
import { FakeGoogle, OTHER_CLIENT_ID } from "../support/google-fake";
import { bearer, postSignIn, signInNative, signInWeb } from "../support/sessions";
import { createTestDatabase, seedUser, type TestDatabase } from "../support/test-database";
import { ALLOWED_ORIGIN, type ErrorBody, startTestApp, type TestApp } from "./test-app";

const DAY_MS = 24 * 60 * 60 * 1000;

describe("identity: sign-in with Google, sessions and sign-out", () => {
  let db: TestDatabase;
  let google: FakeGoogle;
  let server: TestApp;
  before(async () => {
    db = await createTestDatabase();
    google = await FakeGoogle.create();
    server = await startTestApp({ databaseUrl: db.url }, google.keys);
  });
  afterEach(() => db.reset());
  after(async () => {
    await server.close();
    await db.drop();
  });

  const auditEntries = () => db.prisma.auditEvent.findMany({ orderBy: { occurredAt: "asc" } });
  const errorOf = async (response: Response) => ((await response.json()) as ErrorBody).error;

  describe("sign-in", () => {
    it("opens a web session in an HttpOnly cookie and never returns the token", async () => {
      const user = await seedUser(db.prisma, { roles: [Role.teacher, Role.student] });
      const response = await postSignIn(server.baseUrl, {
        idToken: await google.sign({ sub: user.subject ?? "" }),
        role: Role.teacher,
        platform: "web",
      });
      assert.equal(response.status, 200);
      const body = (await response.json()) as Record<string, unknown>;
      assert.equal(body.token, undefined);
      assert.deepEqual(body.session, {
        userId: user.id,
        role: Role.teacher,
        roles: [Role.teacher, Role.student],
        expiresAt: (body.session as { expiresAt: string }).expiresAt,
      });

      const cookie = response.headers.getSetCookie()[0] ?? "";
      assert.match(cookie, new RegExp(`^${SESSION_COOKIE}=[A-Za-z0-9_-]{43};`));
      assert.match(cookie, /HttpOnly/);
      assert.match(cookie, /SameSite=Lax/);
      assert.match(cookie, /Max-Age=2592000/);

      // Only the hash of the token is stored.
      const token = cookie.split(";")[0]?.split("=")[1] ?? "";
      const stored = await db.prisma.session.findMany();
      assert.equal(stored.length, 1);
      assert.equal(stored[0]?.tokenHash, hashSessionToken(token));
      assert.equal(stored[0].role, Role.teacher);
    });

    it("returns the token to the apps, for their secure storage", async () => {
      const user = await seedUser(db.prisma, { roles: [Role.student] });
      const token = await signInNative(server.baseUrl, google, user, Role.student);
      const session = await fetch(`${server.baseUrl}/v1/identity/session`, {
        headers: bearer(token),
      });
      assert.equal(session.status, 200);
      assert.equal(((await session.json()) as { role: string }).role, Role.student);
    });

    const badTokens: [string, (sub: string) => Promise<string>][] = [
      ["a forged signature", (sub) => google.forge({ sub })],
      ["an expired token", (sub) => google.sign({ sub, expiresIn: -60 })],
      ["a token for another client", (sub) => google.sign({ sub, aud: OTHER_CLIENT_ID })],
    ];
    for (const [name, makeToken] of badTokens) {
      it(`rejects ${name}`, async () => {
        const user = await seedUser(db.prisma, { roles: [Role.owner] });
        const idToken = await makeToken(user.subject ?? "");
        const response = await postSignIn(server.baseUrl, {
          idToken,
          role: Role.owner,
          platform: "native",
        });
        assert.equal(response.status, 401);
        assert.equal((await errorOf(response)).code, "UNAUTHENTICATED");
        assert.equal(await db.prisma.session.count(), 0);
        const [entry] = await auditEntries();
        assert.equal(entry?.action, AuditAction.sign_in);
        assert.equal(entry.outcome, AuditOutcome.failure);
        assert.equal(entry.reason, "INVALID_GOOGLE_TOKEN");
      });
    }

    it("rejects an account the institute did not register, and creates nothing", async () => {
      const response = await postSignIn(server.baseUrl, {
        idToken: await google.sign({ email: "stranger@example.org", email_verified: true }),
        role: Role.student,
        platform: "web",
      });
      assert.equal(response.status, 403);
      const error = await errorOf(response);
      assert.equal(error.code, "FORBIDDEN");
      assert.equal(error.message, "هذا الحساب غير مسجل في المعهد. تواصل مع إدارة المعهد.");
      assert.equal(await db.prisma.user.count(), 0);
      assert.equal(await db.prisma.userRole.count(), 0);
      assert.equal(await db.prisma.googleAccount.count(), 0);
      const [entry] = await auditEntries();
      assert.equal(entry?.reason, "ACCOUNT_NOT_REGISTERED");
      assert.equal(entry.actorUserId, null);
    });

    it("rejects a role the account does not hold, with a clear message", async () => {
      const user = await seedUser(db.prisma, { roles: [Role.student] });
      const response = await postSignIn(server.baseUrl, {
        idToken: await google.sign({ sub: user.subject ?? "" }),
        role: Role.owner,
        platform: "web",
      });
      assert.equal(response.status, 403);
      assert.equal(
        (await errorOf(response)).message,
        "هذا الحساب لا يملك واجهة «المالك». اختر الواجهة المخصصة لك.",
      );
      assert.equal(response.headers.getSetCookie().length, 0);
      assert.equal(await db.prisma.session.count(), 0);
      assert.deepEqual(
        (await db.prisma.userRole.findMany({ where: { userId: user.id } })).map((r) => r.role),
        [Role.student],
      );
      const [entry] = await auditEntries();
      assert.equal(entry?.reason, "ROLE_NOT_HELD");
      assert.equal(entry.actorUserId, user.id);
      assert.equal(entry.role, Role.owner);
    });

    it("rejects a registered user who holds no role", async () => {
      const user = await seedUser(db.prisma, { roles: [] });
      const response = await postSignIn(server.baseUrl, {
        idToken: await google.sign({ sub: user.subject ?? "" }),
        role: Role.student,
        platform: "native",
      });
      assert.equal(response.status, 403);
      assert.equal(await db.prisma.userRole.count(), 0);
    });

    it("links a user registered by email on first sign-in, then matches the Google subject only", async () => {
      const user = await seedUser(db.prisma, {
        roles: [Role.supervisor],
        linked: false,
        email: "registered@example.org",
      });
      const first = await postSignIn(server.baseUrl, {
        idToken: await google.sign({
          sub: "google-subject-1",
          email: "Registered@Example.org",
          email_verified: true,
        }),
        role: Role.supervisor,
        platform: "native",
      });
      assert.equal(first.status, 200);
      const link = await db.prisma.googleAccount.findUnique({ where: { userId: user.id } });
      assert.equal(link?.subject, "google-subject-1");

      // Same email, another Google account: the email alone no longer opens this user.
      const other = await postSignIn(server.baseUrl, {
        idToken: await google.sign({
          sub: "google-subject-2",
          email: "registered@example.org",
          email_verified: true,
        }),
        role: Role.supervisor,
        platform: "native",
      });
      assert.equal(other.status, 403);

      // The linked account is matched by subject even if its email changed.
      const renamed = await postSignIn(server.baseUrl, {
        idToken: await google.sign({ sub: "google-subject-1", email: "new@example.org" }),
        role: Role.supervisor,
        platform: "native",
      });
      assert.equal(renamed.status, 200);
    });

    it("does not link by an email Google did not verify", async () => {
      await seedUser(db.prisma, {
        roles: [Role.student],
        linked: false,
        email: "unverified@example.org",
      });
      const response = await postSignIn(server.baseUrl, {
        idToken: await google.sign({ email: "unverified@example.org", email_verified: false }),
        role: Role.student,
        platform: "native",
      });
      assert.equal(response.status, 403);
      assert.equal(await db.prisma.googleAccount.count(), 0);
    });

    it("refuses a web sign-in from an origin that is not allowed", async () => {
      const user = await seedUser(db.prisma, { roles: [Role.student] });
      const response = await postSignIn(
        server.baseUrl,
        {
          idToken: await google.sign({ sub: user.subject ?? "" }),
          role: Role.student,
          platform: "web",
        },
        "https://evil.example.org",
      );
      assert.equal(response.status, 403);
      assert.equal(response.headers.getSetCookie().length, 0);
      assert.equal((await auditEntries())[0]?.reason, "UNTRUSTED_ORIGIN");
    });

    it("validates its input", async () => {
      const response = await postSignIn(server.baseUrl, {
        idToken: "not-a-jwt",
        role: "principal" as Role,
        platform: "web",
      });
      assert.equal(response.status, 400);
      const fields = (await errorOf(response)).details?.map((detail) => detail.field);
      assert.deepEqual(fields?.sort(), ["idToken", "role"]);
    });

    it("answers that Google sign-in is not configured when GOOGLE_CLIENT_IDS is empty", async () => {
      const unconfigured = await startTestApp(
        { databaseUrl: db.url, googleClientIds: [] },
        google.keys,
      );
      try {
        const response = await postSignIn(unconfigured.baseUrl, {
          idToken: await google.sign(),
          role: Role.owner,
          platform: "web",
        });
        assert.equal(response.status, 503);
        assert.equal((await errorOf(response)).code, "SERVICE_UNAVAILABLE");
      } finally {
        await unconfigured.close();
      }
    });
  });

  describe("sessions", () => {
    it("reads the current session from the web cookie", async () => {
      const user = await seedUser(db.prisma, { roles: [Role.owner, Role.teacher] });
      const cookie = await signInWeb(server.baseUrl, google, user, Role.owner);
      const response = await fetch(`${server.baseUrl}/v1/identity/session`, {
        headers: { cookie },
      });
      assert.equal(response.status, 200);
      const body = (await response.json()) as { role: string; roles: string[]; userId: string };
      assert.equal(body.userId, user.id);
      assert.equal(body.role, Role.owner);
      assert.deepEqual(body.roles, [Role.owner, Role.teacher]);
    });

    it("returns the name of the Google account, kept current at each sign-in", async () => {
      const user = await seedUser(db.prisma, { roles: [Role.student] });
      const sessionName = async (token: string) =>
        (
          (await (
            await fetch(`${server.baseUrl}/v1/identity/session`, { headers: bearer(token) })
          ).json()) as { name?: string }
        ).name;

      // No name from Google: none is invented.
      const first = await signInNative(server.baseUrl, google, user, Role.student);
      assert.equal(await sessionName(first), undefined);

      const named = await postSignIn(server.baseUrl, {
        idToken: await google.sign({ sub: user.subject ?? "", name: "  اسم أول  " }),
        role: Role.student,
        platform: "native",
      });
      assert.equal(named.status, 200);
      const body = (await named.json()) as { session: { name?: string }; token: string };
      assert.equal(body.session.name, "اسم أول");
      assert.equal(await sessionName(body.token), "اسم أول");

      const renamed = await postSignIn(server.baseUrl, {
        idToken: await google.sign({ sub: user.subject ?? "", name: "اسم ثانٍ" }),
        role: Role.student,
        platform: "native",
      });
      assert.equal(
        ((await renamed.json()) as { session: { name?: string } }).session.name,
        "اسم ثانٍ",
      );
      // A later token without a name keeps the stored one.
      const again = await signInNative(server.baseUrl, google, user, Role.student);
      assert.equal(await sessionName(again), "اسم ثانٍ");
      assert.equal((await db.prisma.user.findUnique({ where: { id: user.id } }))?.name, "اسم ثانٍ");
    });

    it("rejects requests without a session, or with an unknown token", async () => {
      for (const headers of [{}, bearer("unknown-token"), { cookie: `${SESSION_COOKIE}=nope` }]) {
        const response = await fetch(`${server.baseUrl}/v1/identity/session`, { headers });
        assert.equal(response.status, 401);
        assert.equal((await errorOf(response)).code, "UNAUTHENTICATED");
      }
    });

    it("expires 30 days after its last use, and is deleted then", async () => {
      const user = await seedUser(db.prisma, { roles: [Role.student] });
      const token = await signInNative(server.baseUrl, google, user, Role.student);
      await db.prisma.session.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });

      const response = await fetch(`${server.baseUrl}/v1/identity/session`, {
        headers: bearer(token),
      });
      assert.equal(response.status, 401);
      assert.equal((await errorOf(response)).message, "انتهت الجلسة. سجّل الدخول من جديد.");
      assert.equal(await db.prisma.session.count(), 0);
    });

    it("slides forward while in use, and renews the web cookie", async () => {
      const user = await seedUser(db.prisma, { roles: [Role.student] });
      const cookie = await signInWeb(server.baseUrl, google, user, Role.student);
      const lastUse = new Date(Date.now() - 10 * DAY_MS);
      await db.prisma.session.updateMany({
        data: { lastUsedAt: lastUse, expiresAt: new Date(lastUse.getTime() + 30 * DAY_MS) },
      });

      const response = await fetch(`${server.baseUrl}/v1/identity/session`, {
        headers: { cookie },
      });
      assert.equal(response.status, 200);
      const expiresAt = new Date(((await response.json()) as { expiresAt: string }).expiresAt);
      assert.ok(expiresAt.getTime() > Date.now() + 29 * DAY_MS);
      assert.match(response.headers.getSetCookie()[0] ?? "", /Max-Age=2592000/);
    });

    it("ends when the role it was opened with is revoked", async () => {
      const user = await seedUser(db.prisma, { roles: [Role.teacher, Role.student] });
      const token = await signInNative(server.baseUrl, google, user, Role.teacher);
      await db.prisma.userRole.deleteMany({ where: { userId: user.id, role: Role.teacher } });
      const response = await fetch(`${server.baseUrl}/v1/identity/session`, {
        headers: bearer(token),
      });
      assert.equal(response.status, 401);
    });
  });

  describe("sign-out", () => {
    it("ends the session on the server, clears the cookie and is logged", async () => {
      const user = await seedUser(db.prisma, { roles: [Role.teacher] });
      const cookie = await signInWeb(server.baseUrl, google, user, Role.teacher);
      const response = await fetch(`${server.baseUrl}/v1/identity/sign-out`, {
        method: "POST",
        headers: { cookie, origin: ALLOWED_ORIGIN },
      });
      assert.equal(response.status, 204);
      assert.match(response.headers.getSetCookie()[0] ?? "", /Expires=Thu, 01 Jan 1970/);
      assert.equal(await db.prisma.session.count(), 0);

      const after = await fetch(`${server.baseUrl}/v1/identity/session`, { headers: { cookie } });
      assert.equal(after.status, 401);

      const entries = await auditEntries();
      assert.deepEqual(
        entries.map((entry) => [entry.action, entry.outcome, entry.actorUserId, entry.role]),
        [
          [AuditAction.sign_in, AuditOutcome.success, user.id, Role.teacher],
          [AuditAction.sign_out, AuditOutcome.success, user.id, Role.teacher],
        ],
      );
    });

    it("works with the bearer token of the apps", async () => {
      const user = await seedUser(db.prisma, { roles: [Role.student] });
      const token = await signInNative(server.baseUrl, google, user, Role.student);
      const response = await fetch(`${server.baseUrl}/v1/identity/sign-out`, {
        method: "POST",
        headers: bearer(token),
      });
      assert.equal(response.status, 204);
      const after = await fetch(`${server.baseUrl}/v1/identity/session`, {
        headers: bearer(token),
      });
      assert.equal(after.status, 401);
    });

    it("refuses a cookie request from another site (forged request)", async () => {
      const user = await seedUser(db.prisma, { roles: [Role.teacher] });
      const cookie = await signInWeb(server.baseUrl, google, user, Role.teacher);
      for (const headers of [{ cookie }, { cookie, origin: "https://evil.example.org" }]) {
        const response = await fetch(`${server.baseUrl}/v1/identity/sign-out`, {
          method: "POST",
          headers,
        });
        assert.equal(response.status, 403);
      }
      assert.equal(await db.prisma.session.count(), 1);
    });
  });

  it("never writes tokens or emails to the audit log", async () => {
    const user = await seedUser(db.prisma, { roles: [Role.student], email: "private@example.org" });
    const idToken = await google.sign({
      sub: user.subject ?? "",
      email: user.email,
      email_verified: true,
    });
    const signedIn = await postSignIn(server.baseUrl, {
      idToken,
      role: Role.student,
      platform: "native",
    });
    const { token } = (await signedIn.json()) as { token: string };
    await postSignIn(server.baseUrl, { idToken, role: Role.owner, platform: "native" });
    await postSignIn(server.baseUrl, {
      idToken: await google.forge(),
      role: Role.owner,
      platform: "native",
    });

    const logged = JSON.stringify(await auditEntries());
    assert.equal((await auditEntries()).length, 3);
    for (const secret of [
      token,
      idToken,
      user.email,
      user.subject ?? "",
      hashSessionToken(token),
    ]) {
      assert.ok(!logged.includes(secret), "the audit log must not contain secrets or emails");
    }
  });
});
