import { fireEvent, render, screen } from "@testing-library/react-native";

import { Button, busyAnnouncement } from "../Button";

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

  it("announces the busy state once, in words, and ignores presses", async () => {
    const onPress = jest.fn();
    await render(<Button label="حفظ" onPress={onPress} busy />);
    const button = screen.getByRole("button", { name: `حفظ، ${busyAnnouncement}` });
    expect(button).toBeBusy();
    // The spinner is decorative and hidden from screen readers.
    expect(screen.queryByRole("progressbar")).not.toBeOnTheScreen();
    expect(button).toBeDisabled();
    await fireEvent.press(button);
    expect(onPress).not.toHaveBeenCalled();
  });

  it("shows an icon before the label, hidden from screen readers, keeping the label as name", async () => {
    await render(
      <Button label="الدخول" onPress={jest.fn()} icon={{ uri: "mark.png" }} testID="sign-in" />,
    );
    expect(screen.getByRole("button", { name: "الدخول" })).toBeOnTheScreen();
    expect(screen.queryByTestId("sign-in-icon")).toBeNull();
    expect(screen.getByTestId("sign-in-icon", { includeHiddenElements: true })).toBeTruthy();
  });
});
