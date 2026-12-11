import { Platform } from "react-native";

/**
 * Address of the API. Empty means the same site as the web page, as in the preview, where
 * Cloudflare forwards /v1 to the server (T01-06). Set EXPO_PUBLIC_API_URL for local development
 * (http://localhost:3000) and for the iOS and Android apps.
 */
export const apiBaseUrl = (process.env.EXPO_PUBLIC_API_URL ?? "").replace(/\/+$/, "");

/** An error answered by the API, in its unified format (apps/api/README.md). */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/** The API could not be reached: no connection, or the server did not answer. */
export class NetworkError extends Error {
  constructor(cause: unknown) {
    super("Network request failed", { cause });
    this.name = "NetworkError";
  }
}

const fallbackMessage = "حدث خطأ غير متوقع. حاول مرة أخرى لاحقاً.";

export interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  body?: unknown;
  /** Session token of the iOS and Android apps. The web client relies on its HttpOnly cookie. */
  token?: string | null;
}

/** Calls the API and returns its JSON body, or undefined for an empty answer. */
export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = { accept: "application/json" };
  if (options.body !== undefined) headers["content-type"] = "application/json";
  if (options.token) headers.authorization = `Bearer ${options.token}`;

  let response: Response;
  try {
    response = await fetch(`${apiBaseUrl}${path}`, {
      method: options.method ?? "GET",
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      // The web session cookie is sent to the API, also when it is on another origin.
      credentials: Platform.OS === "web" ? "include" : "omit",
    });
  } catch (error) {
    throw new NetworkError(error);
  }

  const text = await response.text();
  const body: unknown = text === "" ? undefined : safeParse(text);
  if (!response.ok) {
    const error = (body as { error?: { code?: unknown; message?: unknown } } | undefined)?.error;
    throw new ApiError(
      response.status,
      typeof error?.code === "string" ? error.code : "UNKNOWN",
      typeof error?.message === "string" ? error.message : fallbackMessage,
    );
  }
  return body as T;
}

function safeParse(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}
