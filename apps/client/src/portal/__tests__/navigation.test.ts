import { hrefOf, itemAt, navItemsFor } from "../navigation";

describe("portal navigation (T01-12)", () => {
  it("gives the owner the home page, the plan, assignments, users and registrations", () => {
    expect(navItemsFor("owner").map((item) => item.label)).toEqual([
      "الرئيسية",
      "الخطة الدراسية",
      "إسناد المقررات",
      "نطاقات الإشراف",
      "المستخدمون",
      "طلبات التسجيل",
    ]);
  });

  it.each([
    ["supervisor", ["home", "plan", "teaching"]],
    ["teacher", ["home", "courses", "plan"]],
    // The student has one page and a menu (12-12-2026).
    ["student", ["home"]],
  ] as const)("gives the %s its own items", (role, keys) => {
    expect(navItemsFor(role).map((item) => item.key)).toEqual(keys);
  });

  it("builds each item's address under the interface", () => {
    const [home, plan, , , users] = navItemsFor("owner");
    expect(home && hrefOf("owner", home)).toBe("/portal/owner");
    expect(plan && hrefOf("student", plan)).toBe("/portal/student/plan");
    expect(users && hrefOf("owner", users)).toBe("/portal/owner/users");
  });

  it("finds the open item from the path", () => {
    expect(itemAt("/portal/owner")?.key).toBe("home");
    expect(itemAt("/portal/teacher/plan")?.key).toBe("plan");
    expect(itemAt("/portal/owner/users/")?.key).toBe("users");
    expect(itemAt("/portal/owner/other")).toBeNull();
    expect(itemAt("/portal/owner/users/u1")).toBeNull();
    expect(itemAt("/")).toBeNull();
  });
});
