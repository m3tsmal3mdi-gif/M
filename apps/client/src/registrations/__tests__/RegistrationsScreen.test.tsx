import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import { ApiError } from "../../auth/api";
import { SessionProvider } from "../../auth/session";
import { RegistrationsScreen } from "../RegistrationsScreen";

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

const pending = {
  userId: "s1",
  email: "student@example.org",
  method: "password",
  fullName: "عبد الله أحمد",
  birthDate: "2005-03-14",
  gender: "male",
  nationality: "اليمن",
  phone: "+967771234567",
  status: "pending",
  createdAt: "2026-12-10T08:00:00.000Z",
};

type Handler = (path: string, options: { method?: string }) => unknown;

function serve(handler: Handler, session: unknown = ownerSession) {
  mockApiRequest.mockImplementation((path: string, options: { method?: string } = {}) => {
    if (path === "/v1/identity/session") return Promise.resolve(session);
    return new Promise((resolve) => {
      resolve(handler(path, options));
    });
  });
}

const page = (items: unknown[]) => ({ items, page: 1, pageSize: 20, total: items.length });

async function renderScreen() {
  await render(
    <SessionProvider>
      <RegistrationsScreen />
    </SessionProvider>,
  );
}

describe("RegistrationsScreen", () => {
  beforeEach(() => {
    mockApiRequest.mockReset();
    mockReplace.mockReset();
  });

  it("lists the pending registrations with the student's data", async () => {
    serve(() => page([pending]));
    await renderScreen();
    expect(await screen.findByText("عبد الله أحمد")).toBeOnTheScreen();
    expect(screen.getByText("عدد الطلبات: 1")).toBeOnTheScreen();
    expect(screen.getByText("student@example.org")).toBeOnTheScreen();
    expect(screen.getByText("البريد وكلمة المرور")).toBeOnTheScreen();
    expect(screen.getByText("ذكر")).toBeOnTheScreen();
    expect(screen.getByText("اليمن")).toBeOnTheScreen();
    expect(screen.getByText("+967771234567")).toBeOnTheScreen();
    expect(mockApiRequest).toHaveBeenCalledWith(
      "/v1/registration/students?status=pending&page=1&pageSize=20",
      expect.anything(),
    );
  });

  it("shows the empty state when no one waits", async () => {
    serve(() => page([]));
    await renderScreen();
    expect(await screen.findByText("لا توجد طلبات")).toBeOnTheScreen();
  });

  it("accepts a registration and reloads the list", async () => {
    let decided = false;
    serve((_path, options) => {
      if (options.method === "POST") {
        decided = true;
        return undefined;
      }
      return page(decided ? [] : [pending]);
    });
    await renderScreen();
    await fireEvent.press(await screen.findByTestId("accept-s1"));
    expect(
      await screen.findByText("قُبل عبد الله أحمد طالباً، ويمكنه الدخول الآن."),
    ).toBeOnTheScreen();
    expect(mockApiRequest).toHaveBeenCalledWith(
      "/v1/registration/students/s1/accept",
      expect.objectContaining({ method: "POST" }),
    );
    expect(await screen.findByText("لا توجد طلبات")).toBeOnTheScreen();
  });

  it("rejects after confirming in the sheet", async () => {
    serve((_path, options) => (options.method === "POST" ? undefined : page([pending])));
    await renderScreen();
    await fireEvent.press(await screen.findByTestId("reject-s1"));
    expect(
      screen.getByText("سيُرفض طلب عبد الله أحمد، ولن يتمكن من الدخول بهذا الحساب."),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId("reject-submit"));
    expect(await screen.findByText("رُفض طلب عبد الله أحمد.")).toBeOnTheScreen();
    expect(mockApiRequest).toHaveBeenCalledWith(
      "/v1/registration/students/s1/reject",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("shows the server's message for a registration already decided", async () => {
    const decided = "حُسم هذا الطلب من قبل.";
    serve((_path, options) => {
      if (options.method === "POST") throw new ApiError(409, "CONFLICT", decided);
      return page([pending]);
    });
    await renderScreen();
    await fireEvent.press(await screen.findByTestId("accept-s1"));
    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(decided);
    });
  });

  it("is refused to the other interfaces", async () => {
    serve(() => page([]), {
      userId: "u1",
      role: "teacher",
      roles: ["teacher"],
      expiresAt: "2027-01-01",
    });
    await renderScreen();
    expect(await screen.findByTestId("screen-state-forbidden")).toBeOnTheScreen();
    expect(mockApiRequest).not.toHaveBeenCalledWith(
      expect.stringContaining("/v1/registration/"),
      expect.anything(),
    );
  });
});
