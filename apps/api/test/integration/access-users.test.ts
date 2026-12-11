import assert from "node:assert/strict";
import { after, afterEach, before, describe, it } from "node:test";

import { AuditAction, AuditOutcome, Role } from "@prisma/client";

import { FakeGoogle } from "../support/google-fake";
import { bearer, signInNative, signInWeb } from "../support/sessions";
import { createTestDatabase, seedUser, type TestDatabase } from "../support/test-database";
import { ALLOWED_ORIGIN, type ErrorBody, startTestApp, type TestApp } from "./test-app";

interface UserPage {
  items: {
    userId: string;
    email: string;
    name: string | null;
    roles: string[];
    lastSignInAt: string | null;
  }[];
  page: number;
  pageSize: number;
  total: number;
}

describe("access: the users list (owner only)", () => {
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

  const list = (query: string, headers: Record<string, string>) =>
    fetch(`${server.baseUrl}/v1/access/users${query}`, { headers });
  const listAs = async (token: string, query = "") => {
    const response = await list(query, bearer(token));
    assert.equal(response.status, 200);
    return (await response.json()) as UserPage;
  };
  const ownerSession = async (email = "owner@example.org") => {
    const owner = await seedUser(db.prisma, { roles: [Role.owner], email });
    return { owner, token: await signInNative(server.baseUrl, google, owner, Role.owner) };
  };

  it("lists users by email with their roles and last sign-in", async () => {
    const { owner, token } = await ownerSession();
    const teacher = await seedUser(db.prisma, {
      roles: [Role.student, Role.teacher],
      email: "b.teacher@example.org",
    });
    const pending = await seedUser(db.prisma, {
      roles: [Role.student],
      email: "a.pending@example.org",
      linked: false,
    });
    await signInNative(server.baseUrl, google, teacher, Role.student);
    await signInNative(server.baseUrl, google, teacher, Role.teacher);
    // A refused sign-in is not a sign-in.
    await db.prisma.auditEvent.create({
      data: {
        action: AuditAction.sign_in,
        outcome: AuditOutcome.failure,
        actorUserId: pending.id,
        occurredAt: new Date(),
      },
    });

    const body = await listAs(token);
    assert.equal(body.total, 3);
    assert.equal(body.page, 1);
    assert.equal(body.pageSize, 20);
    assert.deepEqual(
      body.items.map(({ userId, email, roles }) => ({ userId, email, roles })),
      [
        { userId: pending.id, email: "a.pending@example.org", roles: [Role.student] },
        // Roles come in the constitution's order, not in the order they were granted.
        { userId: teacher.id, email: "b.teacher@example.org", roles: [Role.teacher, Role.student] },
        { userId: owner.id, email: "owner@example.org", roles: [Role.owner] },
      ],
    );
    assert.equal(body.items[0]?.lastSignInAt, null);

    const signIns = await db.prisma.auditEvent.findMany({
      where: { actorUserId: teacher.id, action: AuditAction.sign_in },
      orderBy: { occurredAt: "desc" },
    });
    assert.equal(signIns.length, 2);
    assert.equal(body.items[1]?.lastSignInAt, signIns[0]?.occurredAt.toISOString());
    assert.ok(body.items[2]?.lastSignInAt !== null);
  });

  it("searches by part of the email, ignoring case, and counts the matches", async () => {
    const { token } = await ownerSession();
    await seedUser(db.prisma, { roles: [], email: "salem.teacher@example.org" });
    await seedUser(db.prisma, { roles: [], email: "ali@school.example" });
    await seedUser(db.prisma, { roles: [], email: "under_score@example.org" });

    const found = await listAs(token, "?q=%20TEACHER%20");
    assert.deepEqual(
      found.items.map(({ email }) => email),
      ["salem.teacher@example.org"],
    );
    assert.equal(found.total, 1);

    // Wildcards of SQL LIKE are matched literally.
    assert.deepEqual(
      (await listAs(token, "?q=_")).items.map(({ email }) => email),
      ["under_score@example.org"],
    );
    assert.equal((await listAs(token, "?q=%25")).total, 0);
    assert.equal((await listAs(token, "?q=nobody")).items.length, 0);
    assert.equal((await listAs(token, "?q=")).total, 4);
  });

  it("shows the name from Google and searches by it", async () => {
    const { token } = await ownerSession();
    const named = await seedUser(db.prisma, { roles: [Role.teacher], email: "t1@example.org" });
    await db.prisma.user.update({ where: { id: named.id }, data: { name: "سالم الأحمد" } });
    await seedUser(db.prisma, { roles: [], email: "t2@example.org" });

    const all = await listAs(token);
    assert.equal(all.items.find(({ email }) => email === "t1@example.org")?.name, "سالم الأحمد");
    assert.equal(all.items.find(({ email }) => email === "t2@example.org")?.name, null);

    const found = await listAs(token, `?q=${encodeURIComponent("الأحمد")}`);
    assert.deepEqual(
      found.items.map(({ email }) => email),
      ["t1@example.org"],
    );
    assert.equal(found.total, 1);
  });

  it("splits the list into pages", async () => {
    const { token } = await ownerSession("zz.owner@example.org");
    for (let index = 1; index <= 5; index += 1) {
      await seedUser(db.prisma, { roles: [Role.student], email: `s${String(index)}@example.org` });
    }
    const first = await listAs(token, "?pageSize=2");
    const second = await listAs(token, "?pageSize=2&page=2");
    const last = await listAs(token, "?pageSize=2&page=3");
    const beyond = await listAs(token, "?pageSize=2&page=4");
    assert.deepEqual(
      [first, second, last, beyond].map((page) => page.items.map(({ email }) => email)),
      [
        ["s1@example.org", "s2@example.org"],
        ["s3@example.org", "s4@example.org"],
        ["s5@example.org", "zz.owner@example.org"],
        [],
      ],
    );
    assert.ok([first, second, last, beyond].every((page) => page.total === 6));
    assert.equal(second.page, 2);
    assert.equal(second.pageSize, 2);
  });

  it("rejects invalid paging and search with 400", async () => {
    const { token } = await ownerSession();
    for (const query of [
      "?page=0",
      "?page=-1",
      "?page=1.5",
      "?page=abc",
      "?pageSize=0",
      "?pageSize=101",
      `?q=${"a".repeat(255)}`,
      "?role=owner",
    ]) {
      const response = await list(query, bearer(token));
      assert.equal(response.status, 400, query);
      assert.equal(((await response.json()) as ErrorBody).error.code, "VALIDATION_FAILED", query);
    }
  });

  it("is refused to every other interface, and the refusal is logged", async () => {
    for (const role of [Role.supervisor, Role.teacher, Role.student]) {
      // Holding the owner role is not enough: the session was opened with another interface.
      const user = await seedUser(db.prisma, { roles: [role, Role.owner] });
      const token = await signInNative(server.baseUrl, google, user, role);
      const response = await list("", bearer(token));
      assert.equal(response.status, 403, role);
      assert.equal(((await response.json()) as ErrorBody).error.code, "FORBIDDEN");
    }
    const denied = await db.prisma.auditEvent.findMany({
      where: { action: AuditAction.access_denied },
    });
    assert.equal(denied.length, 3);
    assert.ok(denied.every((entry) => entry.route === "GET /v1/access/users"));
  });

  it("requires a session", async () => {
    await seedUser(db.prisma, { roles: [Role.owner] });
    assert.equal((await list("", {})).status, 401);
    assert.equal((await list("", bearer("unknown"))).status, 401);
  });

  it("serves the owner's web session by cookie", async () => {
    const owner = await seedUser(db.prisma, { roles: [Role.owner] });
    const cookie = await signInWeb(server.baseUrl, google, owner, Role.owner);
    const response = await list("", { cookie, origin: ALLOWED_ORIGIN });
    assert.equal(response.status, 200);
    assert.equal(((await response.json()) as UserPage).total, 1);
  });
});
