import { fireEvent, render, screen, within } from "@testing-library/react-native";

import { SessionProvider } from "../../auth/session";
import { PortalLayout } from "../../portal/PortalLayout";
import { planWithin, RoleHome } from "../RoleHome";

const mockPush = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ navigate: jest.fn(), replace: jest.fn(), push: mockPush }),
  usePathname: () => "/portal/owner",
  Redirect: () => null,
}));

jest.mock("../../theme/layout", () => {
  const actual = jest.requireActual<typeof import("../../theme/layout")>("../../theme/layout");
  return { ...actual, useDeviceClass: () => "phone" };
});

jest.mock("../../auth/token-storage", () => ({
  tokenStorage: {
    read: jest.fn().mockResolvedValue("stored-token"),
    write: jest.fn().mockResolvedValue(undefined),
    clear: jest.fn().mockResolvedValue(undefined),
  },
}));

const mockApiRequest = jest.fn();
jest.mock("../../auth/api", () => {
  const actual = jest.requireActual<typeof import("../../auth/api")>("../../auth/api");
  return { ...actual, apiRequest: (...args: unknown[]) => mockApiRequest(...args) as unknown };
});

const plan = {
  stages: [
    {
      id: "s1",
      name: "مرحلة أ",
      position: 0,
      note: null,
      years: [
        {
          id: "y1",
          stageId: "s1",
          name: "سنة أ",
          position: 0,
          note: null,
          terms: [
            {
              id: "t1",
              yearId: "y1",
              name: "فصل أ",
              position: 0,
              note: null,
              offerings: [{ id: "o1", termId: "t1", subjectId: "m1", position: 0, note: null }],
            },
          ],
        },
      ],
    },
    { id: "s2", name: "مرحلة ب", position: 1, note: null, years: [] },
  ],
  departments: [
    {
      id: "d1",
      name: "قسم أ",
      position: 0,
      note: null,
      subjects: [
        { id: "m1", departmentId: "d1", name: "مادة أ", position: 0, note: null, books: [] },
        { id: "m2", departmentId: "d1", name: "مادة ب", position: 1, note: null, books: [] },
      ],
    },
  ],
};

type HomeRole = "teacher" | "supervisor" | "owner";

function answer(role: HomeRole, planAnswer: unknown = plan) {
  mockApiRequest.mockImplementation((path: string) => {
    if (path === "/v1/identity/session") {
      return Promise.resolve({
        userId: "u1",
        role,
        roles: [role],
        expiresAt: "2027-01-01T00:00:00.000Z",
        name: "اسم تجريبي",
      });
    }
    if (path === "/v1/academic/plan") return Promise.resolve(planAnswer);
    if (path === "/v1/supervision/mine") {
      return Promise.resolve([{ id: "sc", supervisorId: "u1", kind: "stage", targetId: "s1" }]);
    }
    if (path === "/v1/teaching/mine")
      return Promise.resolve([{ offeringId: "o1" }, { offeringId: "o2" }]);
    return Promise.reject(new Error(`unexpected ${path}`));
  });
}

async function renderHome(role: HomeRole, planAnswer?: unknown) {
  answer(role, planAnswer);
  await render(
    <SessionProvider>
      <PortalLayout role={role}>
        <RoleHome role={role} />
      </PortalLayout>
    </SessionProvider>,
  );
  await screen.findByTestId("role-banner");
}

