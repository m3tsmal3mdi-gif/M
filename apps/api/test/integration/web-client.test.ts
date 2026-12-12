import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";

import { startTestApp, type TestApp } from "./test-app";

const INDEX = "<!doctype html><title>المنارة</title>";
const SCRIPT = "console.log(1);";
const FONT = "font-bytes";

describe("serving the web client (WEB_DIST_DIR)", () => {
  let server: TestApp;
  before(async () => {
    const dir = mkdtempSync(join(tmpdir(), "web-dist-"));
    writeFileSync(join(dir, "index.html"), INDEX);
    mkdirSync(join(dir, "_expo"));
    writeFileSync(join(dir, "_expo", "app.js"), SCRIPT);
    mkdirSync(join(dir, "assets", ".pnpm"), { recursive: true });
    writeFileSync(join(dir, "assets", ".pnpm", "font.ttf"), FONT);
    server = await startTestApp({ webDistDir: dir });
  });
  after(() => server.close());

  it("serves the export's files as they are", async () => {
    const response = await fetch(`${server.baseUrl}/_expo/app.js`);
    assert.equal(response.status, 200);
    assert.equal(await response.text(), SCRIPT);
  });

  it("serves package assets under dot folders (Expo's .pnpm fonts)", async () => {
    const response = await fetch(`${server.baseUrl}/assets/.pnpm/font.ttf`);
    assert.equal(response.status, 200);
    assert.equal(await response.text(), FONT);
  });

  it("answers a missing file with 404, not the page", async () => {
    for (const path of ["/assets/missing.ttf", "/_expo/missing.js"]) {
      const response = await fetch(`${server.baseUrl}${path}`);
      assert.equal(response.status, 404, path);
    }
  });

  it("answers client routes with index.html", async () => {
    for (const path of ["/", "/register", "/portal/owner/users"]) {
      const response = await fetch(`${server.baseUrl}${path}`);
      assert.equal(response.status, 200, path);
      assert.equal(await response.text(), INDEX, path);
    }
  });

  it("leaves the API to the API", async () => {
    const health = await fetch(`${server.baseUrl}/v1/health`);
    assert.equal(health.status, 200);
    const upper = await fetch(`${server.baseUrl}/V1/health`);
    assert.notEqual(await upper.text(), INDEX);
    const unknown = await fetch(`${server.baseUrl}/v1/no-such-route`);
    assert.equal(unknown.status, 404);
    assert.equal(unknown.headers.get("content-type")?.startsWith("application/json"), true);
  });

  it("does not answer other methods with the page", async () => {
    const response = await fetch(`${server.baseUrl}/register`, { method: "POST" });
    assert.equal(response.status, 404);
  });
});

describe("without WEB_DIST_DIR", () => {
  let server: TestApp;
  before(async () => {
    server = await startTestApp();
  });
  after(() => server.close());

  it("serves the API only", async () => {
    const response = await fetch(`${server.baseUrl}/register`);
    assert.equal(response.status, 404);
  });
});
