import * as SecureStore from "expo-secure-store";

import type { TokenStorage } from "./token-storage";

const KEY = "almanarah.session";

/**
 * iOS and Android: the session token is kept in the device's secure storage (Keychain and
 * Keystore), never in plain storage (article 44).
 */
export const tokenStorage: TokenStorage = {
  read: () => SecureStore.getItemAsync(KEY),
  write: (token) => SecureStore.setItemAsync(KEY, token),
  clear: () => SecureStore.deleteItemAsync(KEY),
};
