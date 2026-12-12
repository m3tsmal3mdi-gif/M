import { act, fireEvent, render, screen, within } from "@testing-library/react-native";

import { ApiError, NetworkError } from "../../auth/api";
import type { Role } from "../../auth/roles";
import { SessionProvider } from "../../auth/session";
import { tokenStorage } from "../../auth/token-storage";
import type { DeviceClass } from "../../theme/layout";
import { HomePage } from "../HomePage";
import { NotBuiltPage } from "../NotBuiltPage";
import { PortalLayout } from "../PortalLayout";

const mockNavigate = jest.fn();
let mockPath = "/portal/owner";
jest.mock("expo-router", () => ({
  useRouter: () => ({ navigate: mockNavigate, replace: jest.fn(), push: jest.fn() }),
  usePathname: () => mockPath,
  Redirect: ({ href }: { href: string }) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Text } = require("react-native") as typeof import("react-native");
    return <Text>{`redirect:${href}`}</Text>;
  },
}));

let mockDevice: DeviceClass = "desktop";
jest.mock("../../theme/layout", () => {
  const actual = jest.requireActual<typeof import("../../theme/layout")>("../../theme/layout");
  return { ...actual, useDeviceClass: () => mockDevice };
});

jest.mock("../../auth/token-storage", () => ({
  tokenStorage: {
    read: jest.fn().mockResolvedValue("stored-token"),
    write: jest.fn().mockResolvedValue(undefined),
    clear: jest.fn().mockResolvedValue(undefined),
  },
}));

let mockDemo: string | null = null;
jest.mock("../../demo/demo", () => ({ demoRole: () => mockDemo }));

const mockApiRequest = jest.fn();
jest.mock("../../auth/api", () => {
  const actual = jest.requireActual<typeof import("../../auth/api")>("../../auth/api");
  return { ...actual, apiRequest: (...args: unknown[]) => mockApiRequest(...args) as unknown };
});

function sessionOf(role: Role, roles: Role[] = [role], name?: string) {
  return { userId: "u1", role, roles, expiresAt: "2027-01-01T00:00:00.000Z", name };
}

async function renderPortal(role: Role) {
  await render(
    <SessionProvider>
      <PortalLayout role={role}>
        <HomePage />
      </PortalLayout>
    </SessionProvider>,
  );
}

// React Native exposes no "navigation" role to the test renderer; the landmark is found by id.
const navigation = () => screen.getByTestId(/^portal-nav-/);
const navLabels = () =>
  within(navigation())
    .getAllByRole("link")
    .map((link) => link.props.accessibilityLabel as string);

