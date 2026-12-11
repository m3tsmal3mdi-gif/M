import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { join } from "node:path";
import { describe, it } from "node:test";

/** The compiled entry point, next to this compiled test file. */
const MAIN = join(__dirname, "..", "..", "src", "main.js");

function runMain(env: Record<string, string>): Promise<{ code: number | null; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [MAIN], {
      env: { PATH: process.env.PATH ?? "", ...env },
      stdio: ["ignore", "ignore", "pipe"],
    });
    let stderr = "";
    child.stderr.setEncoding("utf8").on("data", (chunk: string) => {
      stderr += chunk;
    });
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
    }, 15_000);
    child.on("error", reject);
    child.on("exit", (code) => {
      clearTimeout(timer);
      resolve({ code, stderr });
    });
  });
}

describe("server startup", () => {
  it("stops with a clear message when a required variable is missing", async () => {
    const { code, stderr } = await runMain({
      NODE_ENV: "production",
      CORS_ORIGINS: "http://localhost:8081",
    });
    assert.equal(code, 1);
    assert.match(stderr, /متغيرات البيئة ناقصة أو غير صالحة/);
    assert.match(stderr, /DATABASE_URL: متغير إلزامي غير موجود/);
  });

  it("stops without echoing the value of an invalid variable", async () => {
    const { code, stderr } = await runMain({
      NODE_ENV: "production",
      CORS_ORIGINS: "http://localhost:8081",
      DATABASE_URL: "mysql://user:TopSecret@localhost/db",
    });
    assert.equal(code, 1);
    assert.match(stderr, /DATABASE_URL:/);
    assert.ok(!stderr.includes("TopSecret"));
  });

  it("stops with a clear message when INITIAL_OWNER_EMAIL is not a valid email", async () => {
    const { code, stderr } = await runMain({
      NODE_ENV: "production",
      CORS_ORIGINS: "http://localhost:8081",
      DATABASE_URL: "postgresql://user:pass@localhost:5432/db",
      INITIAL_OWNER_EMAIL: "office-at-example.org",
    });
    assert.equal(code, 1);
    assert.match(stderr, /متغيرات البيئة ناقصة أو غير صالحة/);
    assert.match(stderr, /INITIAL_OWNER_EMAIL: يجب أن يكون بريداً إلكترونياً صحيحاً/);
    assert.ok(!stderr.includes("office-at-example.org"));
  });
});
