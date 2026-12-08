import { act, fireEvent, render, screen } from "@testing-library/react-native";

import { ApiError } from "../api";
import { PortalScreen } from "../PortalScreen";
import { SessionProvider } from "../session";
import { tokenStorage } from "../token-storage";

jest.mock("expo-router", () => ({
  Redirect: ({ href }: { href: string }) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Text } = require("react-native") as typeof import("react-native");
    return <Text>{`redirect:${href}`}</Text>;
  },
}));

jest.mock("../token-storage", () => ({
  tokenStorage: {
    read: jest.fn().mockResolvedValue("stored-token"),
    write: jest.fn().mockResolvedValue(undefined),
    clear: jest.fn().mockResolvedValue(undefined),
  },
}));

const mockApiRequest = jest.fn();
jest.mock("../api", () => {
  const actual = jest.requireActual<typeof import("../api")>("../api");
  return { ...actual, apiRequest: (...args: unknown[]) => mockApiRequest(...args) as unknown };
});

const session = { userId: "u1", role: "owner", roles: ["owner"], expiresAt: "2027-01-01" };

describe("PortalScreen", () => {
  beforeEach(() => {
    jest.mocked(tokenStorage.read).mockReset().mockResolvedValue("stored-token");
    jest.mocked(tokenStorage.clear).mockReset().mockResolvedValue(undefined);
    mockApiRequest.mockReset();
  });

  it("shows only the interface's name and the sign-out button", async () => {
    mockApiRequest.mockResolvedValueOnce(session);
    await render(
      <SessionProvider>
        <PortalScreen role="owner" />
      </SessionProvider>,
    );
    expect(await screen.findByRole("heading", { name: "واجهة المالك" })).toBeOnTheScreen();
    expect(screen.getAllByRole("button").map((b) => b.props.accessibilityLabel as string)).toEqual([
      "تسجيل الخروج",
    ]);
    expect(mockApiRequest).toHaveBeenCalledWith("/v1/identity/session", { token: "stored-token" });
  });

  it("signs out on the server, forgets the token and returns to sign-in", async () => {
    mockApiRequest.mockResolvedValueOnce(session).mockResolvedValueOnce(undefined);
    await render(
      <SessionProvider>
        <PortalScreen role="owner" />
      </SessionProvider>,
    );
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

  it("returns to sign-in when the session has expired", async () => {
    mockApiRequest.mockRejectedValueOnce(new ApiError(401, "UNAUTHENTICATED", "انتهت الجلسة"));
    await render(
      <SessionProvider>
        <PortalScreen role="owner" />
      </SessionProvider>,
    );
    expect(await screen.findByText("redirect:/")).toBeOnTheScreen();
  });

  it("shows the session's own interface when the address names another one", async () => {
    mockApiRequest.mockResolvedValueOnce(session);
    await render(
      <SessionProvider>
        <PortalScreen role="student" />
      </SessionProvider>,
    );
    expect(await screen.findByText("redirect:/portal/owner")).toBeOnTheScreen();
  });
});
