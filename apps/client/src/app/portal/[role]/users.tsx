import { UsersScreen } from "../../../users/UsersScreen";

/**
 * /portal/owner/users: the users and their roles, for the owner only (D-017, T01-11). The shell
 * refuses it to the other interfaces, and the server checks every call.
 */
export default function PortalUsers() {
  return <UsersScreen />;
}
