import { Inject, Injectable, type OnModuleDestroy } from "@nestjs/common";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";

import { APP_CONFIG, type AppConfig } from "../config/app-config";

/** How long opening a new database connection may take before it fails. */
const CONNECTION_TIMEOUT_MS = 5_000;

/**
 * The single database client of the server. Connections are opened lazily on first use, so the
 * server starts (and reports its state on /v1/health) even while the database is down. The pool
 * is closed when the application shuts down.
 */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor(@Inject(APP_CONFIG) config: AppConfig) {
    super({
      adapter: new PrismaPg({
        connectionString: config.databaseUrl,
        connectionTimeoutMillis: CONNECTION_TIMEOUT_MS,
      }),
    });
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
