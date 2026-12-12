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
  Req,
  type Type as ClassType,
} from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { Type } from "class-transformer";
import { IsInt, IsOptional, IsString, Max, Min, MinLength, ValidateNested } from "class-validator";
import type { Request } from "express";
import { createLocalJWKSet, type JWTVerifyGetKey } from "jose";

import { AppModule } from "../../src/app.module";
import { configureApp } from "../../src/app.setup";
import type { RateLimitPolicy } from "../../src/common/http/rate-limiter";
import type { AppConfig } from "../../src/config/app-config";
import { GOOGLE_SIGNING_KEYS } from "../../src/identity/google-id-token.verifier";
import { Public } from "../../src/identity/public.decorator";
import { SIGN_IN_RATE_LIMIT } from "../../src/identity/sign-in-rate-limit.guard";
import { TEST_CLIENT_ID } from "../support/google-fake";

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
@Public()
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

  /** The visitor's address as the server sees it (request.ip, after TRUST_PROXY_HOPS). */
  @Get("ip")
  ip(@Req() request: Request): { ip: string } {
    return { ip: request.ip ?? "" };
  }

  @Get("crash")
  crash(): never {
    throw new Error("internal detail: password=hunter2 host=db.internal");
  }
}

/** The application module plus the test-only routes. */
@Module({})
class TestModule {
  static forRoot(config: AppConfig, controllers: readonly ClassType[]): DynamicModule {
    return {
      module: TestModule,
      imports: [AppModule.forRoot(config)],
      controllers: [ProbeController, ...controllers],
    };
  }
}

/**
 * Sign-in limit of the test applications, high enough that suites signing in many times from
 * 127.0.0.1 are not limited. The limit itself is tested with the production policy
 * (sign-in-rate-limit.test.ts).
 */
export const GENEROUS_SIGN_IN_LIMIT: RateLimitPolicy = { limit: 10_000, windowMs: 60_000 };

export interface TestAppOptions {
  /** Sign-in limit; {@link GENEROUS_SIGN_IN_LIMIT} unless given. */
  readonly signInRateLimit?: RateLimitPolicy;
  /** More test-only controllers to register next to the application's own. */
  readonly controllers?: readonly ClassType[];
}

export interface TestApp {
  readonly app: INestApplication;
  readonly baseUrl: string;
  close(): Promise<void>;
}

/**
 * Starts the real application (same setup as main.ts) on a random local port. Google's signing
 * keys are always replaced, so tests never contact Google: by default with an empty key set that
 * rejects every token, or with the keys of a {@link FakeGoogle}.
 */
export async function startTestApp(
  overrides: Partial<AppConfig> = {},
  googleKeys: JWTVerifyGetKey = createLocalJWKSet({ keys: [] }),
  options: TestAppOptions = {},
): Promise<TestApp> {
  const config: AppConfig = {
    nodeEnv: "test",
    port: 0,
    databaseUrl: overrides.databaseUrl ?? databaseUrl(),
    corsOrigins: [ALLOWED_ORIGIN],
    logLevel: "error",
    googleClientIds: [TEST_CLIENT_ID],
    trustProxyHops: 0,
    initialOwnerEmail: null,
    webDistDir: null,
    ...overrides,
  };
  const moduleRef = await Test.createTestingModule({
    imports: [TestModule.forRoot(config, options.controllers ?? [])],
  })
    .overrideProvider(GOOGLE_SIGNING_KEYS)
    .useValue(googleKeys)
    .overrideProvider(SIGN_IN_RATE_LIMIT)
    .useValue(options.signInRateLimit ?? GENEROUS_SIGN_IN_LIMIT)
    .compile();
  const app = moduleRef.createNestApplication({ logger: false });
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
