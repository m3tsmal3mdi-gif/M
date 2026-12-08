import { ApiError, apiRequest, NetworkError } from "../api";

const respond = (status: number, body?: unknown) =>
  jest.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    text: () => Promise.resolve(body === undefined ? "" : JSON.stringify(body)),
  });

describe("apiRequest", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("sends JSON and the bearer token, and returns the JSON answer", async () => {
    const fetchMock = respond(200, { ok: true });
    globalThis.fetch = fetchMock;
    await expect(
      apiRequest("/v1/x", { method: "POST", body: { a: 1 }, token: "tok" }),
    ).resolves.toEqual({ ok: true });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/v1/x");
    expect(init.method).toBe("POST");
    expect(init.body).toBe('{"a":1}');
    expect(init.headers).toMatchObject({
      authorization: "Bearer tok",
      "content-type": "application/json",
    });
  });

  it("turns the unified error format into an ApiError with the server's Arabic message", async () => {
    globalThis.fetch = respond(403, {
      error: { code: "FORBIDDEN", message: "هذا الحساب غير مسجل في المعهد.", requestId: "r" },
    });
    const error = await apiRequest("/v1/x").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 403,
      code: "FORBIDDEN",
      message: "هذا الحساب غير مسجل في المعهد.",
    });
  });

  it("falls back to a general message when the answer is not in the unified format", async () => {
    globalThis.fetch = respond(502);
    await expect(apiRequest("/v1/x")).rejects.toMatchObject({ status: 502, code: "UNKNOWN" });
  });

  it("reports a missing connection as a NetworkError", async () => {
    globalThis.fetch = jest.fn().mockRejectedValue(new TypeError("Network request failed"));
    await expect(apiRequest("/v1/x")).rejects.toBeInstanceOf(NetworkError);
  });
});
