/** Where the iOS and Android apps keep the session token (token-storage.native.ts). */
export interface TokenStorage {
  read: () => Promise<string | null>;
  write: (token: string) => Promise<void>;
  clear: () => Promise<void>;
}

/**
 * Web: the session token lives only in an HttpOnly cookie that scripts cannot read, so there is
 * nothing to store here.
 */
export const tokenStorage: TokenStorage = {
  read: () => Promise.resolve(null),
  write: () => Promise.resolve(),
  clear: () => Promise.resolve(),
};
