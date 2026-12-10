import { act, renderHook } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";

import { useReducedMotion } from "../motion";

type Listener = (reduced: boolean) => void;

describe("useReducedMotion", () => {
  it("follows the device setting and its later changes", async () => {
    let listener: Listener = () => undefined;
    const remove = jest.fn();
    jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValueOnce(false);
    jest.spyOn(AccessibilityInfo, "addEventListener").mockImplementation((_event, handler) => {
      listener = handler;
      return { remove };
    });

    const { result, unmount } = await renderHook(() => useReducedMotion());
    expect(result.current).toBe(false);

    await act(async () => {
      listener(true);
      await Promise.resolve();
    });
    expect(result.current).toBe(true);

    await unmount();
    expect(remove).toHaveBeenCalled();
  });

  it("assumes reduced motion when the setting cannot be read", async () => {
    jest
      .spyOn(AccessibilityInfo, "isReduceMotionEnabled")
      .mockRejectedValueOnce(new Error("unavailable"));
    const { result } = await renderHook(() => useReducedMotion());
    expect(result.current).toBe(true);
  });
});
