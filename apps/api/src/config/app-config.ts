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
  /**
   * OAuth client ids of the institute's Google clients (web, iOS, Android). Google ID tokens must
   * be issued for one of them. Empty until the owner creates the clients (Q-15): sign-in then
   * answers that it is not configured yet.
   */
  readonly googleClientIds: readonly string[];
  /**
   * Number of reverse proxies in front of the server whose X-Forwarded-For entries are trusted
   * to find the visitor's address (Express "trust proxy"). 0 trusts none: the address is that of
   * the connection itself.
   */
  readonly trustProxyHops: number;
  /**
   * Email of the institute's official account that becomes the first owner (D-020), lower-cased.
   * At startup, if no user holds the owner role, this person is registered if needed and granted
   * it. Null when unset: nothing happens.
   */
  readonly initialOwnerEmail: string | null;
  /**
   * Absolute path of the web client's export (apps/client/dist) when this server also serves the
   * web interface on its own origin (the free preview, README «المعاينة»). Null: API only.
   */
  readonly webDistDir: string | null;
}

/** Injection token for {@link AppConfig}. */
export const APP_CONFIG = Symbol("APP_CONFIG");

/** True only in production: session cookies then require HTTPS and may be sent cross-site. */
export function isProduction(config: AppConfig): boolean {
  return config.nodeEnv === "production";
}

/** True only in local development: enables the OpenAPI documentation. */
export function isDevelopment(config: AppConfig): boolean {
  return config.nodeEnv === "development";
}
