import { fireEvent, render, screen } from "@testing-library/react-native";

import { colors } from "../../theme/tokens";
import { AppText } from "../AppText";
import { Screen, defaultStateTitles, screenStatuses, type ScreenStatus } from "../Screen";

const nonReady = screenStatuses.filter(
  (status): status is Exclude<ScreenStatus, "ready"> => status !== "ready",
);

describe("Screen", () => {
  it("covers exactly the seven states of article 29", () => {
    expect(screenStatuses).toEqual([
      "ready",
      "loading",
      "empty",
      "error",
      "success",
      "offline",
      "forbidden",
    ]);
  });

  it("shows the title as a heading and the content in the ready state", async () => {
    await render(
      <Screen title="عنوان">
        <AppText>محتوى</AppText>
      </Screen>,
    );
    expect(screen.getByRole("heading", { name: "عنوان" })).toBeOnTheScreen();
    expect(screen.getByText("محتوى")).toBeOnTheScreen();
    for (const status of nonReady) {
      expect(screen.queryByTestId(`screen-state-${status}`)).not.toBeOnTheScreen();
    }
  });

  it("paints the background on the scrolling area itself, so it reaches the end of the content", async () => {
    await render(
      <Screen title="عنوان">
        <AppText>محتوى</AppText>
      </Screen>,
    );
    expect(screen.getByTestId("screen-scroll")).toHaveStyle({ backgroundColor: colors.background });
  });

  it.each(nonReady)("renders the %s state as text instead of the content", async (status) => {
    await render(
      <Screen title="عنوان" status={status} stateMessage="إرشاد">
        <AppText>محتوى</AppText>
      </Screen>,
    );
    expect(screen.getByTestId(`screen-state-${status}`)).toBeOnTheScreen();
    // The state is named in words, never by colour alone (article 23).
    expect(screen.getByText(defaultStateTitles[status])).toBeOnTheScreen();
    expect(screen.getByText("إرشاد")).toBeOnTheScreen();
    expect(screen.queryByText("محتوى")).not.toBeOnTheScreen();
    expect(screen.getByRole("heading", { name: "عنوان" })).toBeOnTheScreen();
  });

  it("announces errors, lost connection and missing permission as alerts", async () => {
    for (const status of ["error", "offline", "forbidden"] as const) {
      const { unmount } = await render(<Screen title="عنوان" status={status} />);
      expect(screen.getByTestId(`screen-state-${status}`)).toHaveProp("role", "alert");
      await unmount();
    }
    for (const status of ["loading", "empty", "success"] as const) {
      const { unmount } = await render(<Screen title="عنوان" status={status} />);
      expect(screen.getByTestId(`screen-state-${status}`)).toHaveProp("role", "status");
      await unmount();
    }
  });

  it("marks the loading state as busy", async () => {
    await render(<Screen title="عنوان" status="loading" />);
    expect(screen.getByTestId("screen-state-loading")).toHaveProp("aria-busy", true);
    // Announced once by the state heading; the spinner is hidden from screen readers.
    expect(screen.getByText(defaultStateTitles.loading)).toBeOnTheScreen();
    expect(screen.queryByRole("progressbar")).not.toBeOnTheScreen();
  });

  it("offers the next step and runs it", async () => {
    const onPress = jest.fn();
    await render(
      <Screen
        title="عنوان"
        status="error"
        stateTitle="تعذّر الحفظ"
        stateAction={{ label: "إعادة المحاولة", onPress }}
      />,
    );
    expect(screen.getByText("تعذّر الحفظ")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "إعادة المحاولة" }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("does not offer an action while loading", async () => {
    await render(
      <Screen
        title="عنوان"
        status="loading"
        stateAction={{ label: "إجراء", onPress: jest.fn() }}
      />,
    );
    expect(screen.queryByRole("button")).not.toBeOnTheScreen();
  });
});
