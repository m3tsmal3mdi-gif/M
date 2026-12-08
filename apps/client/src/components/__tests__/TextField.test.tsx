import { fireEvent, render, screen } from "@testing-library/react-native";

import { TextField } from "../TextField";

describe("TextField", () => {
  it("is named by its visible label and reports typed text", async () => {
    const onChangeText = jest.fn();
    await render(<TextField label="الاسم" value="" onChangeText={onChangeText} />);
    expect(screen.getByText("الاسم")).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText("الاسم"), "نص");
    expect(onChangeText).toHaveBeenCalledWith("نص");
  });

  it("shows the hint while there is no error", async () => {
    await render(<TextField label="الاسم" value="" onChangeText={jest.fn()} hint="إرشاد" />);
    expect(screen.getByText("إرشاد")).toBeOnTheScreen();
    expect(screen.getByLabelText("الاسم")).toHaveProp("aria-invalid", false);
  });

  it("states an error in words, as an alert, and marks the field invalid", async () => {
    await render(
      <TextField
        label="الاسم"
        value=""
        onChangeText={jest.fn()}
        hint="إرشاد"
        error="الحقل مطلوب"
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("الحقل مطلوب");
    expect(screen.queryByText("إرشاد")).not.toBeOnTheScreen();
    expect(screen.getByLabelText("الاسم")).toHaveProp("aria-invalid", true);
  });

  it("announces the disabled state and blocks editing", async () => {
    await render(<TextField label="الاسم" value="" onChangeText={jest.fn()} disabled />);
    const input = screen.getByLabelText("الاسم");
    expect(input).toBeDisabled();
    expect(input).toHaveProp("editable", false);
  });
});
