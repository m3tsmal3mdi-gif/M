import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";

import { AppText } from "../AppText";
import { BottomSheet } from "../BottomSheet";
import { Button } from "../Button";

function Harness() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        label="فتح"
        onPress={() => {
          setOpen(true);
        }}
      />
      <BottomSheet
        visible={open}
        title="نافذة"
        onClose={() => {
          setOpen(false);
        }}
      >
        <AppText>محتوى النافذة</AppText>
      </BottomSheet>
    </>
  );
}

describe("BottomSheet", () => {
  it("is closed until opened, then shows its title and content", async () => {
    await render(<Harness />);
    expect(screen.queryByText("محتوى النافذة")).not.toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: "فتح" }));

    expect(screen.getByText("محتوى النافذة")).toBeOnTheScreen();
    expect(screen.getByRole("heading", { name: "نافذة" })).toBeOnTheScreen();
  });

  it("closes with the close button", async () => {
    await render(<Harness />);
    await fireEvent.press(screen.getByRole("button", { name: "فتح" }));
    await fireEvent.press(screen.getByRole("button", { name: "إغلاق" }));
    expect(screen.queryByText("محتوى النافذة")).not.toBeOnTheScreen();
  });

  it("closes when the backdrop is pressed", async () => {
    await render(<Harness />);
    await fireEvent.press(screen.getByRole("button", { name: "فتح" }));
    await fireEvent.press(
      screen.getByTestId("bottom-sheet-backdrop", { includeHiddenElements: true }),
    );
    expect(screen.queryByText("محتوى النافذة")).not.toBeOnTheScreen();
  });

  it("closes on the system back request (Android back button, Escape on web)", async () => {
    const onClose = jest.fn();
    await render(
      <BottomSheet visible title="نافذة" onClose={onClose}>
        <AppText>محتوى</AppText>
      </BottomSheet>,
    );
    // React Native's Modal calls onRequestClose for these system requests.
    await fireEvent(screen.getByTestId("bottom-sheet-modal"), "requestClose");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("is exposed as a modal dialog named by its title", async () => {
    await render(<BottomSheet visible title="نافذة" onClose={jest.fn()} />);
    const dialog = screen.getByTestId("bottom-sheet");
    expect(dialog).toHaveProp("role", "dialog");
    expect(dialog).toHaveProp("aria-modal", true);
    expect(dialog).toHaveProp("aria-label", "نافذة");
  });

  it("passes its title to the Modal, which react-native-web renders as the dialog", async () => {
    await render(<BottomSheet visible title="نافذة" onClose={jest.fn()} />);
    expect(screen.getByTestId("bottom-sheet-modal")).toHaveProp("aria-label", "نافذة");
  });
});
