import { act, fireEvent, render, screen, within } from "@testing-library/react-native";

import { ApiError, NetworkError } from "../../auth/api";
import { SessionProvider } from "../../auth/session";
import { formatDate } from "../users-texts";
import { UsersScreen } from "../UsersScreen";

const mockReplace = jest.fn();
jest.mock("expo-router", () => ({
  Redirect: ({ href }: { href: string }) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Text } = require("react-native") as typeof import("react-native");
    return <Text>{`redirect:${href}`}</Text>;
  },
  useRouter: () => ({ replace: mockReplace }),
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

const ownerSession = { userId: "u0", role: "owner", roles: ["owner"], expiresAt: "2027-01-01" };

const teacher = {
  userId: "u1",
  email: "teacher@example.org",
  name: "سالم الأحمد",
  roles: ["teacher", "student"],
  lastSignInAt: "2026-12-09T08:30:00.000Z",
};
const newcomer = {
  userId: "u2",
  email: "new@example.org",
  name: null,
  roles: [],
  lastSignInAt: null,
};

const pageOf = (items: unknown[], total = items.length, page = 1) => ({
  items,
  page,
  pageSize: 20,
  total,
});

type Handler = (path: string, options: { method?: string; body?: unknown }) => unknown;

/** Answers the session request, then hands every other call to the given handler. */
function serve(handler: Handler, session: unknown = ownerSession) {
  mockApiRequest.mockImplementation(
    (path: string, options: { method?: string; body?: unknown } = {}) => {
      if (path === "/v1/identity/session") return Promise.resolve(session);
      // What the handler throws inside the executor becomes a rejection.
      return new Promise((resolve) => {
        resolve(handler(path, options));
      });
    },
  );
}

const listCalls = () =>
  mockApiRequest.mock.calls
    .map(([path]) => path as string)
    .filter((path) => path.startsWith("/v1/access/users?"));

async function renderScreen() {
  await render(
    <SessionProvider>
      <UsersScreen />
    </SessionProvider>,
  );
}

describe("UsersScreen", () => {
  beforeEach(() => {
    mockApiRequest.mockReset();
    mockReplace.mockReset();
  });

  it("lists the users with their roles, last sign-in and count", async () => {
    serve(() => pageOf([teacher, newcomer]));
    await renderScreen();

    expect(await screen.findByText("teacher@example.org")).toBeOnTheScreen();
    expect(screen.getByRole("heading", { name: "المستخدمون" })).toBeOnTheScreen();
    expect(screen.getByText("عدد المستخدمين: 2")).toBeOnTheScreen();
    expect(screen.getByText(`آخر دخول: ${formatDate(teacher.lastSignInAt)}`)).toBeOnTheScreen();
    expect(screen.getByText("لم يدخل بعد")).toBeOnTheScreen();
    expect(screen.getByText("لا أدوار")).toBeOnTheScreen();

    const card = within(screen.getByTestId("user-u1"));
    expect(card.getByText("سالم الأحمد")).toBeOnTheScreen();
    expect(card.getByText("teacher@example.org")).toBeOnTheScreen();
    expect(within(screen.getByTestId("user-u2")).getByText("new@example.org")).toBeOnTheScreen();
    expect(card.getByText("المعلم")).toBeOnTheScreen();
    expect(card.getByText("الطالب")).toBeOnTheScreen();
    expect(
      card.getByRole("button", { name: "سحب دور «المعلم» من teacher@example.org" }),
    ).toBeOnTheScreen();

    expect(listCalls()).toEqual(["/v1/access/users?page=1&pageSize=20"]);
    // The apps send their session token; the web relies on its cookie.
    expect(mockApiRequest).toHaveBeenCalledWith("/v1/access/users?page=1&pageSize=20", {
      token: "stored-token",
    });
  });

  it("shows the date in the Gregorian calendar with Latin digits", () => {
    expect(formatDate("2026-12-09T08:30:00.000Z")).toMatch(/9 ديسمبر 2026/);
  });

  it("shows the empty state when nobody is registered", async () => {
    serve(() => pageOf([]));
    await renderScreen();
    expect(await screen.findByText("لا يوجد مستخدمون")).toBeOnTheScreen();
    expect(screen.getByTestId("screen-state-empty")).toBeOnTheScreen();
  });

  it("searches by email once typing pauses, from the first page", async () => {
    serve((path) => {
      if (path.includes("q=")) return pageOf([]);
      const page = Number(new URLSearchParams(path.split("?")[1]).get("page"));
      return pageOf([teacher], 45, page);
    });
    await renderScreen();
    await screen.findByText("teacher@example.org");

    await act(async () => {
      await fireEvent.press(screen.getByRole("button", { name: "التالي" }));
    });
    await screen.findByText("الصفحة 2 من 3");

    await act(async () => {
      await fireEvent.changeText(screen.getByTestId("users-search"), "  nobody ");
    });
    expect(await screen.findByText("لا نتائج")).toBeOnTheScreen();
    expect(listCalls()).toEqual([
      "/v1/access/users?page=1&pageSize=20",
      "/v1/access/users?page=2&pageSize=20",
      "/v1/access/users?page=1&pageSize=20&q=nobody",
    ]);
  });

  it("moves between pages", async () => {
    serve((path) => {
      const page = Number(new URLSearchParams(path.split("?")[1]).get("page"));
      return pageOf([{ ...teacher, email: `p${String(page)}@example.org` }], 41, page);
    });
    await renderScreen();
    expect(await screen.findByText("الصفحة 1 من 3")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "السابق" })).toBeDisabled();

    await act(async () => {
      await fireEvent.press(screen.getByRole("button", { name: "التالي" }));
    });
    expect(await screen.findByText("p2@example.org")).toBeOnTheScreen();
    await act(async () => {
      await fireEvent.press(screen.getByRole("button", { name: "التالي" }));
    });
    expect(await screen.findByText("الصفحة 3 من 3")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "التالي" })).toBeDisabled();
  });

  it("grants a role by email after checking the form, then reloads", async () => {
    serve((_path, { method }) =>
      method === "PUT" ? { userId: "u3", roles: ["teacher"] } : pageOf([teacher]),
    );
    await renderScreen();
    await screen.findByText("teacher@example.org");

    await act(async () => {
      await fireEvent.press(screen.getByRole("button", { name: "منح دور" }));
    });
    const submit = await screen.findByTestId("grant-submit");
    await act(async () => {
      await fireEvent.press(submit);
    });
    expect(screen.getByText("أدخل بريداً صحيحاً.")).toBeOnTheScreen();
    expect(screen.getByText("اختر الدور.")).toBeOnTheScreen();
    expect(mockApiRequest).not.toHaveBeenCalledWith("/v1/access/roles", expect.anything());

    // The four roles of the constitution, and nothing else.
    expect(
      screen.getAllByRole("radio").map((radio) => radio.props.accessibilityLabel as string),
    ).toEqual(["المالك", "المشرف", "المعلم", "الطالب"]);
    await act(async () => {
      await fireEvent.changeText(screen.getByTestId("grant-email"), " New.Teacher@example.org ");
      await fireEvent.press(screen.getByRole("radio", { name: "المعلم" }));
    });
    expect(screen.getByRole("radio", { name: "المعلم" })).toBeChecked();
    await act(async () => {
      await fireEvent.press(screen.getByTestId("grant-submit"));
    });

    expect(mockApiRequest).toHaveBeenCalledWith("/v1/access/roles", {
      method: "PUT",
      body: { email: "New.Teacher@example.org", role: "teacher" },
      token: "stored-token",
    });
    expect(
      await screen.findByText("مُنح دور «المعلم» لـ New.Teacher@example.org."),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId("grant-submit")).toBeNull();
    expect(listCalls()).toHaveLength(2);
  });

  it("shows the server's refusal inside the grant sheet", async () => {
    serve((_path, { method }) => {
      if (method === "PUT")
        throw new ApiError(400, "VALIDATION_FAILED", "البيانات المرسلة غير صالحة.");
      return pageOf([teacher]);
    });
    await renderScreen();
    await screen.findByText("teacher@example.org");
    await act(async () => {
      await fireEvent.press(screen.getByRole("button", { name: "منح دور" }));
    });
    await act(async () => {
      await fireEvent.changeText(await screen.findByTestId("grant-email"), "a@example.org");
      await fireEvent.press(screen.getByRole("radio", { name: "المالك" }));
    });
    await act(async () => {
      await fireEvent.press(screen.getByTestId("grant-submit"));
    });
    expect(await screen.findByText("البيانات المرسلة غير صالحة.")).toBeOnTheScreen();
    expect(screen.getByTestId("grant-submit")).toBeOnTheScreen();
  });

  it("revokes a role after confirming in the bottom sheet", async () => {
    serve((_path, { method }) =>
      method === "DELETE" ? { userId: "u1", roles: ["student"] } : pageOf([teacher]),
    );
    await renderScreen();
    await act(async () => {
      await fireEvent.press(
        await screen.findByRole("button", { name: "سحب دور «المعلم» من teacher@example.org" }),
      );
    });
    expect(
      await screen.findByText(
        "سيُسحب دور «المعلم» من teacher@example.org، وتُغلق جلساته المفتوحة في هذه الواجهة.",
      ),
    ).toBeOnTheScreen();
    // Nothing is revoked before the confirmation.
    expect(mockApiRequest).not.toHaveBeenCalledWith(
      expect.stringContaining("/roles/"),
      expect.anything(),
    );

    await act(async () => {
      await fireEvent.press(screen.getByTestId("revoke-submit"));
    });
    expect(mockApiRequest).toHaveBeenCalledWith("/v1/access/users/u1/roles/teacher", {
      method: "DELETE",
      token: "stored-token",
    });
    expect(await screen.findByText("سُحب دور «المعلم» من teacher@example.org.")).toBeOnTheScreen();
    expect(listCalls()).toHaveLength(2);
  });

  it("cancels a revocation without calling the server", async () => {
    serve(() => pageOf([teacher]));
    await renderScreen();
    await act(async () => {
      await fireEvent.press(
        await screen.findByRole("button", { name: "سحب دور «الطالب» من teacher@example.org" }),
      );
    });
    await act(async () => {
      await fireEvent.press(screen.getByRole("button", { name: "إلغاء" }));
    });
    expect(screen.queryByTestId("revoke-submit")).toBeNull();
    expect(mockApiRequest).not.toHaveBeenCalledWith(
      expect.stringContaining("/roles/"),
      expect.anything(),
    );
  });

  it("shows the server's message when the last owner cannot be revoked", async () => {
    const owner = {
      userId: "u0",
      email: "owner@example.org",
      roles: ["owner"],
      lastSignInAt: null,
    };
    serve((_path, { method }) => {
      if (method === "DELETE") {
        throw new ApiError(409, "CONFLICT", "لا يمكن سحب دور المالك من آخر مالك في النظام.");
      }
      return pageOf([owner]);
    });
    await renderScreen();
    await act(async () => {
      await fireEvent.press(
        await screen.findByRole("button", { name: "سحب دور «المالك» من owner@example.org" }),
      );
    });
    await act(async () => {
      await fireEvent.press(await screen.findByTestId("revoke-submit"));
    });
    expect(
      await screen.findByText("لا يمكن سحب دور المالك من آخر مالك في النظام."),
    ).toBeOnTheScreen();
    // The sheet stays open on the refusal, and the list is not reloaded.
    expect(screen.getByTestId("revoke-submit")).toBeOnTheScreen();
    expect(listCalls()).toHaveLength(1);
  });

  it("shows the offline state and retries", async () => {
    let fail = true;
    serve(() => {
      if (fail) throw new NetworkError(new TypeError("Failed to fetch"));
      return pageOf([teacher]);
    });
    await renderScreen();
    expect(await screen.findByTestId("screen-state-offline")).toBeOnTheScreen();
    fail = false;
    await act(async () => {
      await fireEvent.press(screen.getByRole("button", { name: "إعادة المحاولة" }));
    });
    expect(await screen.findByText("teacher@example.org")).toBeOnTheScreen();
  });

  it("shows the server's message in the error state", async () => {
    serve(() => {
      throw new ApiError(500, "INTERNAL_ERROR", "حدث خطأ في الخادم.");
    });
    await renderScreen();
    expect(await screen.findByTestId("screen-state-error")).toBeOnTheScreen();
    expect(screen.getByText("حدث خطأ في الخادم.")).toBeOnTheScreen();
  });

  it("is closed to the other interfaces, without asking the server for users", async () => {
    serve(() => pageOf([teacher]), { ...ownerSession, role: "supervisor", roles: ["supervisor"] });
    await renderScreen();
    expect(await screen.findByTestId("screen-state-forbidden")).toBeOnTheScreen();
    expect(screen.getByText("إدارة المستخدمين لواجهة المالك وحدها.")).toBeOnTheScreen();
    expect(listCalls()).toEqual([]);
    await act(async () => {
      await fireEvent.press(screen.getByRole("button", { name: "العودة إلى واجهتك" }));
    });
    expect(mockReplace).toHaveBeenCalledWith("/portal/supervisor");
  });

  it("returns to sign-in without a session", async () => {
    mockApiRequest.mockRejectedValue(new ApiError(401, "UNAUTHENTICATED", "انتهت الجلسة"));
    await renderScreen();
    expect(await screen.findByText("redirect:/")).toBeOnTheScreen();
  });
});
