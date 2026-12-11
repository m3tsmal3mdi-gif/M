import { useCallback, useEffect, useState } from "react";

import { ApiError, NetworkError } from "../auth/api";
import { useSession } from "../auth/session";

/**
 * The study plan as GET /v1/academic/plan returns it (T02-01). Every name comes from the data
 * entered by the owner or the supervisor; nothing academic is written in the client (article 33).
 */
interface Entry {
  id: string;
  position: number;
  note: string | null;
}
export interface PlanOffering extends Entry {
  subjectId: string;
}
export interface PlanTerm extends Entry {
  name: string;
  offerings: PlanOffering[];
}
export interface PlanYear extends Entry {
  name: string;
  terms: PlanTerm[];
}
export interface PlanStage extends Entry {
  name: string;
  years: PlanYear[];
}
export interface PlanBook extends Entry {
  name: string;
}
export interface PlanSubject extends Entry {
  name: string;
  departmentId: string;
  books: PlanBook[];
}
export interface PlanDepartment extends Entry {
  name: string;
  subjects: PlanSubject[];
}
export interface Plan {
  stages: PlanStage[];
  departments: PlanDepartment[];
}

export type PlanState =
  { status: "loading" } | { status: "offline" | "error" } | { status: "ready"; plan: Plan };

type Raw = Record<string, unknown>;
const isObject = (value: unknown): value is Raw => typeof value === "object" && value !== null;
const listOf = (value: Raw, key: string): unknown[] | null =>
  Array.isArray(value[key]) ? (value[key] as unknown[]) : null;

/** Reads one entry; null when it lacks an id or a position. */
function entry(value: unknown): (Entry & { raw: Raw }) | null {
  if (!isObject(value) || typeof value.id !== "string" || typeof value.position !== "number") {
    return null;
  }
  const note = typeof value.note === "string" ? value.note : null;
  return { id: value.id, position: value.position, note, raw: value };
}

/** Reads a list with a reader for its items; null when the list or any item is not valid. */
function readAll<T>(value: Raw, key: string, read: (item: unknown) => T | null): T[] | null {
  const items = listOf(value, key);
  if (items === null) return null;
  const read_ = items.map(read);
  return read_.every((item): item is T => item !== null) ? read_ : null;
}

function named<T extends object>(
  value: unknown,
  rest: (raw: Raw) => T | null,
): (Entry & { name: string } & T) | null {
  const base = entry(value);
  if (base === null || typeof base.raw.name !== "string") return null;
  const more = rest(base.raw);
  if (more === null) return null;
  return { id: base.id, position: base.position, note: base.note, name: base.raw.name, ...more };
}

const readOffering = (value: unknown): PlanOffering | null => {
  const base = entry(value);
  if (base === null || typeof base.raw.subjectId !== "string") return null;
  return { id: base.id, position: base.position, note: base.note, subjectId: base.raw.subjectId };
};
const readTerm = (value: unknown): PlanTerm | null =>
  named(value, (raw) => {
    const offerings = readAll(raw, "offerings", readOffering);
    return offerings === null ? null : { offerings };
  });
const readYear = (value: unknown): PlanYear | null =>
  named(value, (raw) => {
    const terms = readAll(raw, "terms", readTerm);
    return terms === null ? null : { terms };
  });
const readStage = (value: unknown): PlanStage | null =>
  named(value, (raw) => {
    const years = readAll(raw, "years", readYear);
    return years === null ? null : { years };
  });
const readBook = (value: unknown): PlanBook | null => named(value, () => ({}));
const readSubject = (value: unknown): PlanSubject | null =>
  named(value, (raw) => {
    const books = readAll(raw, "books", readBook);
    return books === null || typeof raw.departmentId !== "string"
      ? null
      : { departmentId: raw.departmentId, books };
  });
const readDepartment = (value: unknown): PlanDepartment | null =>
  named(value, (raw) => {
    const subjects = readAll(raw, "subjects", readSubject);
    return subjects === null ? null : { subjects };
  });

/** Keeps only an answer shaped like a plan, so a wrong answer is an error and not a crash. */
export function parsePlan(value: unknown): Plan | null {
  if (!isObject(value)) return null;
  const stages = readAll(value, "stages", readStage);
  const departments = readAll(value, "departments", readDepartment);
  return stages === null || departments === null ? null : { stages, departments };
}

/** Loads the plan once, with a retry for the error states (article 29). */
export function usePlan(): { state: PlanState; reload: () => void } {
  const { get, recheck } = useSession();
  const [state, setState] = useState<PlanState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    get<unknown>("/v1/academic/plan").then(
      (answer) => {
        if (!active) return;
        const plan = parsePlan(answer);
        setState(plan === null ? { status: "error" } : { status: "ready", plan });
      },
      (error: unknown) => {
        if (!active) return;
        // An expired session: ask for it again, so the shell returns to sign-in.
        if (error instanceof ApiError && error.status === 401) recheck();
        const offline = error instanceof NetworkError;
        setState({ status: offline ? "offline" : "error" });
      },
    );
    return () => {
      active = false;
    };
  }, [get, recheck, attempt]);

  const reload = useCallback(() => {
    setState({ status: "loading" });
    setAttempt((value) => value + 1);
  }, []);
  return { state, reload };
}

/** The subjects of the plan by id, to name the subjects offered in a term. */
export function subjectsById(plan: Plan): Map<string, PlanSubject> {
  return new Map(
    plan.departments.flatMap((department) =>
      department.subjects.map((subject) => [subject.id, subject] as const),
    ),
  );
}

/** Counts shown on a stage card: only what the plan holds, never a fixed number. */
export function stageCounts(stage: PlanStage): { years: number; terms: number; subjects: number } {
  const terms = stage.years.flatMap((year) => year.terms);
  const subjects = new Set(terms.flatMap((term) => term.offerings.map((o) => o.subjectId)));
  return { years: stage.years.length, terms: terms.length, subjects: subjects.size };
}
