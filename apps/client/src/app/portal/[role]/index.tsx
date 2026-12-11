import { HomePage } from "../../../portal/HomePage";
import { usePortal } from "../../../portal/PortalLayout";
import { StudentHome } from "../../../student/StudentHome";

/** /portal/<role>: the interface's home page; the student's is built after its design (P03-01). */
export default function PortalHome() {
  const { role } = usePortal();
  return role === "student" ? <StudentHome /> : <HomePage />;
}
