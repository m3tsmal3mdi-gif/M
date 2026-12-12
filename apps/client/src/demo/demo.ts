import { Platform } from "react-native";

import { isRole, type Role } from "../auth/roles";
import demoPlan from "./demo-plan.json";

/**
 * Demo mode of the web preview: shows the four interfaces with made-up data, without signing in.
 * Only in builds made with EXPO_PUBLIC_DEV_PREVIEW=1 (and in development). Nothing reaches the
 * server: every API call is answered here, and changes are refused. The role lives in the tab's
 * sessionStorage, so closing the tab ends the demo.
 */
export const isDemoAvailable =
  Platform.OS === "web" && (__DEV__ || process.env.EXPO_PUBLIC_DEV_PREVIEW === "1");

const KEY = "almanarah-demo-role";

function storage(): Storage | null {
  return isDemoAvailable && typeof sessionStorage !== "undefined" ? sessionStorage : null;
}

/** The interface being demonstrated, or null outside the demo. */
export function demoRole(): Role | null {
  const value = storage()?.getItem(KEY);
  return isRole(value) ? value : null;
}

export function startDemo(role: Role): void {
  storage()?.setItem(KEY, role);
}

export function endDemo(): void {
  storage()?.removeItem(KEY);
}

export const DEMO_REFUSAL = "هذا عرض تجريبي ببيانات وهمية، فلا تُحفظ فيه أي تغييرات.";

/** Every offering of the demo plan with the names a teacher's course list shows. */
const courses = demoPlan.stages.flatMap((stage) =>
  stage.years.flatMap((year) =>
    year.terms.flatMap((term) =>
      term.offerings.map((offering) => ({
        offeringId: offering.id,
        subjectName:
          demoPlan.departments
            .flatMap((department) => department.subjects)
            .find((subject) => subject.id === offering.subjectId)?.name ?? "",
        termName: term.name,
        yearName: year.name,
        stageName: stage.name,
        stageId: stage.id,
      })),
    ),
  ),
);

/** The first stage that has subjects: the demo supervisor's scope. */
const scopeStageId = courses[0]?.stageId ?? "";
const demoScope = {
  id: "demo-scope",
  supervisorId: "demo-p1",
  kind: "stage",
  targetId: scopeStageId,
};
/** The demo teacher teaches the first subject. */
const firstCourse = courses[0];

const demoTeacher = { userId: "demo-t1", email: "teacher@example.org", name: "معلم تجريبي" };
const demoSupervisor = { userId: "demo-p1", email: "supervisor@example.org", name: "مشرف تجريبي" };

/**
 * Answers an API call in demo mode: `{ body }` for a read, `{ refused: true }` for a change.
 * Sign-out ends the demo.
 */
export function demoAnswer(
  role: Role,
  path: string,
  method: string,
): { body: unknown } | { refused: true } {
  const route = path.split("?")[0] ?? path;
  if (route === "/v1/identity/sign-out") {
    endDemo();
    return { body: undefined };
  }
  if (method !== "GET") return { refused: true };

  switch (route) {
    case "/v1/identity/session":
      return {
        body: {
          userId: `demo-${role}`,
          role,
          roles: [role],
          expiresAt: "2099-01-01T00:00:00Z",
          name: "مستخدم تجريبي",
        },
      };
    case "/v1/academic/plan":
      return { body: demoPlan };
    case "/v1/access/users":
      return {
        body: {
          items: [
            { ...demoTeacher, roles: ["teacher"], lastSignInAt: "2026-12-10T08:00:00Z" },
            { ...demoSupervisor, roles: ["supervisor"], lastSignInAt: null },
          ],
          page: 1,
          pageSize: 20,
          total: 2,
        },
      };
    case "/v1/registration/students":
      return {
        body: {
          items: [
            {
              userId: "demo-s1",
              email: "student@example.org",
              method: "password",
              fullName: "طالب تجريبي",
              birthDate: "2005-03-14",
              gender: "male",
              nationality: "اليمن",
              phone: "+967771234567",
              status: "pending",
              createdAt: "2026-12-10T08:00:00Z",
            },
          ],
          page: 1,
          pageSize: 20,
          total: 1,
        },
      };
    case "/v1/teaching/assignments":
      return {
        body: {
          assignments: firstCourse
            ? [{ offeringId: firstCourse.offeringId, teacherId: demoTeacher.userId }]
            : [],
          teachers: [demoTeacher],
          offeringIds:
            role === "owner"
              ? null
              : courses
                  .filter((course) => course.stageId === scopeStageId)
                  .map((c) => c.offeringId),
        },
      };
    case "/v1/teaching/mine":
      return {
        body: firstCourse ? [{ ...firstCourse, stageId: undefined }] : [],
      };
    case "/v1/supervision/scopes":
      return { body: { scopes: [demoScope], supervisors: [demoSupervisor] } };
    case "/v1/supervision/mine":
      return { body: [demoScope] };
    default:
      return { body: undefined };
  }
}
