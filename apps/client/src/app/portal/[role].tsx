import { Redirect, useLocalSearchParams } from "expo-router";

import { PortalScreen } from "../../auth/PortalScreen";
import { isRole } from "../../auth/roles";

/** /portal/<role>: the signed-in page of one interface. */
export default function Portal() {
  const { role } = useLocalSearchParams<{ role: string }>();
  if (!isRole(role)) return <Redirect href="/" />;
  return <PortalScreen role={role} />;
}
