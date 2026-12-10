/**
 * Every text of the student interface (P03-01), in one place. Unless marked otherwise, each text
 * is taken word for word from the supervisor's design file for the student portal
 * (docs/design/student-reference/index.html). Academic names never live here: they come from the
 * plan entered in the system (article 33).
 */
export const studentTexts = {
  journey: {
    title: "رحلتك العلمية",
  },
  stage: {
    details: "عرض التفاصيل",
    /** Counts from the plan: «4 سنوات · 12 فصلًا» in the design file. */
    years: (count: number) =>
      `${String(count)} ${count === 1 ? "سنة" : count === 2 ? "سنتان" : count <= 10 ? "سنوات" : "سنة"}`,
    terms: (count: number) =>
      `${String(count)} ${count === 1 ? "فصل" : count === 2 ? "فصلان" : count <= 10 ? "فصول" : "فصلًا"}`,
    subjects: (count: number) =>
      `${String(count)} ${count === 1 ? "مادة" : count === 2 ? "مادتان" : count <= 10 ? "مواد" : "مادة"}`,
  },
  stageSheet: {
    tabDepartments: "الأقسام والمواد",
    tabPlan: "الخطة الدراسية",
    books: "الكتب",
  },
  tasks: {
    title: "مهامي الآن",
  },
  quick: {
    title: "الوصول السريع",
  },
  /** The modules of the student portal, as named in the design file's menu. */
  modules: {
    quran: { tile: "القرآن الكريم", title: "القرآن الكريم" },
    sunnah: { tile: "السنة النبوية", title: "السنة النبوية" },
    tasks: { tile: "المهام", title: "المهام والتكليفات" },
    schedule: { tile: "الجدول", title: "الجدول الدراسي" },
    attendance: { tile: "الحضور", title: "الحضور والغياب" },
    exams: { tile: "التقييمات", title: "التقييمات والاختبارات" },
    announcements: { tile: "الإعلانات", title: "الإعلانات والتنبيهات" },
    profile: { tile: "ملفي", title: "الملف الشخصي" },
  },
  profile: {
    academic: "المعلومات الأكاديمية",
    /** Not in the design file: the field names of the session the profile shows. */
    name: "الاسم",
    interface: "الواجهة",
    roles: "أدوارك في المعهد",
  },
} as const;

export type ModuleKey = keyof typeof studentTexts.modules;
