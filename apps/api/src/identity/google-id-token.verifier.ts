import { Inject, Injectable } from "@nestjs/common";
import { createRemoteJWKSet, errors, jwtVerify, type JWTVerifyGetKey } from "jose";

import { APP_CONFIG, type AppConfig } from "../config/app-config";

/** Google's public signing keys (JSON Web Key Set), rotated by Google and cached by jose. */
export const GOOGLE_JWKS_URL = "https://www.googleapis.com/oauth2/v3/certs";

/** Both issuer spellings Google documents for its ID tokens. */
export const GOOGLE_ISSUERS = ["https://accounts.google.com", "accounts.google.com"];

/** Injection token for the key set used to check signatures. Tests replace it with local keys. */
export const GOOGLE_SIGNING_KEYS = Symbol("GOOGLE_SIGNING_KEYS");

/** How long a sign-in waits for Google's keys before answering that Google is unavailable. */
export const GOOGLE_KEYS_TIMEOUT_MS = 5000;

/**
 * Fetched lazily, on the first sign-in, so the server starts without reaching Google. The URL and
 * timeout are parameters only so tests can point it at a local server that fails.
 */
export function createGoogleSigningKeys(
  url: string = GOOGLE_JWKS_URL,
  timeoutDuration: number = GOOGLE_KEYS_TIMEOUT_MS,
): JWTVerifyGetKey {
  return createRemoteJWKSet(new URL(url), { timeoutDuration });
}

/** Small allowance for clock differences between Google and the server. */
const CLOCK_TOLERANCE_SECONDS = 5;

/** The claims of a verified Google ID token that the server uses. */
export interface GoogleIdentity {
  /** Stable, unique id of the Google account (`sub`). */
  readonly subject: string;
  /** Lower-cased email, present only when Google verified it. */
  readonly verifiedEmail: string | null;
  /** The account's display name (`name`), trimmed and bounded, when Google sends one. */
  readonly name?: string | null;
}

/** Longest stored name; matches the database column. */
export const NAME_MAX_LENGTH = 200;

/** The token is not a valid Google ID token for this institute's clients. */
export class InvalidGoogleTokenError extends Error {
  constructor(cause: unknown) {
    super("Invalid Google ID token", { cause });
    this.name = "InvalidGoogleTokenError";
  }
}

/**
 * Google's keys could not be obtained: the request failed, timed out, or Google answered with
 * something other than a key set. An outage on Google's side, not a problem with the token.
 */
export class GoogleKeysUnavailableError extends Error {
  constructor(cause: unknown) {
    super("Google signing keys unavailable", { cause });
    this.name = "GoogleKeysUnavailableError";
  }
}

/**
 * Verifies Google ID tokens on the server (article 42): RS256 signature against Google's keys,
 * issuer, audience (one of GOOGLE_CLIENT_IDS) and expiry.
 */
@Injectable()
export class GoogleIdTokenVerifier {
  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(GOOGLE_SIGNING_KEYS) private readonly keys: JWTVerifyGetKey,
  ) {}

  /** False until the owner configures the Google clients (Q-15). */
  get isConfigured(): boolean {
    return this.config.googleClientIds.length > 0;
  }

  /**
   * Resolves with the identity. Rejects with {@link InvalidGoogleTokenError} when the token is
   * not valid, or with {@link GoogleKeysUnavailableError} when Google's keys cannot be obtained.
   */
  async verify(idToken: string): Promise<GoogleIdentity> {
    let payload;
    try {
      ({ payload } = await jwtVerify(idToken, (header, token) => this.keyOrOutage(header, token), {
        algorithms: ["RS256"],
        issuer: GOOGLE_ISSUERS,
        audience: [...this.config.googleClientIds],
        requiredClaims: ["sub", "exp", "iat"],
        clockTolerance: CLOCK_TOLERANCE_SECONDS,
      }));
    } catch (error) {
      if (error instanceof errors.JOSEError) {
        throw new InvalidGoogleTokenError(error);
      }
      throw error;
    }

    const subject = payload.sub;
    if (typeof subject !== "string" || subject === "") {
      throw new InvalidGoogleTokenError(new Error("Missing subject"));
    }
    const email = payload.email;
    const verifiedEmail =
      payload.email_verified === true && typeof email === "string" && email !== ""
        ? email.toLowerCase()
        : null;
    const name =
      typeof payload.name === "string" && payload.name.trim() !== ""
        ? payload.name.trim().slice(0, NAME_MAX_LENGTH)
        : null;
    return { subject, verifiedEmail, name };
  }

  /**
   * The key lookup, with every failure to obtain the keys turned into
   * {@link GoogleKeysUnavailableError}. jose reports them in several ways: a network error
   * (TypeError), JWKSTimeout, JWKSInvalid, or a plain JOSEError for a response other than 200 or
   * one that is not JSON. Only a token whose key is not in Google's set is the token's fault.
   */
  private async keyOrOutage(
    ...[header, token]: Parameters<JWTVerifyGetKey>
  ): Promise<Awaited<ReturnType<JWTVerifyGetKey>>> {
    try {
      return await this.keys(header, token);
    } catch (error) {
      if (isTokenKeyProblem(error)) {
        throw error;
      }
      throw new GoogleKeysUnavailableError(error);
    }
  }
}

/** The keys were obtained, but none (or more than one) matches the token's header. */
function isTokenKeyProblem(error: unknown): boolean {
  return (
    error instanceof errors.JWKSNoMatchingKey || error instanceof errors.JWKSMultipleMatchingKeys
  );
}
