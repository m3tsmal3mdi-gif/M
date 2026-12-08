import { deviceClassForWidth } from "../layout";
import { breakpoints } from "../tokens";

describe("deviceClassForWidth", () => {
  it("maps widths to the device classes of article 30 using the token breakpoints", () => {
    expect(deviceClassForWidth(375)).toBe("phone");
    expect(deviceClassForWidth(breakpoints.tablet - 1)).toBe("phone");
    expect(deviceClassForWidth(breakpoints.tablet)).toBe("tablet");
    expect(deviceClassForWidth(breakpoints.desktop - 1)).toBe("tablet");
    expect(deviceClassForWidth(breakpoints.desktop)).toBe("desktop");
  });
});
