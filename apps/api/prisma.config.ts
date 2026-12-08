import { existsSync } from "node:fs";

import { defineConfig } from "prisma/config";

// Prisma CLI commands run from apps/api. Locally, DATABASE_URL comes from .env; variables
// already set in the environment (CI, production) take precedence over the file.
if (existsSync(".env")) {
  process.loadEnvFile(".env");
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  // "prisma generate" needs no database, so a missing URL only fails the commands that connect.
  datasource: { url: process.env.DATABASE_URL ?? "" },
});
