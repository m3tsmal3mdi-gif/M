import { fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";

import { ApiError, NetworkError } from "../../auth/api";
import { SessionProvider } from "../../auth/session";
import { PortalLayout } from "../../portal/PortalLayout";
import { StudentHome } from "../StudentHome";

jest.mock("expo-router", () => ({
  useRouter: () => ({ navigate: jest.fn(), replace: jest.fn(), push: jest.fn() }),
  usePathname: () => "/portal/student",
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

const session = {
  userId: "u1",
  role: "student",
  roles: ["student"],
  expiresAt: "2027-01-01T00:00:00.000Z",
  name: "اسم تجريبي",
};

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

function answer(planAnswer: unknown) {
  mockApiRequest.mockImplementation((path: string) => {
    if (path === "/v1/identity/session") return Promise.resolve(session);
    if (path === "/v1/academic/plan") {
      return planAnswer instanceof Error ? Promise.reject(planAnswer) : Promise.resolve(planAnswer);
    }
    return Promise.reject(new Error(`unexpected ${path}`));
  });
}

async function renderHome() {
  await render(
    <SessionProvider>
      <PortalLayout role="student">
        <StudentHome />
      </PortalLayout>
    </SessionProvider>,
  );
}

describe("StudentHome (P03-01)", () => {
  beforeEach(() => {
    mockApiRequest.mockReset();
  });

  it("shows the stages of the plan entered in the system, with the user's token", async () => {
    answer(plan);
    await renderHome();
    const journey = await screen.findByTestId("student-journey");
    expect(within(journey).getByText("مرحلة أ")).toBeTruthy();
    expect(within(journey).getByText("مرحلة ب")).toBeTruthy();
    expect(screen.getByText("1 سنة · 1 فصل · 1 مادة")).toBeTruthy();
    expect(mockApiRequest).toHaveBeenCalledWith("/v1/academic/plan", { token: "stored-token" });
  });

  it("opens a stage: its offered subjects by department, then its plan", async () => {
    answer(plan);
    await renderHome();
    await fireEvent.press(await screen.findByLabelText("عرض التفاصيل: مرحلة أ"));
    expect(screen.getByText("قسم أ")).toBeTruthy();
    expect(screen.getByText("مادة أ")).toBeTruthy();
    // Not offered in this stage.
    expect(screen.queryByText("مادة ب")).toBeNull();
    await fireEvent.press(screen.getByRole("tab", { name: "الخطة الدراسية" }));
    expect(screen.getByText("سنة أ")).toBeTruthy();
    expect(screen.getByText("فصل أ")).toBeTruthy();
  });

  it("invents nothing: no tasks and an empty journey without a plan", async () => {
    answer({ stages: [], departments: [] });
    await renderHome();
    const journey = await screen.findByTestId("student-journey");
    expect(within(journey).getByText("لا توجد بيانات")).toBeTruthy();
    expect(within(screen.getByTestId("student-tasks")).getByText("لا توجد بيانات")).toBeTruthy();
  });

  it("has no navigation bar, no header sign-out and no quick access", async () => {
    answer(plan);
    await renderHome();
    await screen.findByTestId("student-journey");
    expect(screen.queryByTestId(/^portal-nav-/)).toBeNull();
    expect(screen.queryByText("تسجيل الخروج")).toBeNull();
    expect(screen.queryByText("الوصول السريع")).toBeNull();
  });

  it("opens the menu beside the name: profile with sign-out, then modules without data", async () => {
    answer(plan);
    await renderHome();
    await fireEvent.press(await screen.findByTestId("student-menu-button"));
    const menu = screen.getByTestId("student-menu");
    for (const title of [
      "الملف الشخصي",
      "الحضور والغياب",
      "التقييمات والاختبارات",
      "الإعلانات والتنبيهات",
    ]) {
      expect(within(menu).getByText(title)).toBeTruthy();
    }
    expect(within(menu).queryByText("القرآن الكريم")).toBeNull();
    await fireEvent.press(screen.getByTestId("menu-profile"));
    const profile = screen.getByTestId("student-profile");
    expect(within(profile).getByText("اسم تجريبي")).toBeTruthy();
    expect(screen.getByTestId("student-sign-out")).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("إغلاق"));
    await fireEvent.press(screen.getByTestId("student-menu-button"));
    await fireEvent.press(screen.getByTestId("menu-attendance"));
    expect(screen.getAllByText("لا توجد بيانات").length).toBeGreaterThan(0);
  });

  it("signs out from the profile", async () => {
    answer(plan);
    await renderHome();
    await fireEvent.press(await screen.findByTestId("student-menu-button"));
    await fireEvent.press(screen.getByTestId("menu-profile"));
    mockApiRequest.mockResolvedValueOnce(undefined);
    await fireEvent.press(screen.getByTestId("student-sign-out"));
    await waitFor(() => {
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/v1/identity/sign-out",
        expect.objectContaining({ method: "POST" }),
      );
    });
  });

  it("offers a retry when the plan cannot be read, offline or malformed", async () => {
    answer(new NetworkError(new Error("down")));
    await renderHome();
    expect(await screen.findByText("لا يوجد اتصال")).toBeTruthy();
    answer({ html: true });
    await fireEvent.press(screen.getByText("المحاولة مرة أخرى"));
    expect(await screen.findByText("حدث خطأ")).toBeTruthy();
    answer(plan);
    await fireEvent.press(screen.getByText("المحاولة مرة أخرى"));
    expect(await screen.findByTestId("student-journey")).toBeTruthy();
  });

  it("asks for the session again when the plan answers 401", async () => {
    let sessionAnswers = 0;
    mockApiRequest.mockImplementation((path: string) => {
      if (path === "/v1/identity/session") {
        sessionAnswers += 1;
        return sessionAnswers === 1
          ? Promise.resolve(session)
          : Promise.reject(new ApiError(401, "unauthorized", "انتهت الجلسة"));
      }
      return Promise.reject(new ApiError(401, "unauthorized", "انتهت الجلسة"));
    });
    await renderHome();
    await waitFor(() => {
      expect(sessionAnswers).toBe(2);
    });
  });
});