describe("RoleHome (P04-01)", () => {
  beforeEach(() => {
    mockApiRequest.mockReset();
    mockPush.mockReset();
  });

  it("shows the owner's counts from the plan, «—» for the rest, and the central departments", async () => {
    await renderHome("owner");
    expect(screen.getByText("مرحباً بعودتك، اسم تجريبي")).toBeTruthy();
    expect(within(screen.getByTestId("role-banner")).getByText("واجهة المالك")).toBeTruthy();
    expect(screen.getByText("نظرة شاملة على إدارة المعهد ومتابعة أعماله")).toBeTruthy();
    expect(await within(screen.getByTestId("stat-subjects")).findByText("2")).toBeTruthy();
    for (const key of ["students", "teachers", "supervisors"]) {
      expect(within(screen.getByTestId(`stat-${key}`)).getByText("—")).toBeTruthy();
    }
    expect(screen.getByText("الإدارات المركزية")).toBeTruthy();
    expect(screen.getByText("الطلاب، المدرسون، المشرفون، الحسابات والصلاحيات")).toBeTruthy();
  });

  it("limits the plan to a supervisor's scope (P04-03)", () => {
    const scope = (kind: "stage" | "year" | "department", targetId: string) => ({
      id: kind,
      supervisorId: "u1",
      kind,
      targetId,
    });
    const byStage = planWithin(plan, [scope("stage", "s1")]);
    expect(byStage.stages.map((stage) => stage.id)).toEqual(["s1"]);
    expect(byStage.departments.flatMap((d) => d.subjects.map((m) => m.id))).toEqual(["m1"]);
    const byDepartment = planWithin(plan, [scope("department", "d1")]);
    expect(byDepartment.departments.flatMap((d) => d.subjects.map((m) => m.id))).toEqual([
      "m1",
      "m2",
    ]);
    const none = planWithin(plan, []);
    expect(none.stages).toEqual([]);
    expect(none.departments).toEqual([]);
  });

  it("counts the teacher's own subjects and opens them (P04-02)", async () => {
    await renderHome("teacher");
    expect(await within(screen.getByTestId("stat-courses")).findByText("2")).toBeTruthy();
    expect(within(screen.getByTestId("stat-students")).getByText("—")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("section-courses"));
    expect(mockPush).toHaveBeenCalledWith("/portal/teacher/courses");
  });

  it("leads the owner to the users and the plan pages", async () => {
    await renderHome("owner");
    await fireEvent.press(screen.getByTestId("section-users"));
    expect(mockPush).toHaveBeenCalledWith("/portal/owner/users");
    await fireEvent.press(screen.getByTestId("section-academic"));
    expect(mockPush).toHaveBeenCalledWith("/portal/owner/plan");
  });

  it("says «لا توجد بيانات» for a section not built yet, without leaving the page", async () => {
    await renderHome("owner");
    await fireEvent.press(screen.getByTestId("section-reports"));
    expect(mockPush).not.toHaveBeenCalled();
    expect(screen.getAllByText("التقارير والإحصائيات").length).toBe(2);
    expect(screen.getByText("لا توجد بيانات")).toBeTruthy();
  });

  it("shows the supervisor's terms and subjects within their scope, and the sections", async () => {
    // Scope: stage s1, whose one term offers one of the plan's two subjects (D-031).
    await renderHome("supervisor");
    expect(await within(screen.getByTestId("stat-terms")).findByText("1")).toBeTruthy();
    expect(within(screen.getByTestId("stat-subjects")).getByText("1")).toBeTruthy();
    expect(within(screen.getByTestId("stat-students")).getByText("—")).toBeTruthy();
    expect(screen.getByText("إدارة الطلاب")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("section-academic"));
    expect(mockPush).toHaveBeenCalledWith("/portal/supervisor/plan");
  });

  it("invents nothing for the teacher: «—» for what is not in, and the profile shows the session", async () => {
    await renderHome("teacher");
    for (const key of ["students", "activities"]) {
      expect(within(screen.getByTestId(`stat-${key}`)).getByText("—")).toBeTruthy();
    }
    expect(
      screen.getByText("هنا يمكنك متابعة مقرراتك وطلابك وإدارة مهامك التعليمية بكل يسر واحترافية."),
    ).toBeTruthy();
    await fireEvent.press(screen.getByTestId("section-profile"));
    const profile = screen.getByTestId("role-profile");
    expect(within(profile).getByText("اسم تجريبي")).toBeTruthy();
    expect(within(profile).getAllByText("المعلم").length).toBe(2);
  });

  it("counts an empty plan as 0, not as missing", async () => {
    await renderHome("owner", { stages: [], departments: [] });
    expect(await within(screen.getByTestId("stat-subjects")).findByText("0")).toBeTruthy();
    expect(within(screen.getByTestId("stat-students")).getByText("—")).toBeTruthy();
  });
});
