import { NotBuiltPage } from "../../../portal/NotBuiltPage";

/**
 * /portal/owner/users: the users and their roles, for the owner only (D-017). Built by T01-11,
 * which replaces this file; until then «لا توجد بيانات». The shell already refuses it to the
 * other interfaces.
 */
export default function PortalUsers() {
  return <NotBuiltPage item="users" />;
}
