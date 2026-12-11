import type { ScopeKind } from "./supervision-api";

/**
 * Every text of the supervision scopes page (P04-03, D-031). No design file covers it: every text
 * here is the writer's own wording, open to the manager's change. Stage, year and department
 * names come from the plan entered in the system (article 33).
 */
export const supervisionTexts = {
  title: "نطاقات الإشراف",
  intro:
    "حدّد لكل مشرف ما يشرف عليه: مرحلة أو سنة (دفعة) أو قسماً. لا يعمل المشرف إلا في نطاقه.",
  loading: "جارٍ تحميل المشرفين ونطاقاتهم.",
  offline: "تعذر الوصول إلى الخادم. تحقق من الاتصال ثم أعد المحاولة.",
  loadFailed: "تعذر تحميل البيانات. حاول مرة أخرى.",
  actionFailed: "تعذر تنفيذ العملية. حاول مرة أخرى.",
  retry: "إعادة المحاولة",
  emptyTitle: "لا يوجد مشرفون",
  emptyMessage: "امنح دور المشرف لمستخدم من صفحة المستخدمين أولاً.",
  noScope: "لم يُحدَّد نطاقه بعد",
  add: "إضافة إلى النطاق",
  remove: "إزالة",
  removeLabel: (item: string, supervisor: string) => `إزالة «${item}» من نطاق ${supervisor}`,
  scopeLabel: "النطاق",
  kinds: { stage: "مرحلة", year: "سنة (دفعة)", department: "قسم" } satisfies Record<
    ScopeKind,
    string
  >,
  item: (kind: ScopeKind, name: string) =>
    `${{ stage: "مرحلة", year: "سنة", department: "قسم" }[kind]}: ${name}`,
  chooseKind: "ماذا يشمل النطاق؟",
  chooseTarget: "اختر من الخطة الدراسية",
  noTargets: "لا يوجد في الخطة الدراسية ما يُختار. أضفه من صفحة الخطة أولاً.",
  back: "رجوع",
  close: "إغلاق",
  addTitle: (supervisor: string) => `نطاق ${supervisor}`,
  added: (item: string, supervisor: string) => `أُضيف «${item}» إلى نطاق ${supervisor}.`,
  removed: (item: string, supervisor: string) => `أُزيل «${item}» من نطاق ${supervisor}.`,
} as const;
