import { Inject, Injectable } from "@nestjs/common";
import { createRemoteJWKSet, errors, jwtVerify, type JWTVerifyGetKey } from "jose";

import { APP_CONFIG, type AppConfig } from "../config/app-config";

/** Google's public signing keys (JSON Web Key Set), rotated by Google and cached by jose. */
export const GOOGLE_JWKS_URL = "https://www.googleapis.com/oauth2/v3/certs";

/** Both issuer spellings Google documents for its ID tokens. */
export const GOOGLE_ISSUERS = ["https://accounts.google.com", "accounts.google.com"];

/** Injection token for the key set used to check signatures. Tests replace it with local keys. */
export const GOOGLE_SIGNING_KEYS = Symbol("GOOGLE_SIGNING_KEYS");

/** Fetched lazily, on the first sign-in, so the server starts without reaching Google. */
export function createGoogleSigningKeys(): JWTVerifyGetKey {
  return createRemoteJWKSet(new URL(GOOGLE_JWKS_URL));
}

/** Small allowance for clock differences between Google and the server. */
const CLOCK_TOLERANCE_SECONDS = 5;

/** The claims of a verified Google ID token that the server uses. */
export interface GoogleIdentity {
  /** Stable, unique id of the Google account (`sub`). */
  readonly subject: string;
  /** Lower-cased email, present only when Google verified it. */
  readonly verifiedEmail: string | null;
}

/** The token is not a valid Google ID token for this institute's clients. */
export class InvalidGoogleTokenError extends Error {
  constructor(cause: unknown) {
    super("Invalid Google ID token", { cause });
    this.name = "InvalidGoogleTokenError";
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

  /** Resolves with the identity, or rejects with {@link InvalidGoogleTokenError}. */
  async verify(idToken: string): Promise<GoogleIdentity> {
    let payload;
    try {
      ({ payload } = await jwtVerify(idToken, this.keys, {
        algorithms: ["RS256"],
        issuer: GOOGLE_ISSUERS,
        audience: [...this.config.googleClientIds],
        requiredClaims: ["sub", "exp", "iat"],
        clockTolerance: CLOCK_TOLERANCE_SECONDS,
      }));
    } catch (error) {
      // Failing to fetch Google's keys is an outage, not a bad token.
      if (error instanceof errors.JOSEError && !isKeyFetchFailure(error)) {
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
    return { subject, verifiedEmail };
  }
}

function isKeyFetchFailure(error: errors.JOSEError): boolean {
  return error instanceof errors.JWKSTimeout || error instanceof errors.JWKSInvalid;
}
