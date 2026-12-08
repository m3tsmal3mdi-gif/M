import { createHash, randomBytes } from "node:crypto";

import type { CookieOptions, Request } from "express";

import { type AppConfig, isProduction } from "../config/app-config";

/** Sessions last 30 days after their last use (D-018). */
export const SESSION_LIFETIME_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * How often the sliding expiry is pushed forward. Saves a database write on every request while
 * keeping the 30-day window accurate to within this interval.
 */
export const SESSION_REFRESH_INTERVAL_MS = 60 * 60 * 1000;

/** Cookie that carries the session token in the web client. */
export const SESSION_COOKIE = "almanarah_session";

/** A new random session token: 256 bits, URL-safe. Shown to the client once, never stored. */
export function generateSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

/** What the database stores instead of the token. */
export function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export type TokenSource = "header" | "cookie";

/**
 * Reads the session token: `Authorization: Bearer` from the iOS and Android apps (token kept in
 * the device's secure storage), or the HttpOnly cookie from the web client.
 */
export function readSessionToken(request: Request): { token: string; source: TokenSource } | null {
  const authorization = request.headers.authorization;
  if (authorization !== undefined) {
    const match = /^Bearer ([A-Za-z0-9_-]{1,128})$/.exec(authorization);
    return match?.[1] === undefined ? null : { token: match[1], source: "header" };
  }
  const token = readCookie(request.headers.cookie, SESSION_COOKIE);
  return token === null || !/^[A-Za-z0-9_-]{1,128}$/.test(token)
    ? null
    : { token, source: "cookie" };
}

function readCookie(header: string | undefined, name: string): string | null {
  if (header === undefined) {
    return null;
  }
  for (const part of header.split(";")) {
    const separator = part.indexOf("=");
    if (separator !== -1 && part.slice(0, separator).trim() === name) {
      return part.slice(separator + 1).trim();
    }
  }
  return null;
}

/**
 * Attributes of the session cookie. HttpOnly keeps it away from scripts. In production it is
 * HTTPS-only and SameSite=None, because the web client and the API may be served from different
 * sites; forged cross-site requests are then refused by the Origin check of the guard.
 * In development (http://localhost) it is SameSite=Lax without Secure.
 */
export function sessionCookieOptions(config: AppConfig, maxAgeMs?: number): CookieOptions {
  const production = isProduction(config);
  return {
    httpOnly: true,
    secure: production,
    sameSite: production ? "none" : "lax",
    path: "/",
    ...(maxAgeMs === undefined ? {} : { maxAge: maxAgeMs }),
  };
}

/** Safe methods do not change data, so they need no Origin check. */
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Cookies are sent by the browser automatically, so a request that changes data with a cookie
 * must come from one of the allowed origins (protection against forged requests, article 53).
 */
export function isTrustedCookieRequest(request: Request, config: AppConfig): boolean {
  if (SAFE_METHODS.has(request.method)) {
    return true;
  }
  return isAllowedOrigin(request.headers.origin, config);
}

export function isAllowedOrigin(origin: string | undefined, config: AppConfig): boolean {
  return origin !== undefined && config.corsOrigins.includes(origin);
}
