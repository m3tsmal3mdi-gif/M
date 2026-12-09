import type { Prisma } from "@prisma/client";

/**
 * The seven levels of the academic structure (articles 31 to 35). Only their shape lives in the
 * code: every record is entered from the screens (D-022), so nothing here names a stage, year,
 * term, department, subject or book.
 */
export const LEVEL_KINDS = [
  "stage",
  "year",
  "term",
  "department",
  "subject",
  "offering",
  "book",
] as const;
export type LevelKind = (typeof LEVEL_KINDS)[number];

/** A stored row, as every level shares it. */
export interface LevelRow {
  readonly id: string;
  readonly position: number;
  readonly note: string | null;
  readonly name?: string;
  readonly [field: string]: unknown;
}

/**
 * The part of a Prisma model delegate the generic service uses. Each level's delegate is narrowed
 * to it in {@link delegateOf}; the field names passed in `where` and `data` come from the level's
 * spec below, never from a request.
 */
export interface LevelDelegate {
  findUnique(args: { where: { id: string } }): Promise<LevelRow | null>;
  findFirst(args: {
    where: Record<string, string>;
    orderBy: { position: "desc" };
    select: { position: true };
  }): Promise<{ position: number } | null>;
  findMany(args: {
    where: Record<string, string>;
    select: { id: true; position: true };
  }): Promise<{ id: string; position: number }[]>;
  count(args: { where: Record<string, string> }): Promise<number>;
  create(args: { data: Record<string, unknown> }): Promise<LevelRow>;
  update(args: { where: { id: string }; data: Record<string, unknown> }): Promise<LevelRow>;
  delete(args: { where: { id: string } }): Promise<unknown>;
}

export type Tx = Prisma.TransactionClient;

export function delegateOf(tx: Tx, kind: LevelKind): LevelDelegate {
  // Prisma's delegates are generic over their arguments; the service only calls them with the
  // plain shapes declared in LevelDelegate, which every academic model accepts.
  const delegates: Record<LevelKind, unknown> = {
    stage: tx.academicStage,
    year: tx.academicYear,
    term: tx.academicTerm,
    department: tx.department,
    subject: tx.subject,
    offering: tx.subjectOffering,
    book: tx.book,
  };
  return delegates[kind] as LevelDelegate;
}

export interface ChildRef {
  readonly kind: LevelKind;
  /** The child's column holding this level's id. */
  readonly field: string;
}

export interface LevelSpec {
  readonly kind: LevelKind;
  /** Written to the audit log (entityType). */
  readonly entityType: string;
  /** The column holding the parent's id, and the parent's level; none at the top. */
  readonly parent: { readonly field: string; readonly kind: LevelKind } | null;
  /** Whether the level has its own name (an offering takes its subject's). */
  readonly named: boolean;
  /** Levels whose records point to this one and block its deletion. */
  readonly children: readonly ChildRef[];
  /** Arabic messages shown to the user. */
  readonly messages: {
    readonly notFound: string;
    readonly hasDependents: string;
  };
}

export const LEVELS: Readonly<Record<LevelKind, LevelSpec>> = {
  stage: {
    kind: "stage",
    entityType: "academic_stage",
    parent: null,
    named: true,
    children: [{ kind: "year", field: "stageId" }],
    messages: {
      notFound: "المرحلة المطلوبة غير موجودة.",
      hasDependents: "لا يمكن حذف المرحلة لأن فيها سنوات. احذف سنواتها أولاً.",
    },
  },
  year: {
    kind: "year",
    entityType: "academic_year",
    parent: { field: "stageId", kind: "stage" },
    named: true,
    children: [{ kind: "term", field: "yearId" }],
    messages: {
      notFound: "السنة المطلوبة غير موجودة.",
      hasDependents: "لا يمكن حذف السنة لأن فيها فصولاً. احذف فصولها أولاً.",
    },
  },
  term: {
    kind: "term",
    entityType: "academic_term",
    parent: { field: "yearId", kind: "year" },
    named: true,
    children: [{ kind: "offering", field: "termId" }],
    messages: {
      notFound: "الفصل المطلوب غير موجود.",
      hasDependents: "لا يمكن حذف الفصل لأن فيه مواد مطروحة. احذف المواد المطروحة فيه أولاً.",
    },
  },
  department: {
    kind: "department",
    entityType: "department",
    parent: null,
    named: true,
    children: [{ kind: "subject", field: "departmentId" }],
    messages: {
      notFound: "القسم المطلوب غير موجود.",
      hasDependents: "لا يمكن حذف القسم لأن فيه مواد. احذف مواده أولاً.",
    },
  },
  subject: {
    kind: "subject",
    entityType: "subject",
    parent: { field: "departmentId", kind: "department" },
    named: true,
    children: [
      { kind: "offering", field: "subjectId" },
      { kind: "book", field: "subjectId" },
    ],
    messages: {
      notFound: "المادة المطلوبة غير موجودة.",
      hasDependents:
        "لا يمكن حذف المادة لأنها مطروحة في فصول أو لها كتب مقررة. احذف طرحها وكتبها أولاً.",
    },
  },
  offering: {
    kind: "offering",
    entityType: "subject_offering",
    parent: { field: "termId", kind: "term" },
    named: false,
    children: [],
    messages: {
      notFound: "طرح المادة المطلوب غير موجود.",
      hasDependents: "",
    },
  },
  book: {
    kind: "book",
    entityType: "book",
    parent: { field: "subjectId", kind: "subject" },
    named: true,
    children: [],
    messages: {
      notFound: "الكتاب المطلوب غير موجود.",
      hasDependents: "",
    },
  },
};
