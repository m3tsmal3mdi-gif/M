import { existsSync } from "node:fs";
import { isAbsolute, join } from "node:path";

import { isEmail } from "class-validator";

import {
  type AppConfig,
  LOG_LEVELS,
  type LogLevel,
  NODE_ENVIRONMENTS,
  type NodeEnvironment,
} from "./app-config";

const DEFAULT_PORT = 3000;
const DEFAULT_LOG_LEVEL: LogLevel = "log";

/**
 * Thrown when environment variables are missing or invalid. Its message lists every problem
 * by variable name only: values are never echoed, because they may contain secrets.
 */
export class ConfigValidationError extends Error {
  constructor(readonly problems: readonly string[]) {
    super(
      [
        "تعذر تشغيل الخادم: متغيرات البيئة ناقصة أو غير صالحة.",
        ...problems.map((problem) => `  - ${problem}`),
        "راجع apps/api/.env.example و apps/api/README.md.",
      ].join("\n"),
    );
    this.name = "ConfigValidationError";
  }
}

type Environment = Readonly<Record<string, string | undefined>>;

/** Reads and validates the server configuration. Throws {@link ConfigValidationError}. */
export function loadConfig(env: Environment): AppConfig {
  const problems: string[] = [];

  const read = (name: string): string | undefined => {
    const value = env[name]?.trim();
    return value === undefined || value === "" ? undefined : value;
  };
  const required = (name: string): string | undefined => {
    const value = read(name);
    if (value === undefined) {
      problems.push(`${name}: متغير إلزامي غير موجود.`);
    }
    return value;
  };

  const nodeEnv = parseNodeEnv(required("NODE_ENV"), problems);
  const port = parsePort(read("PORT"), problems);
  const databaseUrl = parseDatabaseUrl(required("DATABASE_URL"), problems);
  const corsOrigins = parseCorsOrigins(required("CORS_ORIGINS"), problems);
  const logLevel = parseLogLevel(read("LOG_LEVEL"), problems);
  const googleClientIds = parseGoogleClientIds(read("GOOGLE_CLIENT_IDS"), problems);
  const trustProxyHops = parseTrustProxyHops(read("TRUST_PROXY_HOPS"), problems);
  const initialOwnerEmail = parseInitialOwnerEmail(read("INITIAL_OWNER_EMAIL"), problems);
  const webDistDir = parseWebDistDir(read("WEB_DIST_DIR"), problems);

  if (
    problems.length > 0 ||
    nodeEnv === undefined ||
    databaseUrl === undefined ||
    corsOrigins === undefined
  ) {
    throw new ConfigValidationError(problems);
  }

  return {
    nodeEnv,
    port,
    databaseUrl,
    corsOrigins,
    logLevel,
    googleClientIds,
    trustProxyHops,
    initialOwnerEmail,
    webDistDir,
  };
}

function parseWebDistDir(value: string | undefined, problems: string[]): string | null {
  if (value === undefined) {
    return null;
  }
  if (!isAbsolute(value) || !existsSync(join(value, "index.html"))) {
    problems.push(
      "WEB_DIST_DIR: يجب أن يكون مساراً مطلقاً لمجلد فيه index.html (ناتج بناء الواجهة).",
    );
    return null;
  }
  return value;
}

function parseNodeEnv(value: string | undefined, problems: string[]): NodeEnvironment | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (!isOneOf(NODE_ENVIRONMENTS, value)) {
    problems.push(`NODE_ENV: يجب أن يكون أحد القيم ${NODE_ENVIRONMENTS.join(" أو ")}.`);
    return undefined;
  }
  return value;
}

function parsePort(value: string | undefined, problems: string[]): number {
  if (value === undefined) {
    return DEFAULT_PORT;
  }
  const port = Number(value);
  if (!/^\d+$/.test(value) || port < 1 || port > 65535) {
    problems.push("PORT: يجب أن يكون عدداً صحيحاً بين 1 و65535.");
    return DEFAULT_PORT;
  }
  return port;
}

