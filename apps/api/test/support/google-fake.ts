import { randomUUID } from "node:crypto";

import {
  createLocalJWKSet,
  exportJWK,
  generateKeyPair,
  type JSONWebKeySet,
  type JWTVerifyGetKey,
  SignJWT,
} from "jose";

/** Client id used as the token audience in tests. Not a real Google client (Q-15). */
export const TEST_CLIENT_ID = "123456789012-testclientid.apps.googleusercontent.com";
export const OTHER_CLIENT_ID = "999999999999-someoneelse.apps.googleusercontent.com";

export interface FakeTokenClaims {
  sub?: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  aud?: string;
  iss?: string;
  /** Seconds relative to now. Defaults to one hour ahead. */
  expiresIn?: number;
}

/**
 * Simulates Google's signing keys, so the server's verification runs for real without any
 * connection to Google. Tokens signed by {@link FakeGoogle.forge} use a key Google never
 * published, as a forger would.
 */
export class FakeGoogle {
  private constructor(
    private readonly key: CryptoKey,
    private readonly kid: string,
    private readonly forgerKey: CryptoKey,
    /** The published key set, as Google serves it at its JWKS address. */
    readonly jwks: JSONWebKeySet,
    /** The key set the server checks signatures against. */
    readonly keys: JWTVerifyGetKey,
  ) {}

  static async create(): Promise<FakeGoogle> {
    const kid = randomUUID();
    const pair = await generateKeyPair("RS256");
    const forger = await generateKeyPair("RS256");
    const jwk = { ...(await exportJWK(pair.publicKey)), kid, alg: "RS256", use: "sig" };
    const jwks = { keys: [jwk] };
    return new FakeGoogle(pair.privateKey, kid, forger.privateKey, jwks, createLocalJWKSet(jwks));
  }

  /** A token signed with the published key. */
  sign(claims: FakeTokenClaims = {}): Promise<string> {
    return this.build(claims, this.key);
  }

  /** A token with the same header (kid) but signed by a key Google never published. */
  forge(claims: FakeTokenClaims = {}): Promise<string> {
    return this.build(claims, this.forgerKey);
  }

  private build(claims: FakeTokenClaims, key: CryptoKey): Promise<string> {
    const now = Math.floor(Date.now() / 1000);
    const { aud, iss, expiresIn, ...rest } = claims;
    return new SignJWT({ sub: randomUUID(), ...rest })
      .setProtectedHeader({ alg: "RS256", kid: this.kid, typ: "JWT" })
      .setIssuer(iss ?? "https://accounts.google.com")
      .setAudience(aud ?? TEST_CLIENT_ID)
      .setIssuedAt(now - 60)
      .setExpirationTime(now + (expiresIn ?? 3600))
      .sign(key);
  }
}
