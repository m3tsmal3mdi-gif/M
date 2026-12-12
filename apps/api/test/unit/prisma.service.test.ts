import "reflect-metadata";

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { PrismaService } from "../../src/database/prisma.service";

describe("PrismaService", () => {
  it("disconnects when the application shuts down", async () => {
    const service = new PrismaService({
      nodeEnv: "test",
      port: 3000,
      databaseUrl: "postgresql://user:pass@127.0.0.1:1/db",
      corsOrigins: ["http://localhost:8081"],
      logLevel: "error",
      googleClientIds: [],
      trustProxyHops: 0,
      initialOwnerEmail: null,
      webDistDir: null,
    });
    // PrismaClient exposes its methods through a proxy, so the method is replaced directly.
    let disconnects = 0;
    service.$disconnect = () => {
      disconnects += 1;
      return Promise.resolve();
    };
    await service.onModuleDestroy();
    assert.equal(disconnects, 1);
  });
});
