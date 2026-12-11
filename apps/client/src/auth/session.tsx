import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from "react";
import { Platform } from "react-native";

import { apiRequest, ApiError, type RequestOptions } from "./api";
import { isRole, type Role } from "./roles";
import { tokenStorage } from "./token-storage";

/** The session as the API describes it (GET /v1/identity/session). */
export interface Session {
  userId: string;
  /** The interface the user signed in to. */
  role: Role;
  roles: Role[];
  expiresAt: string;
  /**
   * The user's name, shown in the portal header. The API does not send it yet (reported to the
   * manager in T01-12); it is read only when the answer carries a non-empty `name` string.
   */
  name?: string;
}

export type SessionState =
  | { status: "checking" }
  | { status: "signed-out" }
  | { status: "signed-in"; session: Session }
  /** The API answered the session check with something that is not a session (T01-12). */
  | { status: "failed" };

interface SessionContextValue {
  state: SessionState;
  /** Exchanges a Google ID token for a session in the chosen interface. Throws on refusal. */
  signIn: (idToken: string, role: Role) => Promise<Session>;
  /** Email and password, for students who registered that way (D-027). Throws on refusal. */
  signInWithPassword: (email: string, password: string, role: Role) => Promise<Session>;
  signOut: () => Promise<void>;
  /** Asks the API for the current session again, after a failed check. */
  recheck: () => void;
  /** Calls the API as the signed-in user (bearer token on iOS and Android, cookie on web). */
  request: <T>(path: string, options?: Omit<RequestOptions, "token">) => Promise<T>;
  /** Reads from the API as the signed-in user. */
  get: <T>(path: string) => Promise<T>;
}

/** The API answered with a body that is not a valid session. Never treated as signed in. */
export class InvalidSessionError extends Error {
  constructor() {
    super("The API answered with an invalid session");
    this.name = "InvalidSessionError";
  }
}

/**
 * Checks the shape of a session answered by the API before the user counts as signed in: a
 * user id, the interface signed in to, the user's roles (which include that interface) and an
 * expiry date. Returns null for anything else.
 */
export function parseSession(value: unknown): Session | null {
  if (typeof value !== "object" || value === null) return null;
  const { userId, role, roles, expiresAt, name } = value as Record<string, unknown>;
  if (typeof userId !== "string" || userId === "") return null;
  if (!isRole(role)) return null;
  if (!Array.isArray(roles) || !roles.every(isRole) || !roles.includes(role)) return null;
  if (typeof expiresAt !== "string" || Number.isNaN(Date.parse(expiresAt))) return null;
  const session: Session = { userId, role, roles: [...new Set(roles)], expiresAt };
  if (typeof name === "string" && name.trim() !== "") session.name = name.trim();
  return session;
}

function requireSession(value: unknown): Session {
  const session = parseSession(value);
  if (session === null) throw new InvalidSessionError();
  return session;
}

const SessionContext = createContext<SessionContextValue | null>(null);

const platform = Platform.OS === "web" ? "web" : "native";

/** Holds the current session for the whole application. The server stays the authority. */
export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SessionState>({ status: "checking" });
  const [token, setToken] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    // Ignores answers that arrive after the provider is gone.
    const lifecycle = { active: true };
    void (async () => {
      const stored = await tokenStorage.read().catch(() => null);
      // On iOS and Android, no stored token means no session; on the web the cookie decides.
      if (platform === "native" && stored === null) {
        if (lifecycle.active) setState({ status: "signed-out" });
        return;
      }
      try {
        const session = requireSession(
          await apiRequest<unknown>("/v1/identity/session", { token: stored }),
        );
        if (!lifecycle.active) return;
        setToken(stored);
        setState({ status: "signed-in", session });
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) await tokenStorage.clear();
        if (!lifecycle.active) return;
        setState(
          error instanceof InvalidSessionError ? { status: "failed" } : { status: "signed-out" },
        );
      }
    })();
    return () => {
      lifecycle.active = false;
    };
  }, [attempt]);

  const recheck = useCallback(() => {
    setState({ status: "checking" });
    setAttempt((value) => value + 1);
  }, []);

  /** Stores the session the API issued after a sign-in, Google or password alike. */
  const accept = useCallback(async (result: { session?: unknown; token?: unknown } | undefined) => {
    const session = requireSession(result?.session);
    const issued = result?.token;
    if (issued !== undefined && (typeof issued !== "string" || issued === "")) {
      throw new InvalidSessionError();
    }
    if (issued !== undefined) {
      await tokenStorage.write(issued);
      setToken(issued);
    }
    setState({ status: "signed-in", session });
    return session;
  }, []);

  const signIn = useCallback(
    async (idToken: string, role: Role) =>
      accept(
        await apiRequest<{ session?: unknown; token?: unknown } | undefined>(
          "/v1/identity/sign-in",
          { method: "POST", body: { idToken, role, platform } },
        ),
      ),
    [accept],
  );

  const signInWithPassword = useCallback(
    async (email: string, password: string, role: Role) =>
      accept(
        await apiRequest<{ session?: unknown; token?: unknown } | undefined>(
          "/v1/identity/sign-in/password",
          { method: "POST", body: { email, password, role, platform } },
        ),
      ),
    [accept],
  );

  const signOut = useCallback(async () => {
    try {
      await apiRequest("/v1/identity/sign-out", { method: "POST", token });
    } catch (error) {
      // An already-ended session is signed out anyway; other failures are reported.
      if (!(error instanceof ApiError && error.status === 401)) throw error;
    }
    await tokenStorage.clear();
    setToken(null);
    setState({ status: "signed-out" });
  }, [token]);

  const request = useCallback(
    <T,>(path: string, options: Omit<RequestOptions, "token"> = {}) =>
      apiRequest<T>(path, { ...options, token }),
    [token],
  );
  const get = useCallback(<T,>(path: string) => request<T>(path), [request]);

  return (
    <SessionContext.Provider
      value={{ state, signIn, signInWithPassword, signOut, recheck, request, get }}
    >
      {children}
    </SessionContext.Provider>
  );
}

export function useSession(): SessionContextValue {
  const value = useContext(SessionContext);
  if (value === null) throw new Error("useSession must be used inside SessionProvider");
  return value;
}
