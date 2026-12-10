import assert from "node:assert/strict";
import { after, afterEach, before, describe, it } from "node:test";

import { AuditAction, AuditOutcome, Role } from "@prisma/client";

import {
  type InitialOwnerOutcome,
  InitialOwnerService,
} from "../../src/access/initial-owner.service";
import { lockRoleChanges } from "../../src/access/role-change-lock";
import { AuditReason } from "../../src/audit/audit.service";
import { FakeGoogle } from "../support/google-fake";
import { postSignIn } from "../support/sessions";
import { createTestDatabase, seedUser, type TestDatabase } from "../support/test-database";
import { startTestApp, type TestApp, UNREACHABLE_DATABASE_URL } from "./test-app";

/** Placeholder addresses only (example.org is reserved): no real email belongs in the repository. */
const OWNER_EMAIL = "office@example.org";

describe("initial owner from INITIAL_OWNER_EMAIL (D-020)", () => {
  let db: TestDatabase;
  let google: FakeGoogle;
  const servers: TestApp[] = [];
  before(async () => {
    db = await createTestDatabase();
    google = await FakeGoogle.create();
  });
  afterEach(async () => {
    await Promise.all(servers.splice(0).map((server) => server.close()));
    await db.reset();
  });
  after(() => db.drop());

  /** Starts the server, which ensures the initial owner before it listens. */
  const start = async (initialOwnerEmail: string | null): Promise<TestApp> => {
    const server = await startTestApp({ databaseUrl: db.url, initialOwnerEmail }, google.keys);
    servers.push(server);
    return server;
  };
  const owners = () =>
    db.prisma.userRole.findMany({
      where: { role: Role.owner },
      select: { userId: true, grantedById: true },
    });
  const roleGrantEntries = () =>
    db.prisma.auditEvent.findMany({ where: { action: AuditAction.role_granted } });

  it("registers the owner on an empty database, logs the grant without an actor", async () => {
    await start(OWNER_EMAIL);

    const users = await db.prisma.user.findMany({ select: { id: true, email: true } });
    assert.equal(users.length, 1);
    const user = users[0];
    assert.equal(user?.email, OWNER_EMAIL);
    assert.deepEqual(await owners(), [{ userId: user.id, grantedById: null }]);
    assert.equal(await db.prisma.userRole.count(), 1, "no role other than owner");

    const entries = await roleGrantEntries();
    assert.equal(entries.length, 1);
    assert.equal(entries[0]?.outcome, AuditOutcome.success);
    assert.equal(entries[0].actorUserId, null);
    assert.equal(entries[0].targetUserId, user.id);
    assert.equal(entries[0].role, Role.owner);
    assert.equal(entries[0].reason, AuditReason.InitialOwner);
    assert.equal(await db.prisma.auditEvent.count(), 1);
  });

  it("links the Google account on the owner's first sign-in, through the usual path", async () => {
    const server = await start(OWNER_EMAIL);
    const subject = "initial-owner-subject";

    const response = await postSignIn(
      server.baseUrl,
      {
        idToken: await google.sign({
          sub: subject,
          email: "Office@Example.org",
          email_verified: true,
        }),
        role: Role.owner,
        platform: "native",
      },
      null,
    );
    assert.equal(response.status, 200);
    const account = await db.prisma.googleAccount.findUnique({
      where: { subject },
      select: { user: { select: { email: true } } },
    });
    assert.equal(account?.user.email, OWNER_EMAIL);
  });

  it("grants the owner role to an existing user without roles, keeping their record", async () => {
    const existing = await seedUser(db.prisma, { roles: [], email: OWNER_EMAIL });
    await start(OWNER_EMAIL);

    assert.equal(await db.prisma.user.count(), 1);
    assert.deepEqual(await owners(), [{ userId: existing.id, grantedById: null }]);
    const entries = await roleGrantEntries();
    assert.equal(entries.length, 1);
    assert.equal(entries[0]?.targetUserId, existing.id);
  });

  it("changes nothing when an owner already exists, even for another email", async () => {
    const owner = await seedUser(db.prisma, { roles: [Role.owner] });
    const other = await seedUser(db.prisma, { roles: [Role.teacher], email: OWNER_EMAIL });
    await start(OWNER_EMAIL);

    assert.deepEqual(await owners(), [{ userId: owner.id, grantedById: null }]);
    const otherRoles = await db.prisma.userRole.findMany({ where: { userId: other.id } });
    assert.deepEqual(
      otherRoles.map(({ role }) => role),
      [Role.teacher],
    );
    assert.equal(await db.prisma.user.count(), 2);
    assert.equal(await db.prisma.auditEvent.count(), 0);
  });

  it("does not grant or log twice when the server starts again", async () => {
    await start(OWNER_EMAIL);
    await start(OWNER_EMAIL);

    assert.equal((await owners()).length, 1);
    assert.equal((await roleGrantEntries()).length, 1);
  });

  it("grants once when several instances start at the same moment", async () => {
    await Promise.all([start(OWNER_EMAIL), start(OWNER_EMAIL), start(OWNER_EMAIL)]);

    assert.equal(await db.prisma.user.count(), 1);
    assert.equal((await owners()).length, 1);
    assert.equal((await roleGrantEntries()).length, 1);
  });

  it("waits for the role-change lock, so it cannot race another owner grant", async () => {
    const server = await start(OWNER_EMAIL);
    await db.reset();
    const service = server.app.get(InitialOwnerService);
    const other = await seedUser(db.prisma, { roles: [] });

    // Another role change holds the lock while it grants an owner. ensure() must wait for it and
    // then see that owner; without the lock it would find none and grant a second one.
    let ensuring: Promise<InitialOwnerOutcome> | undefined;
    await db.prisma.$transaction(async (tx) => {
      await lockRoleChanges(tx);
      ensuring = service.ensure();
      await new Promise((resolve) => setTimeout(resolve, 300));
      await tx.userRole.create({ data: { userId: other.id, role: Role.owner } });
    });
    assert.equal((await ensuring)?.kind, "owner-exists");
    assert.deepEqual(await owners(), [{ userId: other.id, grantedById: null }]);
    assert.equal(await db.prisma.auditEvent.count(), 0);
  });

  it("does nothing when the variable is not set", async () => {
    await start(null);

    assert.equal(await db.prisma.user.count(), 0);
    assert.equal(await db.prisma.userRole.count(), 0);
    assert.equal(await db.prisma.auditEvent.count(), 0);
  });

  it("still starts, and answers /v1/health, when the database is down", async () => {
    const server = await startTestApp({
      databaseUrl: UNREACHABLE_DATABASE_URL,
      initialOwnerEmail: OWNER_EMAIL,
    });
    servers.push(server);
    const response = await fetch(`${server.baseUrl}/v1/health`);
    assert.equal(response.status, 503);
  });
});