describe("PortalLayout (T01-12)", () => {
  beforeEach(() => {
    jest.mocked(tokenStorage.read).mockReset().mockResolvedValue("stored-token");
    jest.mocked(tokenStorage.clear).mockReset().mockResolvedValue(undefined);
    mockApiRequest.mockReset();
    mockNavigate.mockReset();
    mockPath = "/portal/owner";
    mockDevice = "desktop";
  });

  it("shows the loading state while the session is checked", async () => {
    jest.mocked(tokenStorage.read).mockReturnValueOnce(new Promise(() => undefined));
    await renderPortal("owner");
    expect(screen.getByTestId("screen-state-loading")).toBeOnTheScreen();
  });

  it("shows the header: logo, institute, user name, interface and sign-out", async () => {
    mockApiRequest.mockResolvedValueOnce(sessionOf("owner", ["owner"], "عبد الله"));
    await renderPortal("owner");
    const header = await screen.findByTestId("portal-header");
    expect(within(header).getByLabelText("شعار معهد المنارة")).toBeOnTheScreen();
    expect(within(header).getByText("معهد المنارة")).toBeOnTheScreen();
    expect(within(header).getByText("عبد الله")).toBeOnTheScreen();
    expect(within(header).getByText("واجهة المالك")).toBeOnTheScreen();
    expect(within(header).getByRole("button", { name: "تسجيل الخروج" })).toBeOnTheScreen();
  });

  it("welcomes the user by name on the home page, and nothing else", async () => {
    mockApiRequest.mockResolvedValueOnce(sessionOf("teacher", ["teacher"], "عبد الله"));
    mockPath = "/portal/teacher";
    await renderPortal("teacher");
    expect(
      await screen.findByRole("heading", { name: "مرحباً بعودتك، عبد الله" }),
    ).toBeOnTheScreen();
    expect(screen.getAllByRole("heading")).toHaveLength(1);
  });

  it("welcomes without a name while the API sends none", async () => {
    mockApiRequest.mockResolvedValueOnce(sessionOf("student"));
    mockPath = "/portal/student";
    await renderPortal("student");
    expect(await screen.findByRole("heading", { name: "مرحباً بعودتك" })).toBeOnTheScreen();
  });

  it.each<[Role, string[]]>([
    [
      "owner",
      [
        "الرئيسية",
        "الخطة الدراسية",
        "إسناد المقررات",
        "نطاقات الإشراف",
        "المستخدمون",
        "طلبات التسجيل",
      ],
    ],
    ["supervisor", ["الرئيسية", "الخطة الدراسية", "إسناد المقررات"]],
    ["teacher", ["الرئيسية", "مقرراتي", "الخطة الدراسية"]],
    ["student", ["الرئيسية", "الخطة الدراسية"]],
  ])("shows the navigation of the %s interface", async (role, labels) => {
    mockApiRequest.mockResolvedValueOnce(sessionOf(role));
    mockPath = `/portal/${role}`;
    await renderPortal(role);
    await screen.findByTestId("portal-shell");
    expect(navLabels()).toEqual(labels);
  });

  it("marks the open page and navigates within the interface", async () => {
    mockApiRequest.mockResolvedValueOnce(sessionOf("owner"));
    await renderPortal("owner");
    await screen.findByTestId("portal-shell");
    expect(navigation()).toHaveProp("role", "navigation");
    const nav = within(navigation());
    expect(nav.getByRole("link", { name: "الرئيسية" })).toHaveProp("aria-current", "page");
    expect(nav.getByRole("link", { name: "المستخدمون" })).not.toHaveProp("aria-current", "page");
    await fireEvent.press(nav.getByRole("link", { name: "المستخدمون" }));
    expect(mockNavigate).toHaveBeenCalledWith("/portal/owner/users");
    await fireEvent.press(nav.getByRole("link", { name: "الخطة الدراسية" }));
    expect(mockNavigate).toHaveBeenLastCalledWith("/portal/owner/plan");
  });

  it.each<[DeviceClass, string]>([
    ["phone", "portal-nav-bottom"],
    ["tablet", "portal-nav-side"],
    ["desktop", "portal-nav-side"],
  ])("places the navigation for a %s", async (device, testID) => {
    mockDevice = device;
    mockApiRequest.mockResolvedValueOnce(sessionOf("owner"));
    await renderPortal("owner");
    await screen.findByTestId("portal-shell");
    expect(screen.getByTestId(testID)).toBeOnTheScreen();
    expect(screen.getAllByTestId(/^portal-nav-/)).toHaveLength(1);
  });

  it("refuses the owner's users page to another interface reached by its address", async () => {
    mockApiRequest.mockResolvedValueOnce(sessionOf("supervisor"));
    mockPath = "/portal/supervisor/users";
    await renderPortal("supervisor");
    expect(await screen.findByTestId("screen-state-forbidden")).toBeOnTheScreen();
    expect(screen.queryByRole("heading", { name: "مرحباً بعودتك" })).toBeNull();
  });

  it("offers no switching to a user with one interface", async () => {
    mockApiRequest.mockResolvedValueOnce(sessionOf("teacher"));
    mockPath = "/portal/teacher";
    await renderPortal("teacher");
    await screen.findByTestId("portal-shell");
    expect(screen.queryByRole("button", { name: "التبديل بين الواجهات" })).toBeNull();
  });

  it("switches to another of the user's interfaces by signing in to it again", async () => {
    mockApiRequest
      .mockResolvedValueOnce(sessionOf("teacher", ["teacher", "student", "owner"]))
      .mockResolvedValueOnce(undefined);
    mockPath = "/portal/teacher";
    await renderPortal("teacher");
    await fireEvent.press(await screen.findByRole("button", { name: "التبديل بين الواجهات" }));
    const sheet = within(screen.getByTestId("bottom-sheet"));
    // Only the user's other interfaces are offered.
    expect(sheet.queryByRole("button", { name: "واجهة المعلم" })).toBeNull();
    expect(sheet.queryByRole("button", { name: "واجهة المشرف" })).toBeNull();
    expect(sheet.getByRole("button", { name: "واجهة المالك" })).toBeOnTheScreen();
    await act(async () => {
      await fireEvent.press(sheet.getByRole("button", { name: "واجهة الطالب" }));
    });
    expect(mockApiRequest).toHaveBeenLastCalledWith("/v1/identity/sign-out", {
      method: "POST",
      token: "stored-token",
    });
    expect(await screen.findByText("redirect:/?role=student")).toBeOnTheScreen();
  });

  it("signs out on the server, forgets the token and returns to sign-in", async () => {
    mockApiRequest.mockResolvedValueOnce(sessionOf("owner")).mockResolvedValueOnce(undefined);
    await renderPortal("owner");
    await act(async () => {
      await fireEvent.press(await screen.findByRole("button", { name: "تسجيل الخروج" }));
    });
    expect(mockApiRequest).toHaveBeenLastCalledWith("/v1/identity/sign-out", {
      method: "POST",
      token: "stored-token",
    });
    expect(tokenStorage.clear).toHaveBeenCalled();
    expect(await screen.findByText("redirect:/")).toBeOnTheScreen();
  });

  it("stays signed in and says so when sign-out cannot reach the server", async () => {
    mockApiRequest
      .mockResolvedValueOnce(sessionOf("owner"))
      .mockRejectedValueOnce(new NetworkError(new Error("offline")));
    await renderPortal("owner");
    await act(async () => {
      await fireEvent.press(await screen.findByRole("button", { name: "تسجيل الخروج" }));
    });
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "تعذر الوصول إلى الخادم. تحقق من الاتصال ثم أعد المحاولة.",
    );
    expect(screen.getByTestId("portal-shell")).toBeOnTheScreen();
  });

  it("returns to sign-in when the session has expired", async () => {
    mockApiRequest.mockRejectedValueOnce(new ApiError(401, "UNAUTHENTICATED", "انتهت الجلسة"));
    await renderPortal("owner");
    expect(await screen.findByText("redirect:/")).toBeOnTheScreen();
  });

  it("treats a session answer of the wrong shape as an error, not as signed in", async () => {
    mockApiRequest
      .mockResolvedValueOnce({ userId: "u1", role: "owner", roles: ["teacher"], expiresAt: "x" })
      .mockResolvedValueOnce(sessionOf("owner"));
    await renderPortal("owner");
    const failed = await screen.findByTestId("screen-state-error");
    expect(failed).toHaveTextContent(/حدث خطأ غير متوقع. حاول مرة أخرى لاحقاً./);
    expect(screen.queryByTestId("portal-shell")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "المحاولة مرة أخرى" }));
    expect(await screen.findByTestId("portal-shell")).toBeOnTheScreen();
  });

  it("opens the same page in the session's own interface when the address names another", async () => {
    mockApiRequest.mockResolvedValueOnce(sessionOf("teacher"));
    mockPath = "/portal/student/plan";
    await renderPortal("student");
    expect(await screen.findByText("redirect:/portal/teacher/plan")).toBeOnTheScreen();
  });

  it("opens the home page there when that interface lacks the page", async () => {
    mockApiRequest.mockResolvedValueOnce(sessionOf("teacher"));
    mockPath = "/portal/owner/users";
    await renderPortal("owner");
    expect(await screen.findByText("redirect:/portal/teacher")).toBeOnTheScreen();
  });

  it.each<["plan" | "users", string]>([
    ["plan", "الخطة الدراسية"],
    ["users", "المستخدمون"],
  ])("shows «لا توجد بيانات» on the %s page until it is built", async (item, title) => {
    mockApiRequest.mockResolvedValueOnce(sessionOf("owner"));
    mockPath = `/portal/owner/${item}`;
    await render(
      <SessionProvider>
        <PortalLayout role="owner">
          <NotBuiltPage item={item} />
        </PortalLayout>
      </SessionProvider>,
    );
    expect(await screen.findByRole("heading", { name: title })).toBeOnTheScreen();
    expect(screen.getByTestId("screen-state-empty")).toHaveTextContent(/لا توجد بيانات/);
  });
});

describe("PortalLayout in the preview's demo mode", () => {
  afterEach(() => {
    mockDemo = null;
  });

  it("marks every page as demo data", async () => {
    mockDemo = "owner";
    mockPath = "/portal/owner";
    mockApiRequest.mockResolvedValueOnce(sessionOf("owner"));
    await renderPortal("owner");
    expect(await screen.findByTestId("demo-banner")).toBeTruthy();
    expect(screen.getByText(/عرض تجريبي ببيانات وهمية/)).toBeTruthy();
  });

  it("shows no banner outside the demo", async () => {
    mockPath = "/portal/owner";
    mockApiRequest.mockResolvedValueOnce(sessionOf("owner"));
    await renderPortal("owner");
    await screen.findByTestId("portal-shell");
    expect(screen.queryByTestId("demo-banner")).toBeNull();
  });
});
