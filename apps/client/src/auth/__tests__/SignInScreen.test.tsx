import { fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";

import { ApiError, NetworkError } from "../api";
import type { GoogleResult } from "../google";
import { SessionProvider } from "../session";
import { SignInScreen } from "../SignInScreen";
import { tokenStorage } from "../token-storage";

const mockReplace = jest.fn();
const mockPush = jest.fn();
let mockParams: Record<string, string> = {};
jest.mock("expo-router", () => ({
  useRouter: () => ({ replace: mockReplace, push: mockPush }),
  useLocalSearchParams: () => mockParams,
  Redirect: ({ href }: { href: string }) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Text } = require("react-native") as typeof import("react-native");
    return <Text>{`redirect:${href}`}</Text>;
  },
}));

const mockGoogleRequest = jest.fn<Promise<GoogleResult>, []>();
jest.mock("../google", () => ({
  isGoogleConfigured: true,
  useGoogleIdToken: () => ({ ready: true, request: mockGoogleRequest }),
}));

jest.mock("../token-storage", () => ({
  tokenStorage: {
    read: jest.fn().mockResolvedValue(null),
    write: jest.fn().mockResolvedValue(undefined),
    clear: jest.fn().mockResolvedValue(undefined),
  },
}));

const mockApiRequest = jest.fn();
jest.mock("../api", () => {
  const actual = jest.requireActual<typeof import("../api")>("../api");
  return { ...actual, apiRequest: (...args: unknown[]) => mockApiRequest(...args) as unknown };
});

const session = { userId: "u1", role: "teacher", roles: ["teacher"], expiresAt: "2027-01-01" };

async function renderSignedOut() {
  // No token in the device's secure storage: nobody is signed in.
  await render(
    <SessionProvider>
      <SignInScreen />
    </SessionProvider>,
  );
  await screen.findByTestId("role-choice");
}

async function chooseAndSignIn(roleName: string) {
  await fireEvent.press(screen.getByRole("radio", { name: roleName }));
  await fireEvent.press(screen.getByTestId("google-sign-in"));
  await waitFor(() => {
    expect(mockGoogleRequest).toHaveBeenCalled();
  });
}

