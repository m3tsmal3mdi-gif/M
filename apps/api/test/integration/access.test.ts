import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, afterEach, before, describe, it } from "node:test";

import { AuditAction, AuditOutcome, Role } from "@prisma/client";

import { FakeGoogle } from "../support/google-fake";
import { bearer, signInNative, signInWeb } from "../support/sessions";
import { createTestDatabase, seedUser, type TestDatabase } from "../support/test-database";
import { ALLOWED_ORIGIN, type ErrorBody, startTestApp, type TestApp } from "./test-app";

describe("access: granting and revoking roles (owner only)", () => {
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

  const roleUrl = (userId: string, role: string) =>
    `${server.baseUrl}/v1/access/users/${userId}/roles/${role}`;
  const change = (method: "PUT" | "DELETE", userId: string, role: string, token: string) =>
    fetch(roleUrl(userId, role), { method, headers: bearer(token) });
  const rolesOf = async (userId: string) =>
    (await db.prisma.userRole.findMany({ where: { userId }, orderBy: { role: "asc" } })).map(
      ({ role }) => role,
    );
  const ownerSession = async () => {
    const owner = await seedUser(db.prisma, { roles: [Role.owner] });
    return { owner, token: await signInNative(server.baseUrl, google, owner, Role.owner) };
  };

  it("lets the owner grant a role, once, and logs it", async () => {
    const { owner, token } = await ownerSession();
    const user = await seedUser(db.prisma, { roles: [Role.student] });

    const response = await change("PUT", user.id, Role.teacher, token);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      userId: user.id,
      roles: [Role.teacher, Role.student],
    });
    const grant = await db.prisma.userRole.findUnique({
      where: { userId_role: { userId: user.id, role: Role.teacher } },
    });
    assert.equal(grant?.grantedById, owner.id);

    // Repeating the request changes nothing and is not logged twice (article 48).
    const repeated = await change("PUT", user.id, Role.teacher, token);
    assert.equal(repeated.status, 200);
    assert.deepEqual(await rolesOf(user.id), [Role.teacher, Role.student]);

    const granted = await db.prisma.auditEvent.findMany({
      where: { action: AuditAction.role_granted },
    });
    assert.equal(granted.length, 1);
    assert.equal(granted[0]?.outcome, AuditOutcome.success);
    assert.equal(granted[0].actorUserId, owner.id);
    assert.equal(granted[0].targetUserId, user.id);
    assert.equal(granted[0].role, Role.teacher);
  });

  it("lets the owner revoke a role, ending the sessions opened with it", async () => {
    const { owner, token } = await ownerSession();
    const user = await seedUser(db.prisma, { roles: [Role.teacher, Role.student] });
    const teacherToken = await signInNative(server.baseUrl, google, user, Role.teacher);
    const studentToken = await signInNative(server.baseUrl, google, user, Role.student);

    const response = await change("DELETE", user.id, Role.teacher, token);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { userId: user.id, roles: [Role.student] });

    const session = (t: string) =>
      fetch(`${server.baseUrl}/v1/identity/session`, { headers: bearer(t) });
    assert.equal((await session(teacherToken)).status, 401);
    assert.equal((await session(studentToken)).status, 200);

    // Revoking a role the user no longer holds changes nothing.
    assert.equal((await change("DELETE", user.id, Role.teacher, token)).status, 200);
    const revoked = await db.prisma.auditEvent.findMany({
      where: { action: AuditAction.role_revoked },
    });
    assert.deepEqual(
      revoked.map((entry) => [entry.outcome, entry.actorUserId, entry.targetUserId, entry.role]),
      [[AuditOutcome.success, owner.id, user.id, Role.teacher]],
    );
  });

  it("never revokes the last owner role in the system", async () => {
    const { owner, token } = await ownerSession();
    const response = await change("DELETE", owner.id, Role.owner, token);
    assert.equal(response.status, 409);
    const error = ((await response.json()) as ErrorBody).error;
    assert.equal(error.code, "CONFLICT");
    assert.equal(error.message, "لا يمكن سحب دور المالك من آخر مالك في النظام.");
    assert.deepEqual(await rolesOf(owner.id), [Role.owner]);

    const [entry] = await db.prisma.auditEvent.findMany({
      where: { action: AuditAction.role_revoked },
    });
    assert.equal(entry?.outcome, AuditOutcome.failure);
    assert.equal(entry.reason, "LAST_OWNER");
  });

  it("revokes an owner role while another owner remains", async () => {
    const { owner, token } = await ownerSession();
    const second = await seedUser(db.prisma, { roles: [Role.owner] });
    assert.equal((await change("DELETE", second.id, Role.owner, token)).status, 200);
    assert.deepEqual(await rolesOf(second.id), []);
    // Now the caller is the last owner.
    assert.equal((await change("DELETE", owner.id, Role.owner, token)).status, 409);
  });

  it("keeps one owner when two owners revoke each other at the same moment", async () => {
    const a = await seedUser(db.prisma, { roles: [Role.owner] });
    const b = await seedUser(db.prisma, { roles: [Role.owner] });
    const tokenA = await signInNative(server.baseUrl, google, a, Role.owner);
    const tokenB = await signInNative(server.baseUrl, google, b, Role.owner);
    const statuses = (
      await Promise.all([
        change("DELETE", b.id, Role.owner, tokenA),
        change("DELETE", a.id, Role.owner, tokenB),
      ])
    ).map((response) => response.status);
    assert.equal(await db.prisma.userRole.count({ where: { role: Role.owner } }), 1);
    // The second request ran either after its caller lost the role (401), or hit the rule (409).
    assert.ok(statuses.includes(200));
    assert.ok(
      statuses.some((status) => status === 401 || status === 409),
      String(statuses),
    );
  });

  it("is refused to every role but the owner, and the refusal is logged", async () => {
    const target = await seedUser(db.prisma, { roles: [Role.student] });
    for (const role of [Role.supervisor, Role.teacher, Role.student]) {
      const user = await seedUser(db.prisma, { roles: [role, Role.owner] });
      // Holding the owner role is not enough: the session was opened with another interface.
      const token = await signInNative(server.baseUrl, google, user, role);
      for (const method of ["PUT", "DELETE"] as const) {
        const response = await change(method, target.id, Role.teacher, token);
        assert.equal(response.status, 403, `${role} ${method}`);
        assert.equal(((await response.json()) as ErrorBody).error.code, "FORBIDDEN");
      }
    }
    assert.deepEqual(await rolesOf(target.id), [Role.student]);

    const denied = await db.prisma.auditEvent.findMany({
      where: { action: AuditAction.access_denied },
    });
    assert.equal(denied.length, 6);
    assert.ok(denied.every((entry) => entry.outcome === AuditOutcome.failure));
    assert.deepEqual([...new Set(denied.map((entry) => entry.route))].sort(), [
      "DELETE /v1/access/users/:userId/roles/:role",
      "PUT /v1/access/users/:userId/roles/:role",
    ]);
  });

  it("requires a session", async () => {
    const target = await seedUser(db.prisma, { roles: [] });
    const response = await fetch(roleUrl(target.id, Role.owner), { method: "PUT" });
    assert.equal(response.status, 401);
    assert.deepEqual(await rolesOf(target.id), []);
  });

  it("accepts the owner's web cookie only from an allowed origin", async () => {
    const owner = await seedUser(db.prisma, { roles: [Role.owner] });
    const cookie = await signInWeb(server.baseUrl, google, owner, Role.owner);
    const target = await seedUser(db.prisma, { roles: [] });

    const forged = await fetch(roleUrl(target.id, Role.owner), {
      method: "PUT",
      headers: { cookie, origin: "https://evil.example.org" },
    });
    assert.equal(forged.status, 403);
    assert.deepEqual(await rolesOf(target.id), []);

    const genuine = await fetch(roleUrl(target.id, Role.owner), {
      method: "PUT",
      headers: { cookie, origin: ALLOWED_ORIGIN },
    });
    assert.equal(genuine.status, 200);
  });

  it("answers 404 for an unknown user and 400 for an unknown role or malformed id", async () => {
    const { token } = await ownerSession();
    assert.equal((await change("PUT", randomUUID(), Role.teacher, token)).status, 404);
    assert.equal((await change("PUT", randomUUID(), "principal", token)).status, 400);
    assert.equal((await change("DELETE", "not-a-uuid", Role.teacher, token)).status, 400);
  });
});
