import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";

import { Controller, Get, Res } from "@nestjs/common";
import { type PrismaClient, Role } from "@prisma/client";
import type { Response } from "express";

import { PrismaService } from "../../src/database/prisma.service";
import { Public } from "../../src/identity/public.decorator";
import { SESSION_COOKIE } from "../../src/identity/session-token";
import { SessionService } from "../../src/identity/session.service";
import { createTestDatabase, seedUser, type TestDatabase } from "../support/test-database";
import { ALLOWED_ORIGIN, startTestApp, type TestApp } from "./test-app";

/**
 * The rule (README, «GET لا يغيّر بيانات»): a GET request never writes to the database and never
 * sets a cookie. Browsers send GET freely (links, prefetching, images from other sites), so a GET
 * that changes something can be triggered by a forged request.
 *
 * Every GET route registered in the application is requested without a session and with a fresh
 * session of each role, by bearer token and by cookie. The only writes allowed are those of the
 * cross-cutting checks that run before any handler: the audit entry of a refused role
 * (article 54). Session renewal (D-018) happens at most once an hour and never on a fresh session.
 */

/** Value used for every route parameter (`:id`): a valid UUID, so routes reach their handler. */
const PARAM_VALUE = "3f1c2a9e-8d4b-4c1e-9a57-0b6f2d3e4a10";

interface RouteLayer {
  route?: { path: string; methods: Record<string, boolean> };
}

/** Every GET path registered in Express, the routes of the application included. */
function registeredGetRoutes(server: TestApp): string[] {
  const express = server.app.getHttpAdapter().getInstance() as {
    router: { stack: RouteLayer[] };
  };
  return express.router.stack
    .flatMap((layer) => (layer.route?.methods.get === true ? [layer.route.path] : []))
    .sort();
}

/** A fingerprint of every table's content, except the audit entries of refused roles. */
async function fingerprint(prisma: PrismaClient): Promise<string> {
  const tables = await prisma.$queryRaw<{ name: string }[]>`
    SELECT table_name AS name FROM information_schema.tables
    WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
      AND table_name <> '_prisma_migrations'
    ORDER BY table_name`;
  const parts: string[] = [];
  for (const { name } of tables) {
    const where = name === "audit_events" ? `WHERE t.action <> 'access_denied'` : "";
    const [row] = await prisma.$queryRawUnsafe<{ digest: string | null; rows: bigint }[]>(
      `SELECT md5(string_agg(t::text, '|' ORDER BY t::text)) AS digest, count(*) AS rows
       FROM "${name}" t ${where}`,
    );
    parts.push(`${name}:${String(row?.rows)}:${row?.digest ?? "-"}`);
  }
  return parts.join(" ");
}

interface Violation {
  readonly request: string;
  readonly problem: string;
}

/** Requests every GET route in every way and reports the ones that wrote or set a cookie. */
async function findUnsafeGets(server: TestApp, db: TestDatabase): Promise<Violation[]> {
  const sessions = server.app.get(SessionService);
  const callers: { name: string; headers: Record<string, string> }[] = [
    { name: "no session", headers: {} },
  ];
  for (const role of Object.values(Role)) {
    const user = await seedUser(db.prisma, { roles: [role] });
    const bearer = await sessions.open(user.id, role);
    const cookie = await sessions.open(user.id, role);
    callers.push(
      { name: `${role} (bearer)`, headers: { authorization: `Bearer ${bearer.token}` } },
      {
        name: `${role} (cookie)`,
        headers: { cookie: `${SESSION_COOKIE}=${cookie.token}`, origin: ALLOWED_ORIGIN },
      },
    );
  }

  const violations: Violation[] = [];
  for (const path of registeredGetRoutes(server)) {
    const url = path.replace(/:[A-Za-z0-9_]+/g, PARAM_VALUE);
    for (const caller of callers) {
      const request = `GET ${path} as ${caller.name}`;
      const before = await fingerprint(db.prisma);
      const response = await fetch(`${server.baseUrl}${url}`, { headers: caller.headers });
      await response.arrayBuffer();
      if (response.headers.getSetCookie().length > 0) {
        violations.push({ request, problem: "sets a cookie" });
      }
      if ((await fingerprint(db.prisma)) !== before) {
        violations.push({ request, problem: "writes to the database" });
      }
    }
  }
  return violations;
}

/** Test-only routes that break the rule, to show the check catches them. */
@Public()
@Controller({ path: "test-unsafe", version: "1" })
class UnsafeGetController {
  constructor(private readonly prisma: PrismaService) {}

  @Get("writes")
  async writes(): Promise<void> {
    await this.prisma.user.create({ data: { email: `get-${String(Date.now())}@example.org` } });
  }

  @Get("sets-cookie")
  setsCookie(@Res({ passthrough: true }) response: Response): void {
    response.cookie("tracking", "1");
  }
}

describe("GET requests never change data", () => {
  let db: TestDatabase;
  before(async () => {
    db = await createTestDatabase();
  });
  after(() => db.drop());

  it("holds for every GET route registered in the application", async () => {
    const server = await startTestApp({ databaseUrl: db.url });
    try {
      const routes = registeredGetRoutes(server);
      // The list comes from the running application, not from a hand-written list.
      assert.ok(routes.includes("/v1/health"), routes.join(", "));
      assert.ok(routes.includes("/v1/identity/session"), routes.join(", "));
      assert.deepEqual(await findUnsafeGets(server, db), []);
    } finally {
      await server.close();
    }
  });

  it("would catch a GET route that writes or sets a cookie", async () => {
    const server = await startTestApp({ databaseUrl: db.url }, undefined, {
      controllers: [UnsafeGetController],
    });
    try {
      const problems = new Set(
        (await findUnsafeGets(server, db)).map(
          ({ request, problem }) => `${request.split(" as ")[0] ?? ""}: ${problem}`,
        ),
      );
      assert.deepEqual([...problems].sort(), [
        "GET /v1/test-unsafe/sets-cookie: sets a cookie",
        "GET /v1/test-unsafe/writes: writes to the database",
      ]);
    } finally {
      await server.close();
    }
  });
});
