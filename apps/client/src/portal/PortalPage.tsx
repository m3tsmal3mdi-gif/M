import { Screen, type ScreenProps } from "../components";
import { useDeviceClass } from "../theme/layout";

/**
 * A page inside the portal shell. The header pads the top inset; on phones the bottom
 * navigation pads the bottom one, so the page pads only what is left.
 */
export function PortalPage(props: Omit<ScreenProps, "edges">) {
  const phone = useDeviceClass() === "phone";
  return <Screen {...props} edges={phone ? ["left", "right"] : ["bottom", "left", "right"]} />;
}
