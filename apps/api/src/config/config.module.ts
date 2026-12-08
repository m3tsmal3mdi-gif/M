import { type DynamicModule, Module } from "@nestjs/common";

import { APP_CONFIG, type AppConfig } from "./app-config";

/** Makes the validated {@link AppConfig} injectable everywhere under {@link APP_CONFIG}. */
@Module({})
export class ConfigModule {
  static forRoot(config: AppConfig): DynamicModule {
    return {
      module: ConfigModule,
      global: true,
      providers: [{ provide: APP_CONFIG, useValue: config }],
      exports: [APP_CONFIG],
    };
  }
}
