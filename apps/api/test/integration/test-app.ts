import "reflect-metadata";

import {
  Body,
  Controller,
  type DynamicModule,
  Get,
  type INestApplication,
  Module,
  Post,
  Query,
} from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { Type } from "class-transformer";
import { IsInt, IsOptional, IsString, Max, Min, MinLength, ValidateNested } from "class-validator";

import { AppModule } from "../../src/app.module";
import { configureApp } from "../../src/app.setup";
import type { AppConfig } from "../../src/config/app-config";

export const ALLOWED_ORIGIN = "http://localhost:8081";

/** Database URL of the real PostgreSQL used by the integration tests. */
export function databaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (url === undefined || url === "") {
    throw new Error(
      "Integration tests need a running PostgreSQL: set DATABASE_URL (see apps/api/README.md).",
    );
  }
  return url;
}

/** A URL nothing listens on, to simulate an unreachable database. */
export const UNREACHABLE_DATABASE_URL = "postgresql://nobody:nothing@127.0.0.1:1/none";

class AddressInput {
  @IsString()
  city!: string;
}

/** Test-only input used to exercise the global validation; not part of the API. */
class ProbeInput {
  @IsString()
  @MinLength(2)
  name!: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10)
  count?: number;

  @IsOptional()
  @ValidateNested()
  @Type(() => AddressInput)
  address?: AddressInput;
}

class ProbeQuery {
  @IsOptional()
  @IsString()
  q?: string;
}

/** Test-only routes, registered only in the integration tests' application. */
@Controller({ path: "test-probe", version: "1" })
class ProbeController {
  @Post()
  echo(@Body() input: ProbeInput): ProbeInput {
    return input;
  }

  @Get()
  search(@Query() query: ProbeQuery): ProbeQuery {
    return query;
  }

  @Get("crash")
  crash(): never {
    throw new Error("internal detail: password=hunter2 host=db.internal");
  }
}

/** The application module plus the test-only routes. */
@Module({})
class TestModule {
  static forRoot(config: AppConfig): DynamicModule {
    return {
      module: TestModule,
      imports: [AppModule.forRoot(config)],
      controllers: [ProbeController],
    };
  }
}

export interface TestApp {
  readonly app: INestApplication;
  readonly baseUrl: string;
  close(): Promise<void>;
}

/** Starts the real application (same setup as main.ts) on a random local port. */
export async function startTestApp(overrides: Partial<AppConfig> = {}): Promise<TestApp> {
  const config: AppConfig = {
    nodeEnv: "test",
    port: 0,
    databaseUrl: overrides.databaseUrl ?? databaseUrl(),
    corsOrigins: [ALLOWED_ORIGIN],
    logLevel: "error",
    ...overrides,
  };
  const app = await NestFactory.create(TestModule.forRoot(config), { logger: false });
  configureApp(app, config);
  await app.listen(0, "127.0.0.1");
  return {
    app,
    baseUrl: await app.getUrl(),
    close: () => app.close(),
  };
}

export interface ErrorBody {
  error: {
    code: string;
    message: string;
    requestId: string;
    details?: { field: string; rules: string[] }[];
  };
}
