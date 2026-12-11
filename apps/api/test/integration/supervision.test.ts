import assert from "node:assert/strict";
import { after, afterEach, before, describe, it } from "node:test";

import { AuditAction, AuditOutcome, Role } from "@prisma/client";

import { FakeGoogle } from "../support/google-fake";
import { bearer, signInNative } from "../support/sessions";
import { createTestDatabase, seedUser, type TestDatabase } from "../support/test-database";
import { type ErrorBody, startTestApp, type TestApp } from "./test-app";

interface Scope {
  id: string;
  supervisorId: string;
  kind: string;
  targetId: string;
}

describe("supervision scopes (D-031)", () => {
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

  const call = (method: string, path: string, token: string, body?: unknown) =>
    fetch(`${server.baseUrl}/v1${path}`, {
      method,
      headers: { "content-type": "application/json", ...bearer(token) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });

  async function tokenOf(role: Role) {
    const user = await seedUser(db.prisma, { roles: [role] });
    return { user, token: await signInNative(server.baseUrl, google, user, role) };
  }

  /** Two stages of one year each, with one term; fiqh offered in the first, tafsir in the second. */
  async function seedPlan() {
    const p = db.prisma;
    const [stage1, stage2] = await Promise.all(
      ["المرحلة الأولى", "المرحلة الثانية"].map((name, position) =>
        p.academicStage.create({ data: { name, position } }),
      ),
    );
    assert.ok(stage1 && stage2);
    const year1 = await p.academicYear.create({
      data: { name: "س1", position: 0, stageId: stage1.id },
    });
    const year2 = await p.academicYear.create({
      data: { name: "س2", position: 0, stageId: stage2.id },
    });
    const term1 = await p.academicTerm.create({
      data: { name: "ف1", position: 0, yearId: year1.id },
    });
    const term2 = await p.academicTerm.create({
      data: { name: "ف2", position: 0, yearId: year2.id },
    });
    const sharia = await p.department.create({ data: { name: "الشريعة", position: 0 } });
    const quran = await p.department.create({ data: { name: "القرآن", position: 1 } });
    const fiqh = await p.subject.create({
      data: { name: "الفقه", position: 0, departmentId: sharia.id },
    });
    const tafsir = await p.subject.create({
      data: { name: "التفسير", position: 0, departmentId: quran.id },
    });
    const inStage1 = await p.subjectOffering.create({
      data: { termId: term1.id, subjectId: fiqh.id, position: 0 },
    });
    const inStage2 = await p.subjectOffering.create({
      data: { termId: term2.id, subjectId: tafsir.id, position: 0 },
    });
    return { stage1, year1, year2, sharia, quran, inStage1, inStage2 };
  }

  it("lets the owner add and remove a supervisor's scope, idempotently and audited", async () => {
    const plan = await seedPlan();
    const supervisor = await seedUser(db.prisma, {
      roles: [Role.supervisor],
      email: "s@example.org",
    });
    const { token } = await tokenOf(Role.owner);
    const body = { supervisorId: supervisor.id, kind: "year", targetId: plan.year1.id };

    const added = await call("PUT", "/supervision/scopes", token, body);
    assert.equal(added.status, 200);
    const scope = (await added.json()) as Scope;
    assert.deepEqual({ ...scope, id: undefined }, { ...body, id: undefined });
    const again = (await (await call("PUT", "/supervision/scopes", token, body)).json()) as Scope;
    assert.equal(again.id, scope.id);

    const overview = (await (await call("GET", "/supervision/scopes", token)).json()) as {
      scopes: Scope[];
      supervisors: { email: string }[];
    };
    assert.equal(overview.scopes.length, 1);
    assert.deepEqual(
      overview.supervisors.map(({ email }) => email),
      ["s@example.org"],
    );

    assert.equal((await call("DELETE", `/supervision/scopes/${scope.id}`, token)).status, 204);
    assert.equal((await call("DELETE", `/supervision/scopes/${scope.id}`, token)).status, 204);
    const actions = await db.prisma.auditEvent.findMany({
      where: {
        action: {
          in: [AuditAction.supervision_scope_added, AuditAction.supervision_scope_removed],
        },
      },
      orderBy: { occurredAt: "asc" },
      select: { action: true, entityId: true, targetUserId: true },
    });
    assert.deepEqual(actions, [
      {
        action: AuditAction.supervision_scope_added,
        entityId: plan.year1.id,
        targetUserId: supervisor.id,
      },
      {
        action: AuditAction.supervision_scope_removed,
        entityId: plan.year1.id,
        targetUserId: supervisor.id,
      },
    ]);
  });

  it("refuses a non-supervisor and a target that does not exist", async () => {
    const plan = await seedPlan();
    const teacher = await seedUser(db.prisma, { roles: [Role.teacher] });
    const supervisor = await seedUser(db.prisma, { roles: [Role.supervisor] });
    const { token } = await tokenOf(Role.owner);
    const notSupervisor = await call("PUT", "/supervision/scopes", token, {
      supervisorId: teacher.id,
      kind: "stage",
      targetId: plan.stage1.id,
    });
    assert.equal(notSupervisor.status, 409);
    assert.match(((await notSupervisor.json()) as ErrorBody).error.message, /دور المشرف/);
    const wrongKind = await call("PUT", "/supervision/scopes", token, {
      supervisorId: supervisor.id,
      kind: "department",
      targetId: plan.stage1.id,
    });
    assert.equal(wrongKind.status, 404);
    assert.equal(await db.prisma.supervisionScope.count(), 0);
    const failures = await db.prisma.auditEvent.count({
      where: { action: AuditAction.supervision_scope_added, outcome: AuditOutcome.failure },
    });
    assert.equal(failures, 2);
  });

  it("keeps scopes for the owner to set and each supervisor to read", async () => {
    const plan = await seedPlan();
    const { user: supervisor, token } = await tokenOf(Role.supervisor);
    await db.prisma.supervisionScope.create({
      data: { supervisorId: supervisor.id, kind: "department", departmentId: plan.sharia.id },
    });
    assert.equal((await call("GET", "/supervision/scopes", token)).status, 403);
    const put = await call("PUT", "/supervision/scopes", token, {
      supervisorId: supervisor.id,
      kind: "stage",
      targetId: plan.stage1.id,
    });
    assert.equal(put.status, 403);
    const mine = (await (await call("GET", "/supervision/mine", token)).json()) as Scope[];
    assert.deepEqual(
      mine.map(({ kind, targetId }) => ({ kind, targetId })),
      [{ kind: "department", targetId: plan.sharia.id }],
    );
    for (const role of [Role.teacher, Role.student]) {
      const other = await tokenOf(role);
      assert.equal((await call("GET", "/supervision/mine", other.token)).status, 403);
    }
  });

  it("limits a supervisor's assignments to the offerings of their scope", async () => {
    const plan = await seedPlan();
    const teacher = await seedUser(db.prisma, { roles: [Role.teacher] });
    const { user: supervisor, token } = await tokenOf(Role.supervisor);
    const assign = (offeringId: string) =>
      call("PUT", "/teaching/assignments", token, { offeringId, teacherId: teacher.id });

    // No scope: nothing to see or assign.
    let overview = (await (await call("GET", "/teaching/assignments", token)).json()) as {
      offeringIds: string[] | null;
    };
    assert.deepEqual(overview.offeringIds, []);
    const refused = await assign(plan.inStage1.id);
    assert.equal(refused.status, 403);
    assert.match(((await refused.json()) as ErrorBody).error.message, /خارج نطاق إشرافك/);

    // Stage 1 only.
    await db.prisma.supervisionScope.create({
      data: { supervisorId: supervisor.id, kind: "stage", stageId: plan.stage1.id },
    });
    assert.equal((await assign(plan.inStage1.id)).status, 204);
    assert.equal((await assign(plan.inStage2.id)).status, 403);
    overview = (await (await call("GET", "/teaching/assignments", token)).json()) as {
      offeringIds: string[] | null;
    };
    assert.deepEqual(overview.offeringIds, [plan.inStage1.id]);

    // The Quran department brings in the offering of stage 2.
    await db.prisma.supervisionScope.create({
      data: { supervisorId: supervisor.id, kind: "department", departmentId: plan.quran.id },
    });
    assert.equal((await assign(plan.inStage2.id)).status, 204);

    // Unassigning outside the scope is refused too.
    await db.prisma.supervisionScope.deleteMany({ where: { kind: "department" } });
    const unassign = await call(
      "DELETE",
      `/teaching/assignments/${plan.inStage2.id}/${teacher.id}`,
      token,
    );
    assert.equal(unassign.status, 403);
    const outOfScope = await db.prisma.auditEvent.count({ where: { reason: "OUT_OF_SCOPE" } });
    assert.equal(outOfScope, 3);

    // The owner is not limited.
    const owner = await tokenOf(Role.owner);
    const all = (await (await call("GET", "/teaching/assignments", owner.token)).json()) as {
      offeringIds: string[] | null;
    };
    assert.equal(all.offeringIds, null);
  });

  it("removes the scope with the supervisor role, and protects scoped plan entries", async () => {
    const plan = await seedPlan();
    const supervisor = await seedUser(db.prisma, { roles: [Role.supervisor] });
    // A year with no terms, so only the scope holds it.
    const empty = await db.prisma.academicYear.create({
      data: { name: "س3", position: 1, stageId: plan.stage1.id },
    });
    await db.prisma.supervisionScope.create({
      data: { supervisorId: supervisor.id, kind: "year", yearId: empty.id },
    });
    const { token } = await tokenOf(Role.owner);
    const blocked = await call("DELETE", `/academic/years/${empty.id}`, token);
    assert.equal(blocked.status, 409);
    assert.match(((await blocked.json()) as ErrorBody).error.message, /نطاق مشرف/);

    const revoked = await call("DELETE", `/access/users/${supervisor.id}/roles/supervisor`, token);
    assert.equal(revoked.status, 200);
    assert.equal(await db.prisma.supervisionScope.count(), 0);
    const removed = await db.prisma.auditEvent.count({
      where: { action: AuditAction.supervision_scope_removed, entityId: empty.id },
    });
    assert.equal(removed, 1);
  });
});
