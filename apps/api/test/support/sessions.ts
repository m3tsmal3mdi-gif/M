import assert from "node:assert/strict";

import type { Role } from "@prisma/client";

import { ALLOWED_ORIGIN } from "../integration/test-app";
import type { FakeGoogle } from "./google-fake";
import type { SeededUser } from "./test-database";

export interface SignInBody {
  idToken: string;
  role: Role;
  platform: "web" | "native";
}

/** POST /v1/identity/sign-in, from the allowed web origin unless told otherwise. */
export function postSignIn(
  baseUrl: string,
  body: SignInBody,
  origin: string | null = ALLOWED_ORIGIN,
): Promise<Response> {
  return fetch(`${baseUrl}/v1/identity/sign-in`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(origin === null ? {} : { origin }),
    },
    body: JSON.stringify(body),
  });
}

/** Signs a seeded, linked user in from the apps and returns the bearer session token. */
export async function signInNative(
  baseUrl: string,
  google: FakeGoogle,
  user: SeededUser,
  role: Role,
): Promise<string> {
  assert.ok(user.subject !== null, "the user must have a linked Google account");
  const response = await postSignIn(
    baseUrl,
    { idToken: await google.sign({ sub: user.subject }), role, platform: "native" },
    null,
  );
  assert.equal(response.status, 200);
  const body = (await response.json()) as { token?: string };
  assert.ok(typeof body.token === "string");
  return body.token;
}

/** Signs a seeded, linked user in from the web and returns the session cookie (name=value). */
export async function signInWeb(
  baseUrl: string,
  google: FakeGoogle,
  user: SeededUser,
  role: Role,
): Promise<string> {
  assert.ok(user.subject !== null, "the user must have a linked Google account");
  const response = await postSignIn(baseUrl, {
    idToken: await google.sign({ sub: user.subject }),
    role,
    platform: "web",
  });
  assert.equal(response.status, 200);
  const cookie = response.headers.getSetCookie()[0];
  assert.ok(cookie !== undefined);
  return cookie.split(";")[0] ?? "";
}

export const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
