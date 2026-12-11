import { execFile } from "node:child_process";
import { randomBytes } from "node:crypto";
import path from "node:path";
import { promisify } from "node:util";

import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, type Role } from "@prisma/client";

import { databaseUrl } from "../integration/test-app";

const run = promisify(execFile);
const API_ROOT = path.resolve(__dirname, "../../../..");

export interface TestDatabase {
  readonly url: string;
  /** Direct client, for arranging and inspecting data around API calls. */
  readonly prisma: PrismaClient;
  /** Empties every table. */
  reset(): Promise<void>;
  drop(): Promise<void>;
}

/**
 * Creates a throwaway database on the PostgreSQL of DATABASE_URL and applies the committed
 * migrations to it (which also checks they apply to an empty database). Tests that write data
 * use it, so they never touch the development database.
 */
export async function createTestDatabase(): Promise<TestDatabase> {
  const serverUrl = new URL(databaseUrl());
  const name = `almanarah_test_${randomBytes(6).toString("hex")}`;
  const admin = new PrismaClient({ adapter: new PrismaPg({ connectionString: serverUrl.href }) });
  await admin.$executeRawUnsafe(`CREATE DATABASE "${name}"`);

  const url = new URL(serverUrl.href);
  url.pathname = `/${name}`;
  await run(path.join(API_ROOT, "node_modules/.bin/prisma"), ["migrate", "deploy"], {
    cwd: API_ROOT,
    env: { ...process.env, DATABASE_URL: url.href },
  });

  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url.href }) });
  return {
    url: url.href,
    prisma,
    reset: async () => {
      await prisma.$executeRawUnsafe(
        'TRUNCATE "audit_events", "sessions", "user_roles", "google_accounts", "student_registrations", "teaching_assignments", "supervision_scopes", "users", ' +
          '"books", "subject_offerings", "subjects", "departments", "academic_terms", ' +
          '"academic_years", "academic_stages"',
      );
    },
    drop: async () => {
      await prisma.$disconnect();
      await admin.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
      await admin.$disconnect();
    },
  };
}

export interface SeededUser {
  readonly id: string;
  readonly email: string;
  readonly subject: string | null;
}

/**
 * Registers a user directly in the database, as the institute would. The application itself
 * only seeds the initial owner (INITIAL_OWNER_EMAIL, D-020).
 */
export async function seedUser(
  prisma: PrismaClient,
  options: { roles: Role[]; linked?: boolean; email?: string },
): Promise<SeededUser> {
  const email = options.email ?? `user-${randomBytes(4).toString("hex")}@example.org`;
  const subject = options.linked === false ? null : randomBytes(10).toString("hex");
  const user = await prisma.user.create({
    data: {
      email,
      roles: { create: options.roles.map((role) => ({ role })) },
      ...(subject === null ? {} : { googleAccount: { create: { subject } } }),
    },
    select: { id: true },
  });
  return { id: user.id, email, subject };
}
