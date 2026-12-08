import { Role } from "@prisma/client";

export { Role };

/** The four roles of the constitution (article 3), in the order the sign-in screen shows them. */
export const ROLES: readonly Role[] = [Role.owner, Role.supervisor, Role.teacher, Role.student];

/** Names of the roles as the constitution writes them (D-008). */
export const ROLE_NAMES: Readonly<Record<Role, string>> = {
  owner: "المالك",
  supervisor: "المشرف",
  teacher: "المعلم",
  student: "الطالب",
};

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}
