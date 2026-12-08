import { fireEvent, render, screen } from "@testing-library/react-native";

import { Button } from "../Button";

describe("Button", () => {
  it("is a button named by its label and runs its action", async () => {
    const onPress = jest.fn();
    await render(<Button label="حفظ" onPress={onPress} />);
    const button = screen.getByRole("button", { name: "حفظ" });
    expect(button).toBeEnabled();
    await fireEvent.press(button);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("announces the disabled state and ignores presses", async () => {
    const onPress = jest.fn();
    await render(<Button label="حفظ" onPress={onPress} disabled />);
    const button = screen.getByRole("button", { name: "حفظ" });
    expect(button).toBeDisabled();
    await fireEvent.press(button);
    expect(onPress).not.toHaveBeenCalled();
  });

  it("announces the busy state and ignores presses", async () => {
    const onPress = jest.fn();
    await render(<Button label="حفظ" onPress={onPress} busy />);
    const button = screen.getByRole("button", { name: "حفظ" });
    expect(button).toBeBusy();
    expect(button).toBeDisabled();
    await fireEvent.press(button);
    expect(onPress).not.toHaveBeenCalled();
  });
});
