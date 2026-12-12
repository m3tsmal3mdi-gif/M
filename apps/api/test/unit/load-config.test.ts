import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";

import { ConfigValidationError, loadConfig } from "../../src/config/load-config";

const valid = {
  NODE_ENV: "development",
  PORT: "4000",
  DATABASE_URL: "postgresql://user:pass@localhost:5432/db",
  CORS_ORIGINS: "http://localhost:8081, https://app.example.org",
  LOG_LEVEL: "debug",
};

function problemsOf(env: Record<string, string | undefined>): readonly string[] {
  try {
    loadConfig(env);
  } catch (error) {
    assert.ok(error instanceof ConfigValidationError);
    return error.problems;
  }
  assert.fail("expected loadConfig to throw");
}

describe("loadConfig", () => {
  it("returns a typed configuration from valid variables", () => {
    assert.deepEqual(loadConfig(valid), {
      nodeEnv: "development",
      port: 4000,
      databaseUrl: valid.DATABASE_URL,
      corsOrigins: ["http://localhost:8081", "https://app.example.org"],
      logLevel: "debug",
      googleClientIds: [],
      trustProxyHops: 0,
      initialOwnerEmail: null,
      webDistDir: null,
    });
  });

  it("applies defaults to optional variables", () => {
    const config = loadConfig({ ...valid, PORT: undefined, LOG_LEVEL: "" });
    assert.equal(config.port, 3000);
    assert.equal(config.logLevel, "log");
  });

  it("reports every missing required variable by name", () => {
    const problems = problemsOf({});
    assert.equal(problems.length, 3);
    for (const name of ["NODE_ENV", "DATABASE_URL", "CORS_ORIGINS"]) {
      assert.ok(
        problems.some((problem) => problem.startsWith(`${name}:`)),
        name,
      );
    }
  });

  it("rejects invalid values", () => {
    const problems = problemsOf({
      NODE_ENV: "staging",
      PORT: "70000",
      DATABASE_URL: "mysql://user:pass@localhost/db",
      CORS_ORIGINS: "http://localhost:8081/path",
      LOG_LEVEL: "trace",
    });
    assert.deepEqual(
      problems.map((problem) => problem.split(":")[0]),
      ["NODE_ENV", "PORT", "DATABASE_URL", "CORS_ORIGINS", "LOG_LEVEL"],
    );
  });

  it("rejects ports that are not plain integers", () => {
    for (const port of ["0", "3000.5", "abc", "-1"]) {
      assert.deepEqual(
        problemsOf({ ...valid, PORT: port }).map((problem) => problem.split(":")[0]),
        ["PORT"],
        port,
      );
    }
  });

  it("never echoes variable values in its message", () => {
    const secret = "s3cr3t-password";
    try {
      loadConfig({ ...valid, DATABASE_URL: `mysql://user:${secret}@localhost/db` });
      assert.fail("expected loadConfig to throw");
    } catch (error) {
      assert.ok(error instanceof ConfigValidationError);
      assert.ok(!error.message.includes(secret));
    }
  });

  it("reads GOOGLE_CLIENT_IDS as an optional, de-duplicated list", () => {
    const web = "123-webclient.apps.googleusercontent.com";
    const ios = "123-iosclient.apps.googleusercontent.com";
    assert.deepEqual(
      loadConfig({ ...valid, GOOGLE_CLIENT_IDS: ` ${web}, ${ios},${web} ` }).googleClientIds,
      [web, ios],
    );
    assert.deepEqual(loadConfig({ ...valid, GOOGLE_CLIENT_IDS: undefined }).googleClientIds, []);
  });

  it("rejects malformed Google client ids", () => {
    for (const ids of [
      "not-a-client-id",
      "123-ok.apps.googleusercontent.com, evil.example.org",
      ",",
    ]) {
      assert.deepEqual(
        problemsOf({ ...valid, GOOGLE_CLIENT_IDS: ids }).map((problem) => problem.split(":")[0]),
        ["GOOGLE_CLIENT_IDS"],
        ids,
      );
    }
  });

  it("trusts no proxy unless TRUST_PROXY_HOPS says how many there are", () => {
    assert.equal(loadConfig(valid).trustProxyHops, 0);
    assert.equal(loadConfig({ ...valid, TRUST_PROXY_HOPS: "0" }).trustProxyHops, 0);
    assert.equal(loadConfig({ ...valid, TRUST_PROXY_HOPS: " 2 " }).trustProxyHops, 2);
  });

  it("rejects a TRUST_PROXY_HOPS that is not a small whole number", () => {
    for (const hops of ["-1", "1.5", "true", "loopback", "11"]) {
      assert.deepEqual(
        problemsOf({ ...valid, TRUST_PROXY_HOPS: hops }).map((problem) => problem.split(":")[0]),
        ["TRUST_PROXY_HOPS"],
        hops,
      );
    }
  });

  it("reads INITIAL_OWNER_EMAIL as an optional, lower-cased email", () => {
    assert.equal(loadConfig(valid).initialOwnerEmail, null);
    assert.equal(loadConfig({ ...valid, INITIAL_OWNER_EMAIL: " " }).initialOwnerEmail, null);
    assert.equal(
      loadConfig({ ...valid, INITIAL_OWNER_EMAIL: " Office@Example.ORG " }).initialOwnerEmail,
      "office@example.org",
    );
  });

  it("reads WEB_DIST_DIR as an optional folder that holds index.html", () => {
    const dir = mkdtempSync(join(tmpdir(), "web-dist-"));
    writeFileSync(join(dir, "index.html"), "<!doctype html>");
    assert.equal(loadConfig(valid).webDistDir, null);
    assert.equal(loadConfig({ ...valid, WEB_DIST_DIR: dir }).webDistDir, dir);
    for (const bad of ["relative/dist", join(dir, "missing")]) {
      assert.deepEqual(
        problemsOf({ ...valid, WEB_DIST_DIR: bad }).map((problem) => problem.split(":")[0]),
        ["WEB_DIST_DIR"],
        bad,
      );
    }
  });

  it("rejects an INITIAL_OWNER_EMAIL that is not an email", () => {
    for (const email of [
      "not-an-email",
      "office@",
      "@example.org",
      "office@example",
      "a@example.org, b@example.org",
      `${"a".repeat(250)}@example.org`,
    ]) {
      const problems = problemsOf({ ...valid, INITIAL_OWNER_EMAIL: email });
      assert.deepEqual(
        problems.map((problem) => problem.split(":")[0]),
        ["INITIAL_OWNER_EMAIL"],
        email,
      );
    }
  });

  it("never echoes the value of an invalid INITIAL_OWNER_EMAIL", () => {
    const value = "private-owner-address";
    const problems = problemsOf({ ...valid, INITIAL_OWNER_EMAIL: value });
    assert.ok(!problems.join("\n").includes(value));
  });
});
