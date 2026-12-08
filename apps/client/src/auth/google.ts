import { useIdTokenAuthRequest } from "expo-auth-session/providers/google";
import * as WebBrowser from "expo-web-browser";
import { useCallback } from "react";
import { Platform } from "react-native";

// Closes the Google pop-up on the web and hands its result back to the page that opened it.
WebBrowser.maybeCompleteAuthSession();

/**
 * Public OAuth client ids of the institute's Google clients, one per platform. Not secrets.
 * Empty until the owner creates them (Q-15).
 */
const clientIds = {
  webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ?? "",
  iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ?? "",
  androidClientId: process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID ?? "",
};

/** True when this platform has its Google client id. Sign-in cannot start without it. */
export const isGoogleConfigured =
  (Platform.OS === "ios"
    ? clientIds.iosClientId
    : Platform.OS === "android"
      ? clientIds.androidClientId
      : clientIds.webClientId) !== "";

export type GoogleResult =
  { type: "success"; idToken: string } | { type: "cancelled" } | { type: "error" };

/**
 * Opens Google's sign-in and resolves with the ID token. Only call it when
 * {@link isGoogleConfigured}: the underlying hook throws without a client id.
 */
export function useGoogleIdToken(): { ready: boolean; request: () => Promise<GoogleResult> } {
  const [authRequest, , promptAsync] = useIdTokenAuthRequest({
    ...clientIds,
    selectAccount: true,
    language: "ar",
  });

  const request = useCallback(async (): Promise<GoogleResult> => {
    const result = await promptAsync();
    if (result.type === "cancel" || result.type === "dismiss") return { type: "cancelled" };
    if (result.type !== "success") return { type: "error" };
    const idToken = result.params.id_token ?? result.authentication?.idToken;
    return typeof idToken === "string" && idToken !== ""
      ? { type: "success", idToken }
      : { type: "error" };
  }, [promptAsync]);

  return { ready: authRequest !== null, request };
}