describe("SignInScreen", () => {
  beforeEach(() => {
    jest.mocked(tokenStorage.read).mockReset().mockResolvedValue(null);
    mockApiRequest.mockReset();
    mockGoogleRequest.mockReset();
    mockReplace.mockReset();
    mockPush.mockReset();
    mockParams = {};
  });

  describe("student email and password (D-027)", () => {
    const studentSession = {
      userId: "s1",
      role: "student",
      roles: ["student"],
      expiresAt: "2027-01-01",
    };

    it("shows the form and the registration link for the student interface only", async () => {
      await renderSignedOut();
      expect(screen.queryByTestId("sign-in-email")).toBeNull();
      await fireEvent.press(screen.getByRole("radio", { name: "المعلم" }));
      expect(screen.queryByTestId("sign-in-email")).toBeNull();
      expect(screen.queryByTestId("register-link")).toBeNull();
      await fireEvent.press(screen.getByRole("radio", { name: "الطالب" }));
      expect(screen.getByTestId("sign-in-email")).toBeOnTheScreen();
      expect(screen.getByText("ليس لديك حساب؟")).toBeOnTheScreen();
      await fireEvent.press(screen.getByTestId("register-link"));
      expect(mockPush).toHaveBeenCalledWith("/register");
    });

    it("asks for both fields before calling the server", async () => {
      await renderSignedOut();
      await fireEvent.press(screen.getByRole("radio", { name: "الطالب" }));
      await fireEvent.press(screen.getByTestId("sign-in-password-submit"));
      expect(await screen.findByRole("alert")).toHaveTextContent(
        "اكتب البريد الإلكتروني وكلمة المرور.",
      );
      expect(mockApiRequest).not.toHaveBeenCalledWith(
        "/v1/identity/sign-in/password",
        expect.anything(),
      );
    });

    it("signs in with the email and password and opens the student portal", async () => {
      await renderSignedOut();
      mockApiRequest.mockResolvedValueOnce({ session: studentSession });
      await fireEvent.press(screen.getByRole("radio", { name: "الطالب" }));
      await fireEvent.changeText(screen.getByTestId("sign-in-email"), " student@example.org ");
      await fireEvent.changeText(screen.getByTestId("sign-in-password"), "a-long-secret");
      await fireEvent.press(screen.getByTestId("sign-in-password-submit"));
      await waitFor(() => {
        expect(mockReplace).toHaveBeenCalledWith("/portal/student");
      });
      expect(mockApiRequest).toHaveBeenLastCalledWith("/v1/identity/sign-in/password", {
        method: "POST",
        body: {
          email: "student@example.org",
          password: "a-long-secret",
          role: "student",
          platform: "native",
        },
      });
    });

    it("shows the server's message for an account still waiting for acceptance", async () => {
      const pending = "حسابك قيد المراجعة. ستتمكن من الدخول بعد قبول إدارة المعهد.";
      await renderSignedOut();
      mockApiRequest.mockRejectedValueOnce(new ApiError(403, "ACCOUNT_PENDING", pending));
      await fireEvent.press(screen.getByRole("radio", { name: "الطالب" }));
      await fireEvent.changeText(screen.getByTestId("sign-in-email"), "student@example.org");
      await fireEvent.changeText(screen.getByTestId("sign-in-password"), "a-long-secret");
      await fireEvent.press(screen.getByTestId("sign-in-password-submit"));
      expect(await screen.findByTestId("screen-state-forbidden")).toBeOnTheScreen();
      expect(screen.getByText(pending)).toBeOnTheScreen();
    });
  });

  it("shows the loading state while the session is checked", async () => {
    jest.mocked(tokenStorage.read).mockReturnValueOnce(new Promise(() => undefined));
    await render(
      <SessionProvider>
        <SignInScreen />
      </SessionProvider>,
    );
    expect(screen.getByTestId("screen-state-loading")).toBeOnTheScreen();
  });

  it("asks for an interface before opening Google", async () => {
    await renderSignedOut();
    await fireEvent.press(screen.getByTestId("google-sign-in"));
    expect(await screen.findByRole("alert")).toHaveTextContent("اختر الواجهة أولاً.");
    expect(mockGoogleRequest).not.toHaveBeenCalled();
  });

  it("sends the Google ID token with the chosen interface and opens its page", async () => {
    await renderSignedOut();
    mockGoogleRequest.mockResolvedValueOnce({ type: "success", idToken: "google-id-token" });
    mockApiRequest.mockResolvedValueOnce({ session });
    await chooseAndSignIn("المعلم");
    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith("/portal/teacher");
    });
    expect(mockApiRequest).toHaveBeenLastCalledWith("/v1/identity/sign-in", {
      method: "POST",
      body: { idToken: "google-id-token", role: "teacher", platform: "native" },
    });
  });

  it("shows the forbidden state with the server's message for a role the account lacks", async () => {
    await renderSignedOut();
    mockGoogleRequest.mockResolvedValueOnce({ type: "success", idToken: "t" });
    mockApiRequest.mockRejectedValueOnce(
      new ApiError(403, "FORBIDDEN", "هذا الحساب لا يملك واجهة «المالك». اختر الواجهة المخصصة لك."),
    );
    await chooseAndSignIn("المالك");
    expect(await screen.findByTestId("screen-state-forbidden")).toBeOnTheScreen();
    expect(
      screen.getByText("هذا الحساب لا يملك واجهة «المالك». اختر الواجهة المخصصة لك."),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "اختيار واجهة أخرى" }));
    expect(await screen.findByTestId("role-choice")).toBeOnTheScreen();
  });

  it("keeps the unregistered-account message word for word, inside the sign-in card", async () => {
    // The message the server sends today (apps/api/src/identity/identity.service.ts).
    const unregistered = "هذا الحساب غير مسجل في المعهد. تواصل مع إدارة المعهد.";
    await renderSignedOut();
    mockGoogleRequest.mockResolvedValueOnce({ type: "success", idToken: "t" });
    mockApiRequest.mockRejectedValueOnce(new ApiError(403, "FORBIDDEN", unregistered));
    await chooseAndSignIn("الطالب");
    const card = await screen.findByTestId("sign-in-card");
    expect(within(card).getByTestId("screen-state-forbidden")).toBeOnTheScreen();
    expect(within(card).getByText(unregistered)).toBeOnTheScreen();
  });

  it("shows the approved design: the card heading, the interfaces and the Google mark", async () => {
    await renderSignedOut();
    expect(screen.getByRole("heading", { name: "مرحباً بعودتك" })).toBeOnTheScreen();
    expect(screen.getByText("اختر واجهتك")).toBeOnTheScreen();
    expect(
      screen.getByTestId("google-sign-in-icon", { includeHiddenElements: true }),
    ).toBeOnTheScreen();
    // Google only (D-010): no e-mail, password, sign-up or password-reset entries.
    expect(screen.queryByText(/كلمة المرور|إنشاء حساب|البريد الإلكتروني/)).toBeNull();
  });

  it("shows the offline state when the server cannot be reached", async () => {
    await renderSignedOut();
    mockGoogleRequest.mockResolvedValueOnce({ type: "success", idToken: "t" });
    mockApiRequest.mockRejectedValueOnce(new NetworkError(new TypeError("offline")));
    await chooseAndSignIn("الطالب");
    expect(await screen.findByTestId("screen-state-offline")).toBeOnTheScreen();
  });

  it("shows the error state when Google sign-in fails, and stays put when it is cancelled", async () => {
    await renderSignedOut();
    mockGoogleRequest.mockResolvedValueOnce({ type: "cancelled" });
    await chooseAndSignIn("المشرف");
    await waitFor(() => {
      expect(screen.getByTestId("google-sign-in")).toBeEnabled();
    });
    expect(screen.getByTestId("role-choice")).toBeOnTheScreen();
    expect(mockApiRequest).not.toHaveBeenCalled();
    mockGoogleRequest.mockClear();

    mockGoogleRequest.mockResolvedValueOnce({ type: "error" });
    await chooseAndSignIn("المشرف");
    expect(await screen.findByTestId("screen-state-error")).toBeOnTheScreen();
  });

  it("goes to the page of the current session when already signed in", async () => {
    jest.mocked(tokenStorage.read).mockResolvedValueOnce("stored-token");
    mockApiRequest.mockResolvedValueOnce(session);
    await render(
      <SessionProvider>
        <SignInScreen />
      </SessionProvider>,
    );
    expect(await screen.findByText("redirect:/portal/teacher")).toBeOnTheScreen();
  });

  it("opens with the interface named in the address chosen, when switching (D-013)", async () => {
    mockParams = { role: "teacher" };
    await renderSignedOut();
    expect(screen.getByRole("radio", { name: "المعلم" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "المالك" })).not.toBeChecked();
  });

  it("ignores an address naming no interface", async () => {
    mockParams = { role: "admin" };
    await renderSignedOut();
    for (const radio of screen.getAllByRole("radio")) expect(radio).not.toBeChecked();
  });

  it("treats a sign-in answer without a valid session as an error, not as signed in", async () => {
    await renderSignedOut();
    mockGoogleRequest.mockResolvedValueOnce({ type: "success", idToken: "t" });
    mockApiRequest.mockResolvedValueOnce({ session: { ...session, role: "guest" } });
    await chooseAndSignIn("المعلم");
    expect(await screen.findByTestId("screen-state-error")).toHaveTextContent(/حدث خطأ غير متوقع/);
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("shows the error state, not the portal, when the session check answers no valid session", async () => {
    jest.mocked(tokenStorage.read).mockResolvedValue("stored-token");
    mockApiRequest.mockResolvedValueOnce({ userId: "u1" }).mockResolvedValueOnce(session);
    await render(
      <SessionProvider>
        <SignInScreen />
      </SessionProvider>,
    );
    const failed = await screen.findByTestId("screen-state-error");
    expect(failed).toHaveTextContent(/حدث خطأ غير متوقع/);
    expect(screen.queryByText(/^redirect:/)).toBeNull();
    // Retrying asks the server again.
    await fireEvent.press(screen.getByRole("button", { name: "المحاولة مرة أخرى" }));
    expect(await screen.findByText("redirect:/portal/teacher")).toBeOnTheScreen();
  });
});
