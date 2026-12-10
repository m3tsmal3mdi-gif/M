import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, afterEach, before, describe, it } from "node:test";

import { AuditAction, AuditOutcome, Role } from "@prisma/client";

import { FakeGoogle } from "../support/google-fake";
import { bearer, signInNative, signInWeb } from "../support/sessions";
import { createTestDatabase, seedUser, type TestDatabase } from "../support/test-database";
import { ALLOWED_ORIGIN, type ErrorBody, startTestApp, type TestApp } from "./test-app";

/**
 * The academic structure (T02-01). Every name used here is a test placeholder: no academic data
 * is written anywhere in the code (article 33, Q-03).
 */

type Kind = "stages" | "years" | "terms" | "departments" | "subjects" | "offerings" | "books";

interface Level {
  readonly kind: Kind;
  /** Body field naming the parent, and the parent's level. */
  readonly parent: { readonly field: string; readonly kind: Kind } | null;
  readonly named: boolean;
  readonly entityType: string;
}

const LEVELS: readonly Level[] = [
  { kind: "stages", parent: null, named: true, entityType: "academic_stage" },
  {
    kind: "years",
    parent: { field: "stageId", kind: "stages" },
    named: true,
    entityType: "academic_year",
  },
  {
    kind: "terms",
    parent: { field: "yearId", kind: "years" },
    named: true,
    entityType: "academic_term",
  },
  { kind: "departments", parent: null, named: true, entityType: "department" },
  {
    kind: "subjects",
    parent: { field: "departmentId", kind: "departments" },
    named: true,
    entityType: "subject",
  },
  {
    kind: "offerings",
    parent: { field: "termId", kind: "terms" },
    named: false,
    entityType: "subject_offering",
  },
  {
    kind: "books",
    parent: { field: "subjectId", kind: "subjects" },
    named: true,
    entityType: "book",
  },
];

const level = (kind: Kind): Level => {
  const found = LEVELS.find((candidate) => candidate.kind === kind);
  assert.ok(found !== undefined);
  return found;
};

interface View {
  id: string;
  position: number;
  note: string | null;
  name?: string;
  [field: string]: unknown;
}

