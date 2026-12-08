/**
 * Base URL of the API server (apps/api), without the version prefix: requests go to
 * `${apiUrl}/v1/...`.
 *
 * Read from EXPO_PUBLIC_API_URL, which Expo inlines at build time. It is public by design:
 * it is visible to anyone who opens the app, so it must never carry a secret. When it is
 * unset (local development), the local API server from apps/api/.env.example is used.
 */
export const LOCAL_API_URL = "http://localhost:3000";

export function parseApiUrl(value: string | undefined): string {
  const trimmed = value?.trim();
  if (trimmed === undefined || trimmed === "") {
    return LOCAL_API_URL;
  }

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    throw new Error("EXPO_PUBLIC_API_URL: not a valid URL.");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error("EXPO_PUBLIC_API_URL: must start with https:// or http://.");
  }
  if (url.search !== "" || url.hash !== "") {
    throw new Error("EXPO_PUBLIC_API_URL: must not contain a query or a fragment.");
  }
  return trimmed.replace(/\/+$/, "");
}

// Dot access on process.env is required: Expo only inlines EXPO_PUBLIC_* written this way.
export const apiUrl = parseApiUrl(process.env.EXPO_PUBLIC_API_URL);
