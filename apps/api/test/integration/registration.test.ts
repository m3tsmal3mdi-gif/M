import assert from "node:assert/strict";
import { after, afterEach, before, describe, it } from "node:test";

import { AuditAction, AuditOutcome, Role } from "@prisma/client";

import { hashPassword, verifyPassword } from "../../src/identity/password";
import { FakeGoogle } from "../support/google-fake";
import { bearer, signInNative } from "../support/sessions";
import { createTestDatabase, seedUser, type TestDatabase } from "../support/test-database";
import { ALLOWED_ORIGIN, type ErrorBody, startTestApp, type TestApp } from "./test-app";

const details = {
  fullName: "  سالم أحمد  ",
  birthDate: "2004-05-17",
  gender: "male",
  nationality: "اليمن",
  phone: "+967 77 123 4567",
};

interface RegistrationPage {
  items: {
    userId: string;
    email: string;
    method: string;
    fullName: string;
    birthDate: string;
    gender: string;
    nationality: string;
    phone: string;
    status: string;
    decidedAt: string | null;
  }[];
  total: number;
}

describe("registration: students create their own account (D-027, D-028)", () => {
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

  const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
    fetch(`${server.baseUrl}${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
    });
  const registerPassword = (overrides: Record<string, unknown> = {}) =>
    post("/v1/registration/password", {
      ...details,
      email: "New.Student@Example.org",
      password: "kalimat-sirr-1",
      ...overrides,
    });
  const passwordSignIn = (body: Record<string, unknown>) =>
    post("/v1/identity/sign-in/password", { role: "student", platform: "native", ...body });
  const ownerToken = async () => {
    const owner = await seedUser(db.prisma, { roles: [Role.owner] });
    return { owner, token: await signInNative(server.baseUrl, google, owner, Role.owner) };
  };
  const pending = async (token: string) => {
    const response = await fetch(`${server.baseUrl}/v1/registration/students`, {
      headers: bearer(token),
    });
    assert.equal(response.status, 200);
    return (await response.json()) as RegistrationPage;
  };

  it("hashes passwords with a salt and checks them", async () => {
    const first = await hashPassword("kalimat-sirr-1");
    const second = await hashPassword("kalimat-sirr-1");
    assert.notEqual(first, second);
    assert.match(first, /^scrypt\$16384\$8\$1\$/);
    assert.equal(await verifyPassword("kalimat-sirr-1", first), true);
    assert.equal(await verifyPassword("kalimat-sirr-2", first), false);
    assert.equal(await verifyPassword("kalimat-sirr-1", "not-a-hash"), false);
  });

  it("registers with email and password as pending, with no role and no session", async () => {
    const response = await registerPassword();
    assert.equal(response.status, 201);
    assert.deepEqual(await response.json(), { status: "pending" });
    assert.equal(response.headers.get("set-cookie"), null);

    const user = await db.prisma.user.findUniqueOrThrow({
      where: { email: "new.student@example.org" },
      include: { roles: true, registration: true },
    });
    assert.deepEqual(user.roles, []);
    assert.equal(user.name, "سالم أحمد");
    assert.ok(user.passwordHash?.startsWith("scrypt$"));
    assert.ok(!(user.passwordHash ?? "").includes("kalimat"));
    assert.equal(user.registration?.status, "pending");
    assert.equal(user.registration.method, "password");
    assert.equal(user.registration.phone, "+967771234567");
    assert.equal(user.registration.birthDate.toISOString().slice(0, 10), "2004-05-17");

    const audit = await db.prisma.auditEvent.findMany({ where: { actorUserId: user.id } });
    assert.deepEqual(
      audit.map(({ action, outcome }) => ({ action, outcome })),
      [{ action: AuditAction.student_registered, outcome: AuditOutcome.success }],
    );
  });

  it("refuses an email already registered, whatever its case", async () => {
    assert.equal((await registerPassword()).status, 201);
    const again = await registerPassword({ email: "new.student@example.ORG" });
    assert.equal(again.status, 409);
    const body = (await again.json()) as ErrorBody;
    assert.equal(body.error.message, "هذا الحساب مسجل في المعهد بالفعل. سجّل الدخول.");
  });

  it("validates the student's data", async () => {
    const cases: Record<string, unknown>[] = [
      { password: "short" },
      { email: "not-an-email" },
      { phone: "0501234567" },
      { phone: "+12" },
      { gender: "other" },
      { birthDate: "2004-02-30" },
      { birthDate: "1899-12-31" },
      { birthDate: "2999-01-01" },
      { birthDate: "17/05/2004" },
      { fullName: " " },
      { nationality: "" },
    ];
    for (const overrides of cases) {
      const response = await registerPassword(overrides);
      assert.equal(response.status, 400, JSON.stringify(overrides));
    }
    assert.equal(await db.prisma.user.count(), 0);
  });

  it("registers with Google: name and email from the account, no password", async () => {
    const idToken = await google.sign({
      sub: "google-sub-1",
      email: "Student@Gmail.com",
      email_verified: true,
      name: "سالم من Google",
    });
    const response = await post("/v1/registration/google", { ...details, idToken });
    assert.equal(response.status, 201);
    const user = await db.prisma.user.findUniqueOrThrow({
      where: { email: "student@gmail.com" },
      include: { googleAccount: true, registration: true, roles: true },
    });
    assert.equal(user.name, "سالم من Google");
    assert.equal(user.passwordHash, null);
    assert.equal(user.googleAccount?.subject, "google-sub-1");
    assert.equal(user.registration?.method, "google");
    assert.equal(user.registration.fullName, "سالم أحمد");
    assert.deepEqual(user.roles, []);

    const again = await post("/v1/registration/google", { ...details, idToken });
    assert.equal(again.status, 409);
  });

  it("refuses Google registration with an unverified email or a forged token", async () => {
    const unverified = await google.sign({
      sub: "google-sub-2",
      email: "x@gmail.com",
      email_verified: false,
    });
    assert.equal(
      (await post("/v1/registration/google", { ...details, idToken: unverified })).status,
      400,
    );
    const forged = await google.forge({ sub: "google-sub-3", email: "y@gmail.com" });
    assert.equal(
      (await post("/v1/registration/google", { ...details, idToken: forged })).status,
      401,
    );
    assert.equal(await db.prisma.user.count(), 0);
  });

  it("refuses Google registration for someone the institute already registered", async () => {
    const teacher = await seedUser(db.prisma, {
      roles: [Role.teacher],
      email: "teacher@example.org",
      linked: false,
    });
    const idToken = await google.sign({
      sub: "google-sub-4",
      email: teacher.email,
      email_verified: true,
    });
    assert.equal((await post("/v1/registration/google", { ...details, idToken })).status, 409);
    assert.equal(await db.prisma.studentRegistration.count(), 0);
  });

  it("tells a pending student why they cannot sign in, with Google or a password", async () => {
    assert.equal((await registerPassword()).status, 201);
    const byPassword = await passwordSignIn({
      email: "new.student@example.org",
      password: "kalimat-sirr-1",
    });
    assert.equal(byPassword.status, 403);
    assert.equal(((await byPassword.json()) as ErrorBody).error.code, "ACCOUNT_PENDING");

    const idToken = await google.sign({
      sub: "google-sub-5",
      email: "g@gmail.com",
      email_verified: true,
    });
    assert.equal((await post("/v1/registration/google", { ...details, idToken })).status, 201);
    const byGoogle = await post("/v1/identity/sign-in", {
      idToken,
      role: "student",
      platform: "native",
    });
    assert.equal(byGoogle.status, 403);
    assert.equal(((await byGoogle.json()) as ErrorBody).error.code, "ACCOUNT_PENDING");
  });

  it("lets the owner accept: the student role is granted and the password signs in", async () => {
    assert.equal((await registerPassword()).status, 201);
    const { owner, token } = await ownerToken();
    const list = await pending(token);
    assert.equal(list.total, 1);
    const [item] = list.items;
    assert.ok(item);
    assert.equal(item.email, "new.student@example.org");
    assert.equal(item.fullName, "سالم أحمد");
    assert.equal(item.birthDate, "2004-05-17");
    assert.equal(item.status, "pending");

    const accepted = await post(
      `/v1/registration/students/${item.userId}/accept`,
      {},
      bearer(token),
    );
    assert.equal(accepted.status, 204);
    const repeated = await post(
      `/v1/registration/students/${item.userId}/accept`,
      {},
      bearer(token),
    );
    assert.equal(repeated.status, 409);
    assert.equal((await pending(token)).total, 0);

    const roles = await db.prisma.userRole.findMany({ where: { userId: item.userId } });
    assert.deepEqual(
      roles.map(({ role, grantedById }) => ({ role, grantedById })),
      [{ role: Role.student, grantedById: owner.id }],
    );
    const decided = await db.prisma.auditEvent.findFirstOrThrow({
      where: { action: AuditAction.registration_accepted },
    });
    assert.equal(decided.actorUserId, owner.id);
    assert.equal(decided.targetUserId, item.userId);

    const signedIn = await passwordSignIn({
      email: "NEW.student@example.org",
      password: "kalimat-sirr-1",
    });
    assert.equal(signedIn.status, 200);
    const body = (await signedIn.json()) as { token?: string; session: { role: string } };
    assert.equal(body.session.role, "student");
    assert.ok(typeof body.token === "string");
    const session = await fetch(`${server.baseUrl}/v1/identity/session`, {
      headers: bearer(body.token),
    });
    assert.equal(session.status, 200);
  });

  it("hands an email registered with a password to its real owner when they use Google", async () => {
    // Someone registers another person's email with a password, and the owner accepts it.
    assert.equal((await registerPassword({ email: "victim@example.org" })).status, 201);
    const { token } = await ownerToken();
    const [item] = (await pending(token)).items;
    assert.ok(item);
    const accepted = await post(
      `/v1/registration/students/${item.userId}/accept`,
      {},
      bearer(token),
    );
    assert.equal(accepted.status, 204);
    const intruder = await passwordSignIn({
      email: "victim@example.org",
      password: "kalimat-sirr-1",
    });
    assert.equal(intruder.status, 200);
    const intruderToken = ((await intruder.json()) as { token: string }).token;

    // The email's real owner signs in with Google: Google proves the email is theirs.
    const idToken = await google.sign({
      sub: "victim-google-subject",
      email: "victim@example.org",
      email_verified: true,
    });
    const owner = await post("/v1/identity/sign-in", {
      idToken,
      role: "student",
      platform: "native",
    });
    assert.equal(owner.status, 200);

    // The password no longer opens the account, and the session it opened is closed.
    const user = await db.prisma.user.findUniqueOrThrow({ where: { id: item.userId } });
    assert.equal(user.passwordHash, null);
    const again = await passwordSignIn({ email: "victim@example.org", password: "kalimat-sirr-1" });
    assert.equal(again.status, 401);
    const stale = await fetch(`${server.baseUrl}/v1/identity/session`, {
      headers: bearer(intruderToken),
    });
    assert.equal(stale.status, 401);
  });

  it("gives the web a cookie on password sign-in, from the allowed origin only", async () => {
    assert.equal((await registerPassword()).status, 201);
    const { token } = await ownerToken();
    const [item] = (await pending(token)).items;
    assert.ok(item);
    await post(`/v1/registration/students/${item.userId}/accept`, {}, bearer(token));
    const credentials = { email: "new.student@example.org", password: "kalimat-sirr-1" };

    const web = await post(
      "/v1/identity/sign-in/password",
      { ...credentials, role: "student", platform: "web" },
      { origin: ALLOWED_ORIGIN },
    );
    assert.equal(web.status, 200);
    assert.match(web.headers.get("set-cookie") ?? "", /HttpOnly/i);
    assert.equal(((await web.json()) as { token?: string }).token, undefined);

    const foreign = await post(
      "/v1/identity/sign-in/password",
      { ...credentials, role: "student", platform: "web" },
      { origin: "https://evil.example" },
    );
    assert.equal(foreign.status, 403);
  });

  it("lets the owner reject: no role, and the student is told", async () => {
    assert.equal((await registerPassword()).status, 201);
    const { token } = await ownerToken();
    const [item] = (await pending(token)).items;
    assert.ok(item);
    const rejected = await post(
      `/v1/registration/students/${item.userId}/reject`,
      {},
      bearer(token),
    );
    assert.equal(rejected.status, 204);
    assert.equal(await db.prisma.userRole.count({ where: { userId: item.userId } }), 0);

    const signIn = await passwordSignIn({
      email: "new.student@example.org",
      password: "kalimat-sirr-1",
    });
    assert.equal(signIn.status, 403);
    const body = (await signIn.json()) as ErrorBody;
    assert.equal(body.error.message, "لم يُقبل طلب التسجيل. تواصل مع إدارة المعهد.");

    const list = await fetch(`${server.baseUrl}/v1/registration/students?status=rejected`, {
      headers: bearer(token),
    });
    const rejectedList = (await list.json()) as RegistrationPage;
    assert.equal(rejectedList.total, 1);
    assert.ok(rejectedList.items[0]?.decidedAt !== null);
  });

  it("answers a wrong password and an unknown email the same way", async () => {
    assert.equal((await registerPassword()).status, 201);
    const wrong = await passwordSignIn({ email: "new.student@example.org", password: "nope-nope" });
    const unknown = await passwordSignIn({ email: "nobody@example.org", password: "nope-nope" });
    assert.equal(wrong.status, 401);
    assert.equal(unknown.status, 401);
    assert.equal(
      ((await wrong.json()) as ErrorBody).error.message,
      ((await unknown.json()) as ErrorBody).error.message,
    );
  });

  it("refuses the password for any interface but the student's", async () => {
    assert.equal((await registerPassword()).status, 201);
    const response = await passwordSignIn({
      email: "new.student@example.org",
      password: "kalimat-sirr-1",
      role: "owner",
    });
    assert.equal(response.status, 403);
    assert.equal(
      ((await response.json()) as ErrorBody).error.message,
      "الدخول بالبريد وكلمة المرور متاح لواجهة الطالب وحدها.",
    );
  });

  it("keeps the registrations for the owner only", async () => {
    const supervisor = await seedUser(db.prisma, { roles: [Role.supervisor] });
    const token = await signInNative(server.baseUrl, google, supervisor, Role.supervisor);
    const list = await fetch(`${server.baseUrl}/v1/registration/students`, {
      headers: bearer(token),
    });
    assert.equal(list.status, 403);
    const accept = await post(
      "/v1/registration/students/3f1c2a9e-8d4b-4c1e-9a57-0b6f2d3e4a10/accept",
      {},
      bearer(token),
    );
    assert.equal(accept.status, 403);
  });

  it("answers 404 for a registration that does not exist", async () => {
    const { token } = await ownerToken();
    const response = await post(
      "/v1/registration/students/3f1c2a9e-8d4b-4c1e-9a57-0b6f2d3e4a10/accept",
      {},
      bearer(token),
    );
    assert.equal(response.status, 404);
  });
});
