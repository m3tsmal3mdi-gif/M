import { usePortal } from "../../../portal/PortalLayout";
import { RoleHome } from "../../../roles/RoleHome";
import { StudentHome } from "../../../student/StudentHome";

/**
 * /portal/<role>: the interface's home page, after the supervisor's design files: the student's
 * (P03-01), and the teacher's, supervisor's and owner's (P04-01).
 */
export default function PortalHome() {
  const { role } = usePortal();
  return role === "student" ? <StudentHome /> : <RoleHome role={role} />;
}
