import type { RequestOptions } from "../auth/api";
import type { Role } from "../auth/roles";

/** One user as GET /v1/access/users describes them. */
export interface UserSummary {
  userId: string;
  email: string;
  /** The name from the user's Google account, or null before their first sign-in. */
  name: string | null;
  /** In the constitution's order. */
  roles: Role[];
  /** ISO date of the last successful sign-in, or null for someone who never signed in. */
  lastSignInAt: string | null;
}

export interface UserPage {
  items: UserSummary[];
  page: number;
  pageSize: number;
  total: number;
}

/** Users shown on one page of the screen. */
export const USERS_PAGE_SIZE = 20;

export interface UsersQuery {
  search: string;
  page: number;
}

/** Calls the API as the signed-in user: `request` from the session. */
export type Requester = <T>(path: string, options?: Omit<RequestOptions, "token">) => Promise<T>;

/** The users list, for the owner only (D-017). */
export function fetchUsers(query: UsersQuery, request: Requester): Promise<UserPage> {
  const params = new URLSearchParams({
    page: String(query.page),
    pageSize: String(USERS_PAGE_SIZE),
  });
  const search = query.search.trim();
  if (search !== "") params.set("q", search);
  return request<UserPage>(`/v1/access/users?${params.toString()}`);
}

/** Grants a role by email; the server registers the email if it is new. */
export function grantRole(email: string, role: Role, request: Requester): Promise<unknown> {
  return request("/v1/access/roles", { method: "PUT", body: { email, role } });
}

/** Revokes a role. The server refuses to revoke the last owner (409) with its own message. */
export function revokeRole(userId: string, role: Role, request: Requester): Promise<unknown> {
  return request(
    `/v1/access/users/${encodeURIComponent(userId)}/roles/${encodeURIComponent(role)}`,
    { method: "DELETE" },
  );
}
