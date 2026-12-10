import { PortalPage } from "./PortalPage";
import { usePortal } from "./PortalLayout";
import { portalTexts } from "./portal-texts";

/**
 * The home page of every interface: a welcome with the user's name, nothing else (T01-12). No
 * statistics or cards until their content is approved (articles 21 and 33).
 */
export function HomePage() {
  const { session } = usePortal();
  const welcome = portalTexts.home.welcome;
  return (
    <PortalPage title={session.name === undefined ? welcome : `${welcome}، ${session.name}`} />
  );
}
