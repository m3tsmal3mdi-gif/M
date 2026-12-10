import { LEVELS, type LevelKind, type LevelRow } from "./academic-levels";
import type { PlanRecords } from "./academic.service";
import type {
  BookView,
  DepartmentView,
  OfferingView,
  PlanView,
  StageView,
  SubjectView,
  TermView,
  YearView,
} from "./academic.dto";

/** The view of each level's records. */
export interface ViewOf {
  stage: StageView;
  year: YearView;
  term: TermView;
  department: DepartmentView;
  subject: SubjectView;
  offering: OfferingView;
  book: BookView;
}

/**
 * The public fields of a record: its id, parent, name (if any), position and note. Which fields
 * a level has is set by its spec, so the result is typed by the level's view.
 */
export function toView<K extends LevelKind>(kind: K, row: LevelRow): ViewOf[K] {
  const spec = LEVELS[kind];
  const view: Record<string, unknown> = { id: row.id };
  if (spec.parent !== null) {
    view[spec.parent.field] = row[spec.parent.field];
  }
  if (kind === "offering") {
    view.subjectId = row.subjectId;
  }
  if (spec.named) {
    view.name = row.name;
  }
  return { ...view, position: row.position, note: row.note } as unknown as ViewOf[K];
}

/** Groups rows (already in order) by the id of their parent. */
function byParent<K extends LevelKind>(
  kind: K,
  rows: readonly LevelRow[],
): Map<string, ViewOf[K][]> {
  const field = LEVELS[kind].parent?.field;
  const groups = new Map<string, ViewOf[K][]>();
  if (field === undefined) {
    return groups;
  }
  for (const row of rows) {
    const parentId = row[field] as string;
    const group = groups.get(parentId) ?? [];
    group.push(toView(kind, row));
    groups.set(parentId, group);
  }
  return groups;
}

/** Assembles the stored records into the nested plan the screens show. */
export function planOf(records: PlanRecords): PlanView {
  const years = byParent("year", records.years);
  const terms = byParent("term", records.terms);
  const offerings = byParent("offering", records.offerings);
  const subjects = byParent("subject", records.subjects);
  const books = byParent("book", records.books);
  const nest = <T>(groups: Map<string, T[]>, parentId: string): T[] => groups.get(parentId) ?? [];

  // toView and nest return fresh plain objects, so the children are attached to them in place.
  return {
    stages: records.stages.map((stage) =>
      Object.assign(toView("stage", stage), {
        years: nest(years, stage.id).map((year) =>
          Object.assign(year, {
            terms: nest(terms, year.id).map((term) =>
              Object.assign(term, { offerings: nest(offerings, term.id) }),
            ),
          }),
        ),
      }),
    ),
    departments: records.departments.map((department) =>
      Object.assign(toView("department", department), {
        subjects: nest(subjects, department.id).map((subject) =>
          Object.assign(subject, { books: nest(books, subject.id) }),
        ),
      }),
    ),
  };
}
