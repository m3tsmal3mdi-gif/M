import type { Requester } from "../users/users-api";

export type ScopeKind = "stage" | "year" | "department";

/** Part of a supervisor's scope (D-031). */
export interface Scope {
  id: string;
  supervisorId: string;
  kind: ScopeKind;
  targetId: string;
}

export interface Supervisor {
  userId: string;
  email: string;
  name: string | null;
}

export interface ScopesOverview {
  scopes: Scope[];
  supervisors: Supervisor[];
}

export function fetchScopes(request: Requester): Promise<ScopesOverview> {
  return request<ScopesOverview>("/v1/supervision/scopes");
}

export function addScope(
  input: { supervisorId: string; kind: ScopeKind; targetId: string },
  request: Requester,
): Promise<unknown> {
  return request("/v1/supervision/scopes", { method: "PUT", body: input });
}

export function removeScope(id: string, request: Requester): Promise<unknown> {
  return request(`/v1/supervision/scopes/${encodeURIComponent(id)}`, { method: "DELETE" });
}

/** The signed-in supervisor's own scope. */
export function fetchMyScope(request: Requester): Promise<Scope[]> {
  return request<Scope[]>("/v1/supervision/mine");
}
