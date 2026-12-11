import { useWindowDimensions } from "react-native";

import { breakpoints } from "./tokens";

/** Device classes of article 30. Each one gets its own layout, not a scaled-down desktop. */
export type DeviceClass = "phone" | "tablet" | "desktop";

export function deviceClassForWidth(width: number): DeviceClass {
  if (width >= breakpoints.desktop) return "desktop";
  if (width >= breakpoints.tablet) return "tablet";
  return "phone";
}

export function useDeviceClass(): DeviceClass {
  const { width } = useWindowDimensions();
  return deviceClassForWidth(width);
}
