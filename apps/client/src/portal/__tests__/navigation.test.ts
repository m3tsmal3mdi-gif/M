import { hrefOf, itemAt, navItemsFor } from "../navigation";

describe("portal navigation (T01-12)", () => {
  it("gives the owner the home page, the study plan, the users and the registrations", () => {
    expect(navItemsFor("owner").map((item) => item.label)).toEqual([
      "الرئيسية",
      "الخطة الدراسية",
      "المستخدمون",
      "طلبات التسجيل",
    ]);
  });

  it.each(["supervisor", "teacher", "student"] as const)(
    "gives the %s the home page and the study plan only",
    (role) => {
      expect(navItemsFor(role).map((item) => item.key)).toEqual(["home", "plan"]);
    },
  );

  it("builds each item's address under the interface", () => {
    const [home, plan, users] = navItemsFor("owner");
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
