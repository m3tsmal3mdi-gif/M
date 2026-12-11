import { RegistrationsScreen } from "../../../registrations/RegistrationsScreen";

/**
 * /portal/owner/registrations: students who registered themselves, waiting for the owner's
 * decision (D-028, P03-03). The shell refuses it to the other interfaces; the server checks every
 * call.
 */
export default function PortalRegistrations() {
  return <RegistrationsScreen />;
}
