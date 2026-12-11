import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import { ApiError } from "../../auth/api";
import type { GoogleResult } from "../../auth/google";
import { readGoogleProfile, RegisterScreen } from "../RegisterScreen";

const mockReplace = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ replace: mockReplace, push: jest.fn() }),
}));

const mockGoogleRequest = jest.fn<Promise<GoogleResult>, []>();
jest.mock("../../auth/google", () => ({
  isGoogleConfigured: true,
  useGoogleIdToken: () => ({ ready: true, request: mockGoogleRequest }),
}));

const mockApiRequest = jest.fn();
jest.mock("../../auth/api", () => {
  const actual = jest.requireActual<typeof import("../../auth/api")>("../../auth/api");
  return { ...actual, apiRequest: (...args: unknown[]) => mockApiRequest(...args) as unknown };
});

/** A token whose payload carries the given claims; the signature is not checked here. */
function idTokenWith(claims: Record<string, string>): string {
  const bytes = new TextEncoder().encode(JSON.stringify(claims));
  const payload = btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  return `header.${payload}.signature`;
}

async function fillDetails() {
  await fireEvent.changeText(screen.getByTestId("register-birth-date"), "2005-03-14");
  await fireEvent.press(screen.getByTestId("register-gender-male"));
  await fireEvent.press(screen.getByTestId("register-nationality"));
  await fireEvent.press(screen.getByTestId("country-YE"));
  await fireEvent.press(screen.getByTestId("register-dial"));
  await fireEvent.press(screen.getByTestId("country-YE"));
  await fireEvent.changeText(screen.getByTestId("register-phone"), "0771 234 567");
}

describe("RegisterScreen", () => {
  beforeEach(() => {
    mockApiRequest.mockReset();
    mockGoogleRequest.mockReset();
    mockReplace.mockReset();
  });

  it("offers both methods and a way back to sign-in", async () => {
    await render(<RegisterScreen />);
    expect(screen.getByRole("heading", { name: "إنشاء حساب طالب" })).toBeOnTheScreen();
    expect(screen.getByTestId("register-google")).toBeOnTheScreen();
    expect(screen.getByTestId("register-email")).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId("register-sign-in"));
    expect(mockReplace).toHaveBeenCalledWith("/?role=student");
  });

  it("shows every mistake before sending anything", async () => {
    await render(<RegisterScreen />);
    await fireEvent.press(screen.getByTestId("register-email"));
    await fireEvent.press(screen.getByTestId("register-submit"));
    expect(await screen.findByText("اكتب الاسم الكامل.")).toBeOnTheScreen();
    expect(screen.getByText("اختر الجنس.")).toBeOnTheScreen();
    expect(screen.getByText("اختر الجنسية.")).toBeOnTheScreen();
    expect(screen.getByText("كلمة المرور 8 أحرف على الأقل.")).toBeOnTheScreen();
    expect(mockApiRequest).not.toHaveBeenCalled();
  });

  it("registers with email and password, then says the account waits for acceptance", async () => {
    mockApiRequest.mockResolvedValueOnce({ status: "pending" });
    await render(<RegisterScreen />);
    await fireEvent.press(screen.getByTestId("register-email"));
    await fireEvent.changeText(screen.getByTestId("register-full-name"), " عبد الله أحمد ");
    await fireEvent.changeText(screen.getByTestId("register-email-field"), "student@example.org");
    await fireEvent.changeText(screen.getByTestId("register-password"), "a-long-secret");
    await fillDetails();
    await fireEvent.press(screen.getByTestId("register-submit"));
    expect(await screen.findByText("تم إنشاء الحساب بنجاح")).toBeOnTheScreen();
    expect(
      screen.getByText("حسابك الآن قيد المراجعة، وستتمكن من الدخول بعد قبول إدارة المعهد."),
    ).toBeOnTheScreen();
    expect(mockApiRequest).toHaveBeenCalledWith("/v1/registration/password", {
      method: "POST",
      body: {
        fullName: "عبد الله أحمد",
        birthDate: "2005-03-14",
        gender: "male",
        nationality: "اليمن",
        phone: "+967771234567",
        email: "student@example.org",
        password: "a-long-secret",
      },
    });
  });

  it("fills the name from Google and sends the ID token", async () => {
    const idToken = idTokenWith({ name: "سالم أحمد", email: "salem@example.org" });
    mockGoogleRequest.mockResolvedValueOnce({ type: "success", idToken });
    mockApiRequest.mockResolvedValueOnce({ status: "pending" });
    await render(<RegisterScreen />);
    await fireEvent.press(screen.getByTestId("register-google"));
    expect(await screen.findByText("salem@example.org")).toBeOnTheScreen();
    expect(screen.getByTestId("register-full-name")).toHaveDisplayValue("سالم أحمد");
    expect(screen.queryByTestId("register-password")).toBeNull();
    await fillDetails();
    await fireEvent.press(screen.getByTestId("register-submit"));
    await waitFor(() => {
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/v1/registration/google",
        expect.objectContaining({
          body: expect.objectContaining({ idToken, fullName: "سالم أحمد" }) as unknown,
        }),
      );
    });
  });

  it("shows the server's message when the account exists", async () => {
    const exists = "هذا الحساب مسجل في المعهد بالفعل. سجّل الدخول.";
    mockApiRequest.mockRejectedValueOnce(new ApiError(409, "CONFLICT", exists));
    await render(<RegisterScreen />);
    await fireEvent.press(screen.getByTestId("register-email"));
    await fireEvent.changeText(screen.getByTestId("register-full-name"), "عبد الله أحمد");
    await fireEvent.changeText(screen.getByTestId("register-email-field"), "student@example.org");
    await fireEvent.changeText(screen.getByTestId("register-password"), "a-long-secret");
    await fillDetails();
    await fireEvent.press(screen.getByTestId("register-submit"));
    expect(await screen.findByRole("alert")).toHaveTextContent(exists);
  });

  it("reads Arabic names from a token and ignores a broken one", () => {
    expect(readGoogleProfile(idTokenWith({ name: "سالم", email: "s@example.org" }))).toEqual({
      name: "سالم",
      email: "s@example.org",
    });
    expect(readGoogleProfile("not-a-token")).toEqual({ name: null, email: null });
  });
});
