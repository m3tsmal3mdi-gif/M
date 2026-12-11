import { type DynamicModule, Module } from "@nestjs/common";

import { AcademicModule } from "./academic/academic.module";
import { AccessModule } from "./access/access.module";
import { AuditModule } from "./audit/audit.module";
import type { AppConfig } from "./config/app-config";
import { ConfigModule } from "./config/config.module";
import { DatabaseModule } from "./database/database.module";
import { HealthModule } from "./health/health.module";
import { IdentityModule } from "./identity/identity.module";
import { SupervisionModule } from "./supervision/supervision.module";
import { TeachingModule } from "./teaching/teaching.module";

/**
 * Root module. Each feature lives in its own folder under src/ as a Nest module (modular
 * monolith) and is imported here.
 */
@Module({})
export class AppModule {
  static forRoot(config: AppConfig): DynamicModule {
    return {
      module: AppModule,
      imports: [
        ConfigModule.forRoot(config),
        DatabaseModule,
        AuditModule,
        HealthModule,
        IdentityModule,
        // Registers the global authentication and roles guards.
        AccessModule,
        AcademicModule,
        SupervisionModule,
        TeachingModule,
      ],
    };
  }
}
