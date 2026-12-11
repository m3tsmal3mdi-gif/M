import { randomBytes, scrypt, type ScryptOptions, timingSafeEqual } from "node:crypto";

/**
 * Passwords of the students who register with email and password (D-027), hashed with scrypt
 * from Node's own crypto module, so no dependency is added. Stored as
 * `scrypt$<N>$<r>$<p>$<salt>$<hash>` (base64), so the cost can rise later without breaking the
 * hashes already stored.
 */

export const PASSWORD_MIN_LENGTH = 8;
/** scrypt reads the whole password; the cap keeps one request from costing too much. */
export const PASSWORD_MAX_LENGTH = 128;

const COST = { N: 16384, r: 8, p: 1 } as const;
const KEY_LENGTH = 64;
const SALT_LENGTH = 16;

function derive(password: string, salt: Buffer, options: ScryptOptions): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password.normalize("NFC"), salt, KEY_LENGTH, options, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_LENGTH);
  const key = await derive(password, salt, COST);
  return [
    "scrypt",
    String(COST.N),
    String(COST.r),
    String(COST.p),
    salt.toString("base64"),
    key.toString("base64"),
  ].join("$");
}

/** True when the password matches the stored hash. A malformed hash never matches. */
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  const [, n, r, p, saltText, keyText] = parts as [string, string, string, string, string, string];
  const options = { N: Number(n), r: Number(r), p: Number(p) };
  if (!Object.values(options).every((value) => Number.isSafeInteger(value) && value > 0)) {
    return false;
  }
  const expected = Buffer.from(keyText, "base64");
  if (expected.length !== KEY_LENGTH) return false;
  const actual = await derive(password, Buffer.from(saltText, "base64"), options);
  return timingSafeEqual(actual, expected);
}

/**
 * A hash of no password, checked when the email is unknown, so an unknown email takes as long to
 * refuse as a wrong password and the answer time does not tell whether an account exists.
 */
let unknownAccountHash: Promise<string> | null = null;
export function hashForUnknownAccount(): Promise<string> {
  unknownAccountHash ??= hashPassword(randomBytes(SALT_LENGTH).toString("base64"));
  return unknownAccountHash;
}
