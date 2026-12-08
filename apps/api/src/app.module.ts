import { type DynamicModule, Module } from "@nestjs/common";

import type { AppConfig } from "./config/app-config";
import { ConfigModule } from "./config/config.module";
import { DatabaseModule } from "./database/database.module";
import { HealthModule } from "./health/health.module";

/**
 * Root module. Each feature lives in its own folder under src/ as a Nest module (modular
 * monolith) and is imported here.
 */
@Module({})
export class AppModule {
  static forRoot(config: AppConfig): DynamicModule {
    return {
      module: AppModule,
      imports: [ConfigModule.forRoot(config), DatabaseModule, HealthModule],
    };
  }
}
