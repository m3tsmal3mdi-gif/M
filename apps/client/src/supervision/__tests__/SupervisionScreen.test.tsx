import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import { ApiError } from "../../auth/api";
import { SessionProvider } from "../../auth/session";
import { SupervisionScreen, targetsOf } from "../SupervisionScreen";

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

const supervisor = { userId: "u1", email: "salem@example.org", name: "سالم أحمد" };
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

describe("SupervisionScreen (P04-03)", () => {
  beforeEach(() => {
    mockApiRequest.mockReset();
  });

  it("offers stages, years with their stage, and departments from the plan", () => {
    expect(targetsOf(plan, "stage")).toEqual([{ id: "st", name: "المرحلة الأولى" }]);
    expect(targetsOf(plan, "year")).toEqual([{ id: "y", name: "السنة الأولى (المرحلة الأولى)" }]);
    expect(targetsOf(plan, "department")).toEqual([{ id: "d", name: "الشريعة" }]);
  });

  it("adds a year to a supervisor's scope and shows it", async () => {
    let added = false;
    serve((_path, options) => {
      if (options.method === "PUT") {
        added = true;
        return { id: "sc1", supervisorId: "u1", kind: "year", targetId: "y" };
      }
      return {
        scopes: added ? [{ id: "sc1", supervisorId: "u1", kind: "year", targetId: "y" }] : [],
        supervisors: [supervisor],
      };
    });
    await renderWith(<SupervisionScreen />);
    expect(await screen.findByText("لم يُحدَّد نطاقه بعد")).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId("add-u1"));
    await fireEvent.press(screen.getByTestId("kind-year"));
    await fireEvent.press(screen.getByTestId("target-y"));
    expect(
      await screen.findByText("أُضيف «سنة: السنة الأولى (المرحلة الأولى)» إلى نطاق سالم أحمد."),
    ).toBeOnTheScreen();
    expect(mockApiRequest).toHaveBeenCalledWith(
      "/v1/supervision/scopes",
      expect.objectContaining({
        method: "PUT",
        body: { supervisorId: "u1", kind: "year", targetId: "y" },
      }),
    );
    await waitFor(() => {
      expect(screen.getByTestId("remove-sc1")).toBeOnTheScreen();
    });
  });

  it("removes a scope, and shows the server's message on failure", async () => {
    serve((_path, options) => {
      if (options.method === "DELETE") throw new ApiError(403, "FORBIDDEN", "ممنوع.");
      return {
        scopes: [{ id: "sc1", supervisorId: "u1", kind: "department", targetId: "d" }],
        supervisors: [supervisor],
      };
    });
    await renderWith(<SupervisionScreen />);
    expect(await screen.findByText("قسم: الشريعة")).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId("remove-sc1"));
    expect(await screen.findByRole("alert")).toHaveTextContent("ممنوع.");
  });

  it("asks for a supervisor first when there is none", async () => {
    serve(() => ({ scopes: [], supervisors: [] }));
    await renderWith(<SupervisionScreen />);
    expect(await screen.findByText("لا يوجد مشرفون")).toBeOnTheScreen();
  });
});