function parseDatabaseUrl(value: string | undefined, problems: string[]): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  const url = URL.parse(value);
  if (url === null || (url.protocol !== "postgresql:" && url.protocol !== "postgres:")) {
    problems.push("DATABASE_URL: يجب أن يكون رابط PostgreSQL يبدأ بـ postgresql://.");
    return undefined;
  }
  return value;
}

function parseCorsOrigins(
  value: string | undefined,
  problems: string[],
): readonly string[] | undefined {
  if (value === undefined) {
    return undefined;
  }
  const origins = value
    .split(",")
    .map((origin) => origin.trim())
    .filter((origin) => origin !== "");
  const invalid = origins.filter((origin) => !isOrigin(origin));
  if (origins.length === 0 || invalid.length > 0) {
    problems.push(
      "CORS_ORIGINS: قائمة مصادر مفصولة بفواصل، كل مصدر بالصيغة http(s)://host[:port] دون مسار.",
    );
    return undefined;
  }
  return origins;
}

/** More hops than this is surely a mistake: no deployment of the server has that many proxies. */
const MAX_TRUST_PROXY_HOPS = 10;

function parseTrustProxyHops(value: string | undefined, problems: string[]): number {
  if (value === undefined) {
    return 0;
  }
  const hops = Number(value);
  if (!/^\d+$/.test(value) || hops > MAX_TRUST_PROXY_HOPS) {
    problems.push(
      `TRUST_PROXY_HOPS: يجب أن يكون عدداً صحيحاً بين 0 و${String(MAX_TRUST_PROXY_HOPS)}.`,
    );
    return 0;
  }
  return hops;
}

/** Longest email address accepted, as for role grants (RFC 5321 path limit). */
const MAX_EMAIL_LENGTH = 254;

function parseInitialOwnerEmail(value: string | undefined, problems: string[]): string | null {
  if (value === undefined) {
    return null;
  }
  // Validated like the email of a role grant (GrantRoleInput), and stored lower-cased like it.
  if (value.length > MAX_EMAIL_LENGTH || !isEmail(value)) {
    problems.push("INITIAL_OWNER_EMAIL: يجب أن يكون بريداً إلكترونياً صحيحاً، مثل name@example.org.");
    return null;
  }
  return value.toLowerCase();
}

function parseLogLevel(value: string | undefined, problems: string[]): LogLevel {
  if (value === undefined) {
    return DEFAULT_LOG_LEVEL;
  }
  if (!isOneOf(LOG_LEVELS, value)) {
    problems.push(`LOG_LEVEL: يجب أن يكون أحد القيم ${LOG_LEVELS.join(" أو ")}.`);
    return DEFAULT_LOG_LEVEL;
  }
  return value;
}

/** Google OAuth client ids look like `<project number>-<id>.apps.googleusercontent.com`. */
const GOOGLE_CLIENT_ID = /^\d+-[a-z0-9]+\.apps\.googleusercontent\.com$/;

function parseGoogleClientIds(value: string | undefined, problems: string[]): readonly string[] {
  if (value === undefined) {
    return [];
  }
  const ids = value
    .split(",")
    .map((id) => id.trim())
    .filter((id) => id !== "");
  if (ids.length === 0 || ids.some((id) => !GOOGLE_CLIENT_ID.test(id))) {
    problems.push(
      "GOOGLE_CLIENT_IDS: معرّفات عملاء Google مفصولة بفواصل، كل منها بالصيغة <رقم>-<معرّف>.apps.googleusercontent.com.",
    );
    return [];
  }
  return [...new Set(ids)];
}

/** An origin is a scheme, host and optional port, exactly as browsers send it. */
function isOrigin(value: string): boolean {
  const url = URL.parse(value);
  return (
    url !== null && (url.protocol === "http:" || url.protocol === "https:") && url.origin === value
  );
}

function isOneOf<T extends string>(values: readonly T[], value: string): value is T {
  return (values as readonly string[]).includes(value);
}
