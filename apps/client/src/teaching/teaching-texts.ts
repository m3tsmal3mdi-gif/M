import { noValue } from "../roles/role-homes";

/**
 * Every text of the course assignment pages (P04-02, D-030). No design file covers them: every
 * text here is the writer's own wording, open to the manager's change. Academic names come from
 * the plan entered in the system (article 33).
 */
export const teachingTexts = {
  title: "إسناد المقررات",
  intro: "أسند كل مادة مطروحة في فصل إلى معلّمها. لا يرى المعلم إلا المواد المسندة إليه.",
  loading: "جارٍ تحميل المواد والمعلمين.",
  emptyTitle: "لا توجد مواد مطروحة",
  emptyMessage: "أضف المواد المطروحة في الفصول من صفحة الخطة الدراسية أولاً.",
  noScopeTitle: "لا مواد في نطاقك",
  noScopeMessage:
    "لا تُعرض إلا المواد التي في نطاق إشرافك (مرحلة أو سنة أو قسم). يحدد المالك نطاقك من صفحة نطاقات الإشراف.",
  offline: "تعذر الوصول إلى الخادم. تحقق من الاتصال ثم أعد المحاولة.",
  loadFailed: "تعذر تحميل البيانات. حاول مرة أخرى.",
  actionFailed: "تعذر تنفيذ العملية. حاول مرة أخرى.",
  retry: "إعادة المحاولة",
  unknownSubject: noValue,
  noTeacher: "لم يُسند لمعلم بعد",
  assign: "إسناد معلم",
  assignTitle: (subject: string) => `إسناد «${subject}»`,
  noTeachers: "لا يوجد مستخدم بدور المعلم. امنح الدور من صفحة المستخدمين أولاً.",
  allAssigned: "كل المعلمين مُسندون إلى هذه المادة.",
  unassign: "إلغاء",
  unassignLabel: (teacher: string, subject: string) => `إلغاء إسناد «${subject}» إلى ${teacher}`,
  assigned: (teacher: string, subject: string) => `أُسندت «${subject}» إلى ${teacher}.`,
  unassigned: (teacher: string, subject: string) => `أُلغي إسناد «${subject}» إلى ${teacher}.`,
  close: "إغلاق",
  teachersLabel: "المعلمون",
  mine: {
    title: "مقرراتي",
    loading: "جارٍ تحميل مقرراتك.",
    emptyTitle: "لا توجد مقررات",
    emptyMessage: "لم تُسند إليك أي مادة بعد. تُسندها إدارة المعهد أو المشرف.",
    count: (total: number) => `عدد المقررات: ${String(total)}`,
  },
} as const;
