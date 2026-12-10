import { fireEvent, render, screen } from "@testing-library/react-native";

import { RoleChoice } from "../RoleChoice";

describe("RoleChoice", () => {
  it("offers the four interfaces with the constitution's names, as one radio group", async () => {
    await render(<RoleChoice value={null} onChange={jest.fn()} />);
    const group = screen.getByTestId("role-choice");
    expect(group.props.role).toBe("radiogroup");
    expect(group.props["aria-label"]).toBe("الواجهة");
    const options = screen.getAllByRole("radio");
    expect(options.map((option) => option.props.accessibilityLabel as string)).toEqual([
      "المالك",
      "المشرف",
      "المعلم",
      "الطالب",
    ]);
  });

  it("announces the chosen interface as checked and reports a new choice", async () => {
    const onChange = jest.fn();
    await render(<RoleChoice value="teacher" onChange={onChange} />);
    expect(screen.getByRole("radio", { name: "المعلم" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "المالك" })).not.toBeChecked();
    await fireEvent.press(screen.getByRole("radio", { name: "الطالب" }));
    expect(onChange).toHaveBeenCalledWith("student");
  });

  it("marks only the chosen interface with a check mark, not by colour alone", async () => {
    await render(<RoleChoice value="owner" onChange={jest.fn()} />);
    expect(screen.getByTestId("role-owner-check", { includeHiddenElements: true })).toBeTruthy();
    for (const role of ["supervisor", "teacher", "student"]) {
      expect(
        screen.queryByTestId(`role-${role}-check`, { includeHiddenElements: true }),
      ).toBeNull();
    }
  });
});
