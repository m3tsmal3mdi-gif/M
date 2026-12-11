import { Redirect, Slot, useLocalSearchParams } from "expo-router";

import { isRole } from "../../../auth/roles";
import { PortalLayout } from "../../../portal/PortalLayout";

/** /portal/<role>/…: the portal shell of one interface around its pages (T01-12). */
export default function PortalRoute() {
  const { role } = useLocalSearchParams<{ role: string }>();
  if (!isRole(role)) return <Redirect href="/" />;
  return (
    <PortalLayout role={role}>
      <Slot />
    </PortalLayout>
  );
}