describe("academic structure: plan, add, edit, delete, reorder", () => {
  let db: TestDatabase;
  let google: FakeGoogle;
  let server: TestApp;
  let headers: Record<string, string>;
  let ownerId: string;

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

  const sessionOf = async (role: Role) => {
    const user = await seedUser(db.prisma, { roles: [role] });
    return { user, headers: bearer(await signInNative(server.baseUrl, google, user, role)) };
  };
  const asOwner = async () => {
    const session = await sessionOf(Role.owner);
    headers = session.headers;
    ownerId = session.user.id;
  };

  const call = (
    method: string,
    path: string,
    body?: unknown,
    callerHeaders: Record<string, string> = headers,
  ) =>
    fetch(`${server.baseUrl}/v1/academic/${path}`, {
      method,
      headers: {
        ...callerHeaders,
        ...(body === undefined ? {} : { "content-type": "application/json" }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });

  const plan = async (callerHeaders: Record<string, string> = headers) => {
    const response = await call("GET", "plan", undefined, callerHeaders);
    assert.equal(response.status, 200);
    return (await response.json()) as {
      stages: (View & { years: (View & { terms: (View & { offerings: View[] })[] })[] })[];
      departments: (View & { subjects: (View & { books: View[] })[] })[];
    };
  };

  /** Creates a record of the level and, first, every parent it needs. */
  const create = async (kind: Kind, extra: Record<string, unknown> = {}): Promise<View> => {
    const spec = level(kind);
    const body: Record<string, unknown> = { ...extra };
    if (spec.named && body.name === undefined) {
      body.name = `اسم تجريبي ${randomUUID().slice(0, 6)}`;
    }
    if (spec.parent !== null && body[spec.parent.field] === undefined) {
      body[spec.parent.field] = (await create(spec.parent.kind)).id;
    }
    if (kind === "offerings" && body.subjectId === undefined) {
      body.subjectId = (await create("subjects")).id;
    }
    const response = await call("POST", kind, body);
    assert.equal(response.status, 201, `${kind}: ${await response.clone().text()}`);
    return (await response.json()) as View;
  };

  const audits = (action: AuditAction) =>
    db.prisma.auditEvent.findMany({ where: { action }, orderBy: { occurredAt: "asc" } });

  // --- Reading -----------------------------------------------------------------------------------

  it("returns an empty plan when nothing was entered, to every role", async () => {
    for (const role of Object.values(Role)) {
      const session = await sessionOf(role);
      assert.deepEqual(await plan(session.headers), { stages: [], departments: [] }, role);
    }
  });

  it("refuses the plan without a session", async () => {
    const response = await fetch(`${server.baseUrl}/v1/academic/plan`);
    assert.equal(response.status, 401);
  });

  it("returns the whole plan nested and in order", async () => {
    await asOwner();
    const stage = await create("stages", { name: "م", note: "ملاحظة" });
    const yearB = await create("years", { stageId: stage.id, name: "ب" });
    const yearA = await create("years", { stageId: stage.id, name: "أ" });
    const term = await create("terms", { yearId: yearA.id, name: "ف" });
    const department = await create("departments", { name: "ق" });
    const subject = await create("subjects", { departmentId: department.id, name: "د" });
    const book = await create("books", { subjectId: subject.id, name: "ك" });
    const offering = await create("offerings", { termId: term.id, subjectId: subject.id });
    assert.equal(
      (await call("PUT", "years/order", { stageId: stage.id, ids: [yearA.id, yearB.id] })).status,
      204,
    );

    assert.deepEqual(await plan(), {
      stages: [
        {
          id: stage.id,
          name: "م",
          position: 0,
          note: "ملاحظة",
          years: [
            {
              id: yearA.id,
              stageId: stage.id,
              name: "أ",
              position: 0,
              note: null,
              terms: [
                {
                  id: term.id,
                  yearId: yearA.id,
                  name: "ف",
                  position: 0,
                  note: null,
                  offerings: [
                    {
                      id: offering.id,
                      termId: term.id,
                      subjectId: subject.id,
                      position: 0,
                      note: null,
                    },
                  ],
                },
              ],
            },
            { id: yearB.id, stageId: stage.id, name: "ب", position: 1, note: null, terms: [] },
          ],
        },
      ],
      departments: [
        {
          id: department.id,
          name: "ق",
          position: 0,
          note: null,
          subjects: [
            {
              id: subject.id,
              departmentId: department.id,
              name: "د",
              position: 0,
              note: null,
              books: [{ id: book.id, subjectId: subject.id, name: "ك", position: 0, note: null }],
            },
          ],
        },
      ],
    });
  });

  // --- Every operation on every level ------------------------------------------------------------

  for (const spec of LEVELS) {
    it(`${spec.kind}: adds at the end, edits, reorders and deletes, logging each change`, async () => {
      await asOwner();
      const first = await create(spec.kind, { note: "  أولى  " });
      assert.equal(first.position, 0);
      assert.equal(first.note, "أولى", "notes are trimmed");
      const parentBody =
        spec.parent === null ? {} : { [spec.parent.field]: first[spec.parent.field] };
      const second = await create(spec.kind, parentBody);
      assert.equal(second.position, 1);

      // Edit.
      const edit = spec.named ? { name: "  اسم جديد ", note: null } : { note: null };
      const edited = await call("PATCH", `${spec.kind}/${first.id}`, edit);
      assert.equal(edited.status, 200);
      const editedView = (await edited.json()) as View;
      assert.equal(editedView.note, null);
      if (spec.named) {
        assert.equal(editedView.name, "اسم جديد");
      }
      // The same edit again changes nothing and is not logged twice.
      assert.equal((await call("PATCH", `${spec.kind}/${first.id}`, edit)).status, 200);

      // Reorder.
      const order = await call("PUT", `${spec.kind}/order`, {
        ...parentBody,
        ids: [second.id, first.id],
      });
      assert.equal(order.status, 204);
      const positions = await db.prisma.$queryRawUnsafe<{ id: string; position: number }[]>(
        `SELECT id::text, position FROM "${tableOf(spec.kind)}" ORDER BY position`,
      );
      assert.deepEqual(
        positions.map(({ id }) => id),
        [second.id, first.id],
      );

      // Delete.
      assert.equal((await call("DELETE", `${spec.kind}/${first.id}`)).status, 204);
      assert.equal((await call("DELETE", `${spec.kind}/${first.id}`)).status, 404);
      const remaining = await db.prisma.$queryRawUnsafe<{ id: string }[]>(
        `SELECT id::text FROM "${tableOf(spec.kind)}"`,
      );
      assert.deepEqual(
        remaining.map(({ id }) => id),
        [second.id],
      );

      // The audit log names each change of this level, its record and who made it.
      const logged = await db.prisma.auditEvent.findMany({
        where: { entityType: spec.entityType, outcome: AuditOutcome.success },
        orderBy: { occurredAt: "asc" },
      });
      assert.deepEqual(
        logged.map(({ action, entityId }) => [action, entityId]),
        [
          [AuditAction.academic_created, first.id],
          [AuditAction.academic_created, second.id],
          [AuditAction.academic_updated, first.id],
          [AuditAction.academic_reordered, spec.parent === null ? null : first[spec.parent.field]],
          [AuditAction.academic_deleted, first.id],
        ],
      );
      for (const entry of logged) {
        assert.equal(entry.actorUserId, ownerId);
        assert.equal(entry.role, Role.owner);
        assert.ok(entry.requestId !== null);
      }
    });
  }

  it("lets the supervisor change the plan too (D-021), from the web as well", async () => {
    const supervisor = await seedUser(db.prisma, { roles: [Role.supervisor] });
    const cookie = await signInWeb(server.baseUrl, google, supervisor, Role.supervisor);
    headers = { cookie, origin: ALLOWED_ORIGIN };
    const stage = await create("stages");
    const [entry] = await audits(AuditAction.academic_created);
    assert.equal(entry?.actorUserId, supervisor.id);
    assert.equal(entry.role, Role.supervisor);
    assert.equal(entry.entityId, stage.id);
  });

  // --- Who may change it -------------------------------------------------------------------------

  it("refuses every change to the teacher and the student, and logs the refusal", async () => {
    await asOwner();
    const records = new Map<Kind, View>();
    for (const spec of LEVELS) {
      records.set(spec.kind, await create(spec.kind));
    }
    const before = await plan();

    for (const role of [Role.teacher, Role.student]) {
      const session = await sessionOf(role);
      for (const spec of LEVELS) {
        const record = records.get(spec.kind);
        assert.ok(record !== undefined);
        const parentBody =
          spec.parent === null ? {} : { [spec.parent.field]: record[spec.parent.field] };
        const attempts: [string, string, unknown][] = [
          ["POST", spec.kind, { ...parentBody, name: "س", subjectId: record.subjectId }],
          ["PATCH", `${spec.kind}/${record.id}`, { note: "س" }],
          ["DELETE", `${spec.kind}/${record.id}`, undefined],
          ["PUT", `${spec.kind}/order`, { ...parentBody, ids: [record.id] }],
        ];
        for (const [method, path, body] of attempts) {
          const response = await call(method, path, body, session.headers);
          assert.equal(response.status, 403, `${role} ${method} ${path}`);
        }
      }
    }
    assert.deepEqual(await plan(), before);
    const denied = await audits(AuditAction.access_denied);
    assert.equal(denied.length, 2 * LEVELS.length * 4);
  });

  it("refuses every change without a session (no role)", async () => {
    const stray = randomUUID();
    for (const spec of LEVELS) {
      for (const [method, path] of [
        ["POST", spec.kind],
        ["PATCH", `${spec.kind}/${stray}`],
        ["DELETE", `${spec.kind}/${stray}`],
        ["PUT", `${spec.kind}/order`],
      ] as const) {
        const response = await call(method, path, {}, {});
        assert.equal(response.status, 401, `${method} ${path}`);
      }
    }
  });

  it("refuses a user whose roles were all revoked, even with a session opened before", async () => {
    const { user, headers: revokedHeaders } = await sessionOf(Role.supervisor);
    await db.prisma.userRole.deleteMany({ where: { userId: user.id } });
    await db.prisma.session.deleteMany({ where: { userId: user.id } });
    const response = await call("POST", "stages", { name: "س" }, revokedHeaders);
    assert.equal(response.status, 401);
    assert.equal(await db.prisma.academicStage.count(), 0);
  });

  // --- Deleting what has dependents --------------------------------------------------------------

  it("refuses to delete a record that has dependents, with an Arabic message", async () => {
    await asOwner();
    const book = await create("books");
    const offering = await create("offerings", { subjectId: book.subjectId });
    const term = offering.termId as string;
    const year = (await db.prisma.academicTerm.findUniqueOrThrow({ where: { id: term } })).yearId;
    const stage = (await db.prisma.academicYear.findUniqueOrThrow({ where: { id: year } })).stageId;
    const subject = book.subjectId as string;
    const department = (await db.prisma.subject.findUniqueOrThrow({ where: { id: subject } }))
      .departmentId;

    const blocked: [Kind, string, string][] = [
      ["stages", stage, "لا يمكن حذف المرحلة لأن فيها سنوات. احذف سنواتها أولاً."],
      ["years", year, "لا يمكن حذف السنة لأن فيها فصولاً. احذف فصولها أولاً."],
      ["terms", term, "لا يمكن حذف الفصل لأن فيه مواد مطروحة. احذف المواد المطروحة فيه أولاً."],
      ["departments", department, "لا يمكن حذف القسم لأن فيه مواد. احذف مواده أولاً."],
      [
        "subjects",
        subject,
        "لا يمكن حذف المادة لأنها مطروحة في فصول أو لها كتب مقررة. احذف طرحها وكتبها أولاً.",
      ],
    ];
    for (const [kind, id, message] of blocked) {
      const response = await call("DELETE", `${kind}/${id}`);
      assert.equal(response.status, 409, kind);
      const body = (await response.json()) as ErrorBody;
      assert.equal(body.error.code, "HAS_DEPENDENTS");
      assert.equal(body.error.message, message);
    }
    const failures = await db.prisma.auditEvent.findMany({
      where: { action: AuditAction.academic_deleted, outcome: AuditOutcome.failure },
    });
    assert.equal(failures.length, blocked.length);
    assert.ok(failures.every(({ reason }) => reason === "HAS_DEPENDENTS"));

    // A subject still offered cannot go, even once its books are gone.
    assert.equal((await call("DELETE", `books/${book.id}`)).status, 204);
    assert.equal((await call("DELETE", `subjects/${subject}`)).status, 409);
    // Deleting from the bottom up works.
    for (const [kind, id] of [
      ["offerings", offering.id],
      ["subjects", subject],
      ["departments", department],
      ["terms", term],
      ["years", year],
      ["stages", stage],
    ] as const) {
      assert.equal((await call("DELETE", `${kind}/${id}`)).status, 204, kind);
    }
    assert.deepEqual(await plan(), { stages: [], departments: [] });
  });

  // --- Reordering --------------------------------------------------------------------------------

  it("reorders only with the complete current list of siblings", async () => {
    await asOwner();
    const a = await create("stages");
    const b = await create("stages");
    const c = await create("stages");
    const reorder = (ids: unknown) => call("PUT", "stages/order", { ids });

    assert.equal((await reorder([c.id, a.id, b.id])).status, 204);
    assert.deepEqual(
      (await plan()).stages.map(({ id, position }) => [id, position]),
      [
        [c.id, 0],
        [a.id, 1],
        [b.id, 2],
      ],
    );

    // Missing, unknown or stale ids: refused and nothing moves.
    for (const ids of [
      [c.id, a.id],
      [c.id, a.id, b.id, randomUUID()],
      [c.id, a.id, randomUUID()],
    ]) {
      const response = await reorder(ids);
      assert.equal(response.status, 409);
      assert.equal(((await response.json()) as ErrorBody).error.code, "CONFLICT");
    }
    // Repeated ids and malformed lists fail validation.
    assert.equal((await reorder([a.id, a.id, b.id])).status, 400);
    assert.equal((await reorder(["x"])).status, 400);
    assert.equal((await reorder("x")).status, 400);
    assert.deepEqual(
      (await plan()).stages.map(({ id }) => id),
      [c.id, a.id, b.id],
    );

    // The same order again writes nothing: one reordering logged in all.
    assert.equal((await reorder([c.id, a.id, b.id])).status, 204);
    const reordered = await db.prisma.auditEvent.findMany({
      where: { action: AuditAction.academic_reordered, outcome: AuditOutcome.success },
    });
    assert.equal(reordered.length, 1);
  });

  it("reorders the children of one parent only", async () => {
    await asOwner();
    const stage = await create("stages");
    const other = await create("stages");
    const y1 = await create("years", { stageId: stage.id });
    const y2 = await create("years", { stageId: stage.id });
    const foreign = await create("years", { stageId: other.id });

    const mixed = await call("PUT", "years/order", { stageId: stage.id, ids: [y2.id, foreign.id] });
    assert.equal(mixed.status, 409);
    const missingParent = await call("PUT", "years/order", { stageId: randomUUID(), ids: [] });
    assert.equal(missingParent.status, 404);
    assert.equal(
      ((await missingParent.json()) as ErrorBody).error.message,
      "المرحلة المطلوبة غير موجودة.",
    );
    assert.equal(
      (await call("PUT", "years/order", { stageId: stage.id, ids: [y2.id, y1.id] })).status,
      204,
    );
    const [first, second] = (await plan()).stages;
    assert.deepEqual(
      first?.years.map(({ id }) => id),
      [y2.id, y1.id],
    );
    assert.deepEqual(
      second?.years.map(({ id }) => id),
      [foreign.id],
    );
  });

  // --- Inputs ------------------------------------------------------------------------------------

  it("validates inputs and refers to parents that exist", async () => {
    await asOwner();
    for (const body of [
      {},
      { name: "" },
      { name: "   " },
      { name: 5 },
      { name: "x".repeat(201) },
      { name: "س", note: "x".repeat(2001) },
      { name: "س", unknown: true },
      { name: "س", id: "not-a-uuid" },
      { name: "س", id: null },
    ]) {
      const response = await call("POST", "stages", body);
      assert.equal(response.status, 400, JSON.stringify(body).slice(0, 60));
      assert.equal(((await response.json()) as ErrorBody).error.code, "VALIDATION_FAILED");
    }
    // A year needs its stage; a stage takes no parent.
    assert.equal((await call("POST", "years", { name: "س" })).status, 400);
    assert.equal((await call("POST", "stages", { name: "س", stageId: randomUUID() })).status, 400);
    // An offering has no name of its own.
    const term = await create("terms");
    const subject = await create("subjects");
    assert.equal(
      (await call("POST", "offerings", { termId: term.id, subjectId: subject.id, name: "س" }))
        .status,
      400,
    );
    assert.equal((await call("PATCH", `stages/not-a-uuid`, { name: "س" })).status, 400);
    // null is not "absent": it is refused, not passed to a NOT NULL column (500).
    const stage = await create("stages");
    const nullName = await call("PATCH", `stages/${stage.id}`, { name: null });
    assert.equal(nullName.status, 400);
    assert.equal(((await nullName.json()) as ErrorBody).error.code, "VALIDATION_FAILED");

    const missing = await call("POST", "years", { stageId: randomUUID(), name: "س" });
    assert.equal(missing.status, 404);
    assert.equal(
      ((await missing.json()) as ErrorBody).error.message,
      "المرحلة المطلوبة غير موجودة.",
    );
    const noSubject = await call("POST", "offerings", { termId: term.id, subjectId: randomUUID() });
    assert.equal(noSubject.status, 404);
    assert.equal(
      ((await noSubject.json()) as ErrorBody).error.message,
      "المادة المطلوبة غير موجودة.",
    );
    assert.equal((await call("PATCH", `books/${randomUUID()}`, { name: "س" })).status, 404);
    assert.equal(await db.prisma.academicYear.count(), 1);
  });

  it("offers a subject at most once in a term", async () => {
    await asOwner();
    const offering = await create("offerings");
    const again = await call("POST", "offerings", {
      termId: offering.termId,
      subjectId: offering.subjectId,
    });
    assert.equal(again.status, 409);
    assert.equal(
      ((await again.json()) as ErrorBody).error.message,
      "هذه المادة مطروحة في هذا الفصل من قبل.",
    );
    assert.equal(await db.prisma.subjectOffering.count(), 1);
  });

  it("creates once when the request is repeated with the same client id", async () => {
    await asOwner();
    const id = randomUUID();
    const first = await call("POST", "stages", { id, name: "س" });
    assert.equal(first.status, 201);
    const repeated = await call("POST", "stages", { id, name: "س" });
    assert.equal(repeated.status, 200);
    assert.deepEqual(await repeated.json(), await first.json());
    assert.equal(await db.prisma.academicStage.count(), 1);
    assert.equal((await audits(AuditAction.academic_created)).length, 1);
  });

  it("keeps notes optional and clears them with null or an empty text", async () => {
    await asOwner();
    const stage = await create("stages", { note: "ن" });
    const cleared = await call("PATCH", `stages/${stage.id}`, { note: "  " });
    assert.equal(((await cleared.json()) as View).note, null);
    const named = await call("PATCH", `stages/${stage.id}`, { name: "جديد" });
    const view = (await named.json()) as View;
    assert.equal(view.name, "جديد");
    assert.equal(view.note, null);
  });
});

function tableOf(kind: Kind): string {
  const tables: Record<Kind, string> = {
    stages: "academic_stages",
    years: "academic_years",
    terms: "academic_terms",
    departments: "departments",
    subjects: "subjects",
    offerings: "subject_offerings",
    books: "books",
  };
  return tables[kind];
}
