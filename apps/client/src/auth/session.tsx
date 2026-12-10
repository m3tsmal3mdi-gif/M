import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from "react";
import { Platform } from "react-native";

import { apiRequest, ApiError } from "./api";
import type { Role } from "./roles";
import { tokenStorage } from "./token-storage";

/** The session as the API describes it (GET /v1/identity/session). */
export interface Session {
  userId: string;
  /** The interface the user signed in to. */
  role: Role;
  roles: Role[];
  expiresAt: string;
}

export type SessionState =
  { status: "checking" } | { status: "signed-out" } | { status: "signed-in"; session: Session };

interface SessionContextValue {
  state: SessionState;
  /** Exchanges a Google ID token for a session in the chosen interface. Throws on refusal. */
  signIn: (idToken: string, role: Role) => Promise<Session>;
  signOut: () => Promise<void>;
  /**
   * Session token of the iOS and Android apps, for the API calls of signed-in screens. Always
   * null on the web, where the HttpOnly cookie carries the session.
   */
  token: string | null;
}

const SessionContext = createContext<SessionContextValue | null>(null);

const platform = Platform.OS === "web" ? "web" : "native";

/** Holds the current session for the whole application. The server stays the authority. */
export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SessionState>({ status: "checking" });
  const [token, setToken] = useState<string | null>(null);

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
        const session = await apiRequest<Session>("/v1/identity/session", { token: stored });
        if (!lifecycle.active) return;
        setToken(stored);
        setState({ status: "signed-in", session });
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) await tokenStorage.clear();
        if (lifecycle.active) setState({ status: "signed-out" });
      }
    })();
    return () => {
      lifecycle.active = false;
    };
  }, []);

  const signIn = useCallback(async (idToken: string, role: Role) => {
    const result = await apiRequest<{ session: Session; token?: string }>("/v1/identity/sign-in", {
      method: "POST",
      body: { idToken, role, platform },
    });
    if (result.token !== undefined) {
      await tokenStorage.write(result.token);
      setToken(result.token);
    }
    setState({ status: "signed-in", session: result.session });
    return result.session;
  }, []);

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

  return (
    <SessionContext.Provider value={{ state, signIn, signOut, token }}>
      {children}
    </SessionContext.Provider>
  );
}

export function useSession(): SessionContextValue {
  const value = useContext(SessionContext);
  if (value === null) throw new Error("useSession must be used inside SessionProvider");
  return value;
}
