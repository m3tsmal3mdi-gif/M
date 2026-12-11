import assert from "node:assert/strict";
import { after, afterEach, before, describe, it } from "node:test";

import { AuditAction, AuditOutcome, Role } from "@prisma/client";

import { FakeGoogle } from "../support/google-fake";
import { bearer, signInNative } from "../support/sessions";
import { createTestDatabase, seedUser, type TestDatabase } from "../support/test-database";
import { type ErrorBody, startTestApp, type TestApp } from "./test-app";

interface Overview {
  assignments: { offeringId: string; teacherId: string }[];
  teachers: { userId: string; email: string; name: string | null }[];
}

describe("teaching assignments (D-030)", () => {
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
    fetch(`${server.baseUrl}/v1/teaching${path}`, {
      method,
      headers: { "content-type": "application/json", ...bearer(token) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });

  /** A stage, a year, a term and two offerings in it. */
  async function seedPlan() {
    const stage = await db.prisma.academicStage.create({
      data: { name: "المرحلة الأولى", position: 0 },
    });
    const year = await db.prisma.academicYear.create({
      data: { name: "السنة الأولى", position: 0, stageId: stage.id },
    });
    const term = await db.prisma.academicTerm.create({
      data: { name: "الفصل الأول", position: 0, yearId: year.id },
    });
    const department = await db.prisma.department.create({
      data: { name: "الشريعة", position: 0 },
    });
    const [fiqh, tafsir] = await Promise.all(
      ["الفقه", "التفسير"].map((name, position) =>
        db.prisma.subject.create({ data: { name, position, departmentId: department.id } }),
      ),
    );
    assert.ok(fiqh && tafsir);
    const second = await db.prisma.subjectOffering.create({
      data: { termId: term.id, subjectId: tafsir.id, position: 1 },
    });
    const first = await db.prisma.subjectOffering.create({
      data: { termId: term.id, subjectId: fiqh.id, position: 0 },
    });
    return { first, second };
  }

  async function tokenOf(role: Role) {
    const user = await seedUser(db.prisma, { roles: [role] });
    return { user, token: await signInNative(server.baseUrl, google, user, role) };
  }

  it("lets the owner and the supervisor assign and unassign, idempotently and audited", async () => {
    const { first } = await seedPlan();
    const teacher = await seedUser(db.prisma, { roles: [Role.teacher], email: "t@example.org" });
    for (const role of [Role.owner, Role.supervisor]) {
      const { user, token } = await tokenOf(role);
      if (role === Role.supervisor) {
        // A supervisor works within their scope (D-031): here, the offering's term's year.
        const term = await db.prisma.academicTerm.findFirstOrThrow();
        await db.prisma.supervisionScope.create({
          data: { supervisorId: user.id, kind: "year", yearId: term.yearId },
        });
      }
      const body = { offeringId: first.id, teacherId: teacher.id };
      assert.equal((await call("PUT", "/assignments", token, body)).status, 204);
      assert.equal((await call("PUT", "/assignments", token, body)).status, 204);

      const overview = (await (await call("GET", "/assignments", token)).json()) as Overview;
      assert.deepEqual(overview.assignments, [body]);
      assert.deepEqual(
        overview.teachers.map(({ email }) => email),
        ["t@example.org"],
      );
      const stored = await db.prisma.teachingAssignment.findFirstOrThrow();
      assert.equal(stored.assignedById, user.id);

      const path = `/assignments/${first.id}/${teacher.id}`;
      assert.equal((await call("DELETE", path, token)).status, 204);
      assert.equal((await call("DELETE", path, token)).status, 204);
      assert.equal(await db.prisma.teachingAssignment.count(), 0);

      const logged = await db.prisma.auditEvent.findMany({
        where: {
          actorUserId: user.id,
          action: { in: [AuditAction.teaching_assigned, AuditAction.teaching_unassigned] },
        },
        orderBy: { occurredAt: "asc" },
      });
      assert.deepEqual(
        logged.map(({ action, entityId, targetUserId }) => ({ action, entityId, targetUserId })),
        [
          { action: AuditAction.teaching_assigned, entityId: first.id, targetUserId: teacher.id },
          { action: AuditAction.teaching_unassigned, entityId: first.id, targetUserId: teacher.id },
        ],
      );
    }
  });

  it("refuses someone who is not a teacher, and an offering that does not exist", async () => {
    const { first } = await seedPlan();
    const student = await seedUser(db.prisma, { roles: [Role.student] });
    const teacher = await seedUser(db.prisma, { roles: [Role.teacher] });
    const { token } = await tokenOf(Role.owner);

    const notTeacher = await call("PUT", "/assignments", token, {
      offeringId: first.id,
      teacherId: student.id,
    });
    assert.equal(notTeacher.status, 409);
    assert.match(((await notTeacher.json()) as ErrorBody).error.message, /دور المعلم/);

    const missing = await call("PUT", "/assignments", token, {
      offeringId: "00000000-0000-4000-8000-000000000000",
      teacherId: teacher.id,
    });
    assert.equal(missing.status, 404);
    const failures = await db.prisma.auditEvent.count({
      where: { action: AuditAction.teaching_assigned, outcome: AuditOutcome.failure },
    });
    assert.equal(failures, 2);
    assert.equal(await db.prisma.teachingAssignment.count(), 0);
  });

  it("shows a teacher only their own subjects, in the plan's order", async () => {
    const { first, second } = await seedPlan();
    const { user: teacher, token } = await tokenOf(Role.teacher);
    const other = await seedUser(db.prisma, { roles: [Role.teacher] });
    await db.prisma.teachingAssignment.createMany({
      data: [
        { offeringId: second.id, teacherId: teacher.id },
        { offeringId: first.id, teacherId: teacher.id },
        { offeringId: first.id, teacherId: other.id },
      ],
    });
    const response = await call("GET", "/mine", token);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), [
      {
        offeringId: first.id,
        subjectName: "الفقه",
        termName: "الفصل الأول",
        yearName: "السنة الأولى",
        stageName: "المرحلة الأولى",
      },
      {
        offeringId: second.id,
        subjectName: "التفسير",
        termName: "الفصل الأول",
        yearName: "السنة الأولى",
        stageName: "المرحلة الأولى",
      },
    ]);
  });

  it("keeps assigning to the owner and the supervisor, and their own list to teachers", async () => {
    const { first } = await seedPlan();
    const teacherUser = await seedUser(db.prisma, { roles: [Role.teacher] });
    const body = { offeringId: first.id, teacherId: teacherUser.id };
    for (const role of [Role.teacher, Role.student]) {
      const { token } = await tokenOf(role);
      assert.equal((await call("PUT", "/assignments", token, body)).status, 403);
      assert.equal((await call("GET", "/assignments", token)).status, 403);
    }
    const { token: owner } = await tokenOf(Role.owner);
    assert.equal((await call("GET", "/mine", owner)).status, 403);
    assert.equal((await fetch(`${server.baseUrl}/v1/teaching/assignments`)).status, 401);
  });

  it("removes a teacher's assignments with their teacher role, and logs each one", async () => {
    const { first, second } = await seedPlan();
    const teacher = await seedUser(db.prisma, { roles: [Role.teacher, Role.student] });
    await db.prisma.teachingAssignment.createMany({
      data: [
        { offeringId: first.id, teacherId: teacher.id },
        { offeringId: second.id, teacherId: teacher.id },
      ],
    });
    const { user: owner, token } = await tokenOf(Role.owner);
    const revoked = await fetch(`${server.baseUrl}/v1/access/users/${teacher.id}/roles/teacher`, {
      method: "DELETE",
      headers: bearer(token),
    });
    assert.equal(revoked.status, 200);
    assert.equal(await db.prisma.teachingAssignment.count(), 0);
    const logged = await db.prisma.auditEvent.findMany({
      where: { action: AuditAction.teaching_unassigned, actorUserId: owner.id },
      select: { entityId: true, targetUserId: true },
    });
    assert.deepEqual(logged.map(({ entityId }) => entityId).sort(), [first.id, second.id].sort());

    // Revoking another role keeps the assignments of a teacher.
    await db.prisma.teachingAssignment.create({
      data: { offeringId: first.id, teacherId: owner.id },
    });
    await db.prisma.userRole.create({ data: { userId: teacher.id, role: Role.teacher } });
    await db.prisma.teachingAssignment.create({
      data: { offeringId: first.id, teacherId: teacher.id },
    });
    const student = await fetch(`${server.baseUrl}/v1/access/users/${teacher.id}/roles/student`, {
      method: "DELETE",
      headers: bearer(token),
    });
    assert.equal(student.status, 200);
    assert.equal(await db.prisma.teachingAssignment.count({ where: { teacherId: teacher.id } }), 1);

    // The offering can then be deleted once nobody teaches it.
    await db.prisma.teachingAssignment.deleteMany();
    const deleted = await fetch(`${server.baseUrl}/v1/academic/offerings/${second.id}`, {
      method: "DELETE",
      headers: bearer(token),
    });
    assert.equal(deleted.status, 204);
  });

  it("refuses to delete an offering while teachers are assigned to it", async () => {
    const { first } = await seedPlan();
    const teacher = await seedUser(db.prisma, { roles: [Role.teacher] });
    await db.prisma.teachingAssignment.create({
      data: { offeringId: first.id, teacherId: teacher.id },
    });
    const { token } = await tokenOf(Role.owner);
    const response = await fetch(`${server.baseUrl}/v1/academic/offerings/${first.id}`, {
      method: "DELETE",
      headers: bearer(token),
    });
    assert.equal(response.status, 409);
    assert.match(((await response.json()) as ErrorBody).error.message, /ألغِ إسنادهم/);
  });
});
