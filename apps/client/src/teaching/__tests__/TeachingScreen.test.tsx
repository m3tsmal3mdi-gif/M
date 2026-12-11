import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import { ApiError } from "../../auth/api";
import { SessionProvider } from "../../auth/session";
import { MyCoursesScreen } from "../MyCoursesScreen";
import { offeringsOf, TeachingScreen } from "../TeachingScreen";

jest.mock("expo-router", () => ({
  Redirect: () => null,
  useRouter: () => ({ replace: jest.fn() }),
}));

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

const entry = (id: string, position: number) => ({ id, position, note: null });
const plan = {
  stages: [
    {
      ...entry("st", 0),
      name: "المرحلة الأولى",
      years: [
        {
          ...entry("y", 0),
          name: "السنة الأولى",
          terms: [
            {
              ...entry("t", 0),
              name: "الفصل الأول",
              offerings: [
                { ...entry("o2", 1), subjectId: "s2" },
                { ...entry("o1", 0), subjectId: "s1" },
              ],
            },
          ],
        },
      ],
    },
  ],
  departments: [
    {
      ...entry("d", 0),
      name: "الشريعة",
      subjects: [
        { ...entry("s1", 0), name: "الفقه", departmentId: "d", books: [] },
        { ...entry("s2", 1), name: "التفسير", departmentId: "d", books: [] },
      ],
    },
  ],
};

const teacher = { userId: "u1", email: "salem@example.org", name: "سالم أحمد" };
const session = (role: string) => ({ userId: "me", role, roles: [role], expiresAt: "2027-01-01" });

type Handler = (path: string, options: { method?: string; body?: unknown }) => unknown;
function serve(handler: Handler, role = "owner") {
  mockApiRequest.mockImplementation(
    (path: string, options: { method?: string; body?: unknown } = {}) => {
      if (path === "/v1/identity/session") return Promise.resolve(session(role));
      if (path === "/v1/academic/plan") return Promise.resolve(plan);
      return new Promise((resolve) => {
        resolve(handler(path, options));
      });
    },
  );
}

const renderWith = async (node: React.ReactElement) => {
  await render(<SessionProvider>{node}</SessionProvider>);
};

describe("TeachingScreen (P04-02)", () => {
  beforeEach(() => {
    mockApiRequest.mockReset();
  });

  it("lists the offered subjects in the plan's order", () => {
    expect(offeringsOf(plan).map((row) => [row.subject, row.place])).toEqual([
      ["الفقه", "المرحلة الأولى · السنة الأولى · الفصل الأول"],
      ["التفسير", "المرحلة الأولى · السنة الأولى · الفصل الأول"],
    ]);
  });

  it("assigns a teacher from the sheet and shows them on the subject", async () => {
    let assigned = false;
    serve((_path, options) => {
      if (options.method === "PUT") {
        assigned = true;
        return undefined;
      }
      return {
        assignments: assigned ? [{ offeringId: "o1", teacherId: "u1" }] : [],
        teachers: [teacher],
        offeringIds: null,
      };
    });
    await renderWith(<TeachingScreen />);
    expect(await screen.findByText("الفقه")).toBeOnTheScreen();
    expect(screen.getAllByText("لم يُسند لمعلم بعد")).toHaveLength(2);
    await fireEvent.press(screen.getByTestId("assign-o1"));
    await fireEvent.press(screen.getByTestId("pick-u1"));
    expect(await screen.findByText("أُسندت «الفقه» إلى سالم أحمد.")).toBeOnTheScreen();
    expect(mockApiRequest).toHaveBeenCalledWith(
      "/v1/teaching/assignments",
      expect.objectContaining({ method: "PUT", body: { offeringId: "o1", teacherId: "u1" } }),
    );
    await waitFor(() => {
      expect(screen.getByTestId("unassign-o1-u1")).toBeOnTheScreen();
    });
  });

  it("unassigns, and shows the server's message when a call fails", async () => {
    serve((_path, options) => {
      if (options.method === "DELETE") throw new ApiError(403, "FORBIDDEN", "ممنوع.");
      return {
        assignments: [{ offeringId: "o1", teacherId: "u1" }],
        teachers: [teacher],
        offeringIds: null,
      };
    });
    await renderWith(<TeachingScreen />);
    await fireEvent.press(await screen.findByTestId("unassign-o1-u1"));
    expect(await screen.findByRole("alert")).toHaveTextContent("ممنوع.");
    expect(mockApiRequest).toHaveBeenCalledWith(
      "/v1/teaching/assignments/o1/u1",
      expect.objectContaining({ method: "DELETE" }),
    );
  });

  it("says so when nobody holds the teacher role", async () => {
    serve(() => ({ assignments: [], teachers: [], offeringIds: null }));
    await renderWith(<TeachingScreen />);
    await fireEvent.press(await screen.findByTestId("assign-o1"));
    expect(
      screen.getByText("لا يوجد مستخدم بدور المعلم. امنح الدور من صفحة المستخدمين أولاً."),
    ).toBeOnTheScreen();
  });
});

describe("TeachingScreen for a supervisor (P04-03)", () => {
  beforeEach(() => {
    mockApiRequest.mockReset();
  });

  it("shows only the offerings of the supervisor's scope", async () => {
    serve(() => ({ assignments: [], teachers: [teacher], offeringIds: ["o2"] }), "supervisor");
    await renderWith(<TeachingScreen />);
    expect(await screen.findByText("التفسير")).toBeOnTheScreen();
    expect(screen.queryByText("الفقه")).toBeNull();
  });

  it("says the scope is not set yet when it covers nothing", async () => {
    serve(() => ({ assignments: [], teachers: [teacher], offeringIds: [] }), "supervisor");
    await renderWith(<TeachingScreen />);
    expect(await screen.findByText("لا مواد في نطاقك")).toBeOnTheScreen();
  });
});

describe("MyCoursesScreen (P04-02)", () => {
  beforeEach(() => {
    mockApiRequest.mockReset();
  });

  it("lists the teacher's own subjects", async () => {
    serve(
      () => [
        {
          offeringId: "o1",
          subjectName: "الفقه",
          termName: "الفصل الأول",
          yearName: "السنة الأولى",
          stageName: "المرحلة الأولى",
        },
      ],
      "teacher",
    );
    await renderWith(<MyCoursesScreen />);
    expect(await screen.findByText("الفقه")).toBeOnTheScreen();
    expect(screen.getByText("عدد المقررات: 1")).toBeOnTheScreen();
    expect(mockApiRequest).toHaveBeenCalledWith("/v1/teaching/mine", expect.anything());
  });

  it("shows the empty state before any assignment", async () => {
    serve(() => [], "teacher");
    await renderWith(<MyCoursesScreen />);
    expect(await screen.findByText("لا توجد مقررات")).toBeOnTheScreen();
  });
});
