import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";

import { ModulesContainer } from "@nestjs/core";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";

import { ROLES_KEY } from "../../src/access/roles.decorator";
import { IS_PUBLIC_KEY } from "../../src/identity/public.decorator";
import { startTestApp, type TestApp } from "./test-app";

/** The only endpoints reachable without a session. Adding one here needs a reason. */
const PUBLIC_ENDPOINTS = [
  "GET /v1/health",
  "POST /v1/identity/sign-in",
  // Students without an account yet: sign-in with a password and registration (D-027).
  "POST /v1/identity/sign-in/password",
  "POST /v1/registration/google",
  "POST /v1/registration/password",
];

/** Test-only routes registered by test-app.ts. */
const isTestProbe = (path: string) => path.startsWith("/v1/test-probe");

describe("every endpoint is protected", () => {
  let server: TestApp;
  before(async () => {
    server = await startTestApp();
  });
  after(() => server.close());

  const endpoints = () => {
    const document = SwaggerModule.createDocument(server.app, new DocumentBuilder().build());
    return Object.entries(document.paths)
      .filter(([path]) => !isTestProbe(path))
      .flatMap(([path, operations]) =>
        Object.keys(operations)
          .filter((method) => ["get", "post", "put", "patch", "delete"].includes(method))
          .map((method) => ({ method: method.toUpperCase(), path })),
      );
  };

  it("refuses every non-public endpoint without a session (401)", async () => {
    const all = endpoints();
    assert.ok(all.length >= 5, "the endpoint list should come from the real application");
    for (const { method, path } of all) {
      if (PUBLIC_ENDPOINTS.includes(`${method} ${path}`)) {
        continue;
      }
      // Path parameters are filled with valid values, so validation is not what refuses them.
      const url = path
        .replace("{userId}", "3f1c2a9e-8d4b-4c1e-9a57-0b6f2d3e4a10")
        .replace("{role}", "teacher")
        .replace("{id}", "3f1c2a9e-8d4b-4c1e-9a57-0b6f2d3e4a10");
      const response = await fetch(`${server.baseUrl}${url}`, { method });
      assert.equal(response.status, 401, `${method} ${path}`);
    }
  });

  it("makes every handler either public or declare its roles", () => {
    const undeclared: string[] = [];
    for (const module of server.app.get(ModulesContainer).values()) {
      for (const controller of module.controllers.values()) {
        const type = controller.metatype as (new (...args: never[]) => unknown) | null;
        if (type === null || type.name === "ProbeController") {
          continue;
        }
        const prototype = type.prototype as Record<string, unknown>;
        for (const name of Object.getOwnPropertyNames(prototype)) {
          const handler = prototype[name];
          if (name === "constructor" || typeof handler !== "function") {
            continue;
          }
          const declared = (key: string) =>
            Reflect.getMetadata(key, handler) !== undefined ||
            Reflect.getMetadata(key, type) !== undefined;
          if (!declared(IS_PUBLIC_KEY) && !declared(ROLES_KEY)) {
            undeclared.push(`${type.name}.${name}`);
          }
        }
      }
    }
    assert.deepEqual(undeclared, []);
  });

  it("keeps the public endpoints public", async () => {
    const response = await fetch(`${server.baseUrl}/v1/health`);
    assert.notEqual(response.status, 401);
  });
});
