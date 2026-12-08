/** Runtime environments the server distinguishes (constitution, article 15). */
export const NODE_ENVIRONMENTS = ["development", "production", "test"] as const;
export type NodeEnvironment = (typeof NODE_ENVIRONMENTS)[number];

/** Log levels accepted by the Nest logger, from the least to the most verbose. */
export const LOG_LEVELS = ["fatal", "error", "warn", "log", "debug", "verbose"] as const;
export type LogLevel = (typeof LOG_LEVELS)[number];

/** Validated server configuration. Built once at startup from environment variables. */
export interface AppConfig {
  readonly nodeEnv: NodeEnvironment;
  readonly port: number;
  readonly databaseUrl: string;
  readonly corsOrigins: readonly string[];
  readonly logLevel: LogLevel;
}

/** Injection token for {@link AppConfig}. */
export const APP_CONFIG = Symbol("APP_CONFIG");

/** True only in local development: enables the OpenAPI documentation. */
export function isDevelopment(config: AppConfig): boolean {
  return config.nodeEnv === "development";
}
