import { render, screen, waitFor } from "@testing-library/react-native";
import {
  AccessibilityInfo,
  Animated,
  StyleSheet,
  Text,
  type ImageStyle,
  type ViewStyle,
} from "react-native";

import type { DeviceClass } from "../../theme/layout";
import { colors, motion, opacity } from "../../theme/tokens";
import { signInTexts } from "../sign-in-texts";
import { SignInLayout } from "../SignInLayout";

let mockDeviceClass: DeviceClass = "phone";
jest.mock("../../theme/layout", () => ({
  useDeviceClass: () => mockDeviceClass,
}));

function cardOpacity(): unknown {
  const card = screen.getByTestId("sign-in-card");
  return StyleSheet.flatten(card.props.style as ViewStyle)?.opacity;
}

function reduceMotion(enabled: boolean) {
  jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(enabled);
}

async function renderLayout() {
  await render(
    <SignInLayout>
      <Text>محتوى البطاقة</Text>
    </SignInLayout>,
  );
}

describe("SignInLayout", () => {
  beforeEach(() => {
    mockDeviceClass = "phone";
    reduceMotion(false);
  });

  it("shows the identity panel: logo, name, the approved headings and paragraph", async () => {
    await renderLayout();
    // The two headings approved by the supervisor, sent by the manager.
    expect(screen.getByText("محضنٌ لإعداد الدعاة")).toBeOnTheScreen();
    expect(
      screen.getByRole("heading", { name: "نُعِدّ الداعية علماً وعملاً وسلوكاً" }),
    ).toBeOnTheScreen();
    expect(screen.getByText(signInTexts.brand.name)).toBeOnTheScreen();
    expect(screen.getByText(signInTexts.brand.nameSub)).toBeOnTheScreen();
    expect(
      screen.getByText("نُرافقك في رحلتك العلمية والدعوية بمنهجٍ راسخ وإشرافٍ متخصص."),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText(signInTexts.brand.logoLabel)).toBeOnTheScreen();
    expect(screen.getByText("محتوى البطاقة")).toBeOnTheScreen();
  });

  it("draws the geometric pattern in the ornament colour, hidden from screen readers", async () => {
    await renderLayout();
    const pattern = screen.getByTestId("sign-in-pattern", { includeHiddenElements: true });
    expect(pattern.props.resizeMode).toBe("repeat");
    const style = StyleSheet.flatten(pattern.props.style as ImageStyle);
    expect(style?.tintColor).toBe(colors.ornament);
    expect(style?.opacity).toBe(opacity.ornament);
    expect(screen.queryByTestId("sign-in-pattern")).toBeNull();
  });

  it.each<[DeviceClass, string]>([
    ["phone", "sign-in-stacked"],
    ["tablet", "sign-in-stacked"],
    ["desktop", "sign-in-side-by-side"],
  ])("lays out the panels for a %s", async (deviceClass, testID) => {
    mockDeviceClass = deviceClass;
    await renderLayout();
    expect(screen.getByTestId(testID)).toBeOnTheScreen();
  });

  it("shows the card at once, without movement, when the user asked to reduce motion", async () => {
    const timing = jest.spyOn(Animated, "timing");
    reduceMotion(true);
    await renderLayout();
    await waitFor(() => {
      expect(cardOpacity()).toBe(1);
    });
    expect(timing).not.toHaveBeenCalled();
    timing.mockRestore();
  });

  it("lets the card fade in otherwise", async () => {
    const timing = jest.spyOn(Animated, "timing");
    await renderLayout();
    expect(cardOpacity()).toBe(0);
    await waitFor(() => {
      expect(timing).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ toValue: 1, duration: motion.enterDuration }),
      );
    });
    timing.mockRestore();
  });
});
