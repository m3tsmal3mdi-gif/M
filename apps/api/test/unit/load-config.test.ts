import assert from "node:assert/strict";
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
});
