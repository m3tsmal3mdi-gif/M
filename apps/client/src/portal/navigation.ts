import { roles, type Role } from "../auth/roles";
import { portalTexts } from "./portal-texts";

/**
 * The portal's navigation, defined once for every interface (T01-12). Each item names the
 * interfaces that show it. A page that is not built yet shows «لا توجد بيانات» (article 33).
 *
 * - home: every interface.
 * - plan: every interface but the student's, who reads it from the stages on their page.
 * - users: the owner only (D-017). Its page is filled by T01-11.
 * - registrations: the owner only (D-028), the students waiting for acceptance (P03-03).
 * - teaching: the owner and the supervisor assign subjects to teachers (D-030, P04-02).
 * - courses: the teacher's own subjects (D-030, P04-02).
 * - supervision: the owner sets each supervisor's scope (D-031, P04-03).
 */
export interface NavItem {
  key: "home" | "plan" | "users" | "registrations" | "teaching" | "courses" | "supervision";
  label: string;
  /** Path under /portal/<role>; empty for the interface's home page. */
  segment: "" | "plan" | "users" | "registrations" | "teaching" | "courses" | "supervision";
  roles: readonly Role[];
}

export const navItems: readonly NavItem[] = [
  { key: "home", label: portalTexts.nav.home, segment: "", roles },
  { key: "courses", label: portalTexts.nav.courses, segment: "courses", roles: ["teacher"] },
  // The student reads the plan from the stages on their single page (12-12-2026).
  {
    key: "plan",
    label: portalTexts.nav.plan,
    segment: "plan",
    roles: ["owner", "supervisor", "teacher"],
  },
  {
    key: "teaching",
    label: portalTexts.nav.teaching,
    segment: "teaching",
    roles: ["owner", "supervisor"],
  },
  {
    key: "supervision",
    label: portalTexts.nav.supervision,
    segment: "supervision",
    roles: ["owner"],
  },
  { key: "users", label: portalTexts.nav.users, segment: "users", roles: ["owner"] },
  {
    key: "registrations",
    label: portalTexts.nav.registrations,
    segment: "registrations",
    roles: ["owner"],
  },
];

/** The items shown in one interface, in order. */
export function navItemsFor(role: Role): NavItem[] {
  return navItems.filter((item) => item.roles.includes(role));
}

/** The address of an item in one interface, e.g. /portal/owner/users. */
export function hrefOf(role: Role, item: Pick<NavItem, "segment">): string {
  return item.segment === "" ? `/portal/${role}` : `/portal/${role}/${item.segment}`;
}

/**
 * The item whose page is open, from the current path (/portal/<role>/<segment>), or null when the
 * path is not one of the navigation's pages.
 */
export function itemAt(pathname: string): NavItem | null {
  const parts = pathname.split("/").filter((part) => part !== "");
  if (parts[0] !== "portal" || parts.length < 2 || parts.length > 3) return null;
  const segment = parts[2] ?? "";
  return navItems.find((item) => item.segment === segment) ?? null;
}
