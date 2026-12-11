import type { Requester } from "../users/users-api";

/** GET /v1/teaching/assignments (D-030): every assignment, and everyone holding the teacher role. */
export interface TeachingOverview {
  assignments: { offeringId: string; teacherId: string }[];
  teachers: Teacher[];
  /** The offerings a supervisor works on (their scope, D-031); null for the owner. */
  offeringIds: string[] | null;
}

export interface Teacher {
  userId: string;
  email: string;
  name: string | null;
}

/** One subject assigned to the signed-in teacher, as GET /v1/teaching/mine returns it. */
export interface MyCourse {
  offeringId: string;
  subjectName: string;
  termName: string;
  yearName: string;
  stageName: string;
}

export function fetchTeachingOverview(request: Requester): Promise<TeachingOverview> {
  return request<TeachingOverview>("/v1/teaching/assignments");
}

export function assignTeacher(
  offeringId: string,
  teacherId: string,
  request: Requester,
): Promise<unknown> {
  return request("/v1/teaching/assignments", { method: "PUT", body: { offeringId, teacherId } });
}

export function unassignTeacher(
  offeringId: string,
  teacherId: string,
  request: Requester,
): Promise<unknown> {
  return request(
    `/v1/teaching/assignments/${encodeURIComponent(offeringId)}/${encodeURIComponent(teacherId)}`,
    { method: "DELETE" },
  );
}

export function fetchMyCourses(request: Requester): Promise<MyCourse[]> {
  return request<MyCourse[]>("/v1/teaching/mine");
}

/** How a teacher is named on screen: their Google name, else their email. */
export function teacherLabel(teacher: Teacher): string {
  return teacher.name ?? teacher.email;
}
