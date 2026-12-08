import { LOCAL_API_URL, parseApiUrl } from "../api";

describe("parseApiUrl", () => {
  it("falls back to the local API server when the variable is unset or blank", () => {
    expect(parseApiUrl(undefined)).toBe(LOCAL_API_URL);
    expect(parseApiUrl("")).toBe(LOCAL_API_URL);
    expect(parseApiUrl("   ")).toBe(LOCAL_API_URL);
  });

  it("keeps a valid https or http URL and drops trailing slashes", () => {
    expect(parseApiUrl("https://api.example.org")).toBe("https://api.example.org");
    expect(parseApiUrl(" https://api.example.org/ ")).toBe("https://api.example.org");
    expect(parseApiUrl("http://192.168.1.20:3000//")).toBe("http://192.168.1.20:3000");
  });

  it("rejects values that are not usable as a base URL", () => {
    expect(() => parseApiUrl("api.example.org")).toThrow("EXPO_PUBLIC_API_URL");
    expect(() => parseApiUrl("ftp://api.example.org")).toThrow("EXPO_PUBLIC_API_URL");
    expect(() => parseApiUrl("https://api.example.org/?a=1")).toThrow("EXPO_PUBLIC_API_URL");
  });
});
