import { parseSession } from "../session";

const valid = {
  userId: "u1",
  role: "teacher",
  roles: ["teacher", "student"],
  expiresAt: "2027-01-01T00:00:00.000Z",
};

describe("parseSession (T01-12: the session answer is checked before signing in)", () => {
  it("accepts the session the API answers", () => {
    expect(parseSession(valid)).toEqual(valid);
  });

  it("reads the user's name only when it is a non-empty string", () => {
    expect(parseSession({ ...valid, name: "  عبد الله  " })?.name).toBe("عبد الله");
    expect(parseSession({ ...valid, name: "" })).not.toHaveProperty("name");
    expect(parseSession({ ...valid, name: 7 })).not.toHaveProperty("name");
  });

  it.each([
    ["no answer", undefined],
    ["null", null],
    ["a string", "signed-in"],
    ["an array", [valid]],
    ["no user id", { ...valid, userId: undefined }],
    ["an empty user id", { ...valid, userId: "" }],
    ["an unknown interface", { ...valid, role: "admin" }],
    ["no roles", { ...valid, roles: undefined }],
    ["an unknown role in the list", { ...valid, roles: ["teacher", "admin"] }],
    ["roles without the current interface", { ...valid, roles: ["student"] }],
    ["roles that are not a list", { ...valid, roles: "teacher" }],
    ["no expiry", { ...valid, expiresAt: undefined }],
    ["an expiry that is not a date", { ...valid, expiresAt: "tomorrow" }],
  ])("refuses %s", (_case, value) => {
    expect(parseSession(value)).toBeNull();
  });

  it("drops repeated roles", () => {
    expect(parseSession({ ...valid, roles: ["teacher", "teacher"] })?.roles).toEqual(["teacher"]);
  });
});
