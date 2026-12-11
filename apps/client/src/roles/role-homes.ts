import type { Role } from "../auth/roles";
import type { NavItem } from "../portal/navigation";
import type { IconName } from "../student/icons";

/**
 * The home pages of the teacher, supervisor and owner (P04-01, D-032), after the supervisor's
 * design files (docs/design/teacher-reference/, supervisor-reference/ and owner-reference/) and
 * their written explanation. Unless marked otherwise, each text is taken word for word from them.
 * Their names, numbers, percentages and trends are examples and are not copied (article 33).
 */

/** A count shown on the home page, and where it comes from. */
export type StatSource =
  /** Subjects in the plan entered in the system. */
  | "plan-subjects"
  /** Terms in the plan entered in the system. */
  | "plan-terms"
  /** Subjects assigned to the signed-in teacher (P04-02, D-030). */
  | "my-courses"
  /** Not in the system yet: shows «—». */
  | "none";

export interface Stat {
  key: string;
  label: string;
  icon: IconName;
  source: StatSource;
}

/**
 * Where a section leads: a page of the portal, the profile, or nothing yet (its sheet says
 * «لا توجد بيانات» until the section's data is specified and built).
 */
export type SectionTarget = { page: Exclude<NavItem["segment"], ""> } | "profile" | null;

export interface Section {
  key: string;
  title: string;
  /** The owner's design describes each central department; the others have no description. */
  description?: string;
  icon: IconName;
  target: SectionTarget;
}

export interface RoleHomeTexts {
  /** The line under the welcome, from the design file. */
  intro?: string;
  stats: readonly Stat[];
  sectionsTitle: string;
  /** Rows with descriptions (the owner's central departments) or tiles (the others). */
  layout: "rows" | "tiles";
  sections: readonly Section[];
}

export const roleHomes: Record<Exclude<Role, "student">, RoleHomeTexts> = {
  teacher: {
    intro: "هنا يمكنك متابعة مقرراتك وطلابك وإدارة مهامك التعليمية بكل يسر واحترافية.",
    stats: [
      // Courses come from the teacher's assignments (P04-02, D-030); students are not in yet.
      { key: "courses", label: "عدد المقررات", icon: "book", source: "my-courses" },
      { key: "students", label: "عدد الطلاب", icon: "users", source: "none" },
      { key: "activities", label: "الأنشطة القادمة", icon: "calendar", source: "none" },
    ],
    sectionsTitle: "القائمة الرئيسية",
    layout: "tiles",
    sections: [
      { key: "courses", title: "مقرراتي", icon: "book", target: { page: "courses" } },
      { key: "students", title: "طلابي", icon: "users", target: null },
      { key: "attendance", title: "الحضور والغياب", icon: "attend", target: null },
      { key: "exams", title: "التقييمات والاختبارات", icon: "tasks", target: null },
      { key: "followup", title: "المتابعة التعليمية", icon: "chart", target: null },
      { key: "announcements", title: "الإعلانات والتنبيهات", icon: "bell", target: null },
      { key: "profile", title: "الملف الشخصي", icon: "user", target: "profile" },
    ],
  },
  supervisor: {
    stats: [
      // Students and teachers in the supervisor's scope follow P04-03 (D-031).
      { key: "students", label: "عدد الطلاب", icon: "users", source: "none" },
      { key: "teachers", label: "عدد المدرسين", icon: "user", source: "none" },
      { key: "subjects", label: "المقررات الدراسية", icon: "book", source: "plan-subjects" },
      { key: "terms", label: "الفصول الدراسية", icon: "calendar", source: "plan-terms" },
    ],
    sectionsTitle: "الأقسام",
    layout: "tiles",
    sections: [
      // Section names from the written explanation: «إدارة الطلاب» where the design says «الطلاب».
      { key: "students", title: "إدارة الطلاب", icon: "users", target: null },
      { key: "teachers", title: "إدارة المدرسين", icon: "user", target: null },
      { key: "academic", title: "الإشراف الأكاديمي", icon: "shield", target: { page: "plan" } },
      { key: "attendance", title: "الحضور والغياب", icon: "attend", target: null },
      { key: "results", title: "النتائج والتقييمات", icon: "exams", target: null },
      { key: "reports", title: "التقارير والإحصائيات", icon: "chart", target: null },
      { key: "announcements", title: "الإعلانات والتنبيهات", icon: "bell", target: null },
      { key: "profile", title: "الملف الشخصي", icon: "user", target: "profile" },
    ],
  },
  owner: {
    intro: "نظرة شاملة على إدارة المعهد ومتابعة أعماله",
    stats: [
      // Counts by role follow the users list (T01-11).
      { key: "students", label: "إجمالي الطلاب", icon: "users", source: "none" },
      { key: "teachers", label: "المدرسون", icon: "user", source: "none" },
      { key: "supervisors", label: "المشرفون", icon: "shield", source: "none" },
      { key: "subjects", label: "المقررات", icon: "book", source: "plan-subjects" },
    ],
    sectionsTitle: "الإدارات المركزية",
    layout: "rows",
    sections: [
      {
        key: "indicators",
        title: "لوحة المؤشرات",
        description: "حالة المعهد، الإحصائيات، مؤشرات الأداء والتنبيهات",
        icon: "grid",
        target: null,
      },
      {
        key: "users",
        title: "إدارة المستخدمين",
        description: "الطلاب، المدرسون، المشرفون، الحسابات والصلاحيات",
        icon: "users",
        target: { page: "users" },
      },
      {
        key: "academic",
        title: "الإدارة الأكاديمية",
        description: "المراحل، السنوات، الفصول، المقررات والهيكل الأكاديمي",
        icon: "layers",
        target: { page: "plan" },
      },
      {
        key: "teaching",
        title: "الإدارة التعليمية",
        description: "الحضور والغياب، النتائج، التقييمات ومتابعة التقدم",
        icon: "tasks",
        target: null,
      },
      {
        key: "reports",
        title: "التقارير والإحصائيات",
        description: "تقارير عامة وأكاديمية وإدارية ومؤشرات الأداء",
        icon: "chart",
        target: null,
      },
      {
        key: "announcements",
        title: "الإعلانات والإشعارات",
        description: "إدارة الإعلانات العامة والتنبيهات والإشعارات",
        icon: "megaphone",
        target: null,
      },
      {
        key: "settings",
        title: "إعدادات النظام",
        description: "الإعدادات العامة، الصلاحيات وسجل العمليات",
        icon: "gear",
        target: null,
      },
    ],
  },
};

/** Not in the design files: the value of a count that is not in the system yet. */
export const noValue = "—";
