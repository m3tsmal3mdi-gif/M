/**
 * The four interfaces of the sign-in screen, with the role names of the constitution (article 3,
 * D-008). Choosing one grants nothing: the server checks the account holds that role.
 */
export const roles = ["owner", "supervisor", "teacher", "student"] as const;
export type Role = (typeof roles)[number];

export const roleNames: Record<Role, string> = {
  owner: "المالك",
  supervisor: "المشرف",
  teacher: "المعلم",
  student: "الطالب",
};

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (roles as readonly string[]).includes(value);
}
