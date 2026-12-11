import { roleNames, type Role } from "../auth/roles";

/**
 * Every text of the users screen in one file, so it is easy to review and change. Messages the
 * server sends, such as the refusal to revoke the last owner, are shown as the server words them.
 */
export const usersTexts = {
  title: "المستخدمون",
  checkingSession: "جارٍ التحقق من الجلسة.",
  ownerOnly: "إدارة المستخدمين لواجهة المالك وحدها.",
  backToPortal: "العودة إلى واجهتك",
  searchLabel: "البحث بالاسم أو البريد",
  searchPlaceholder: "جزء من الاسم أو البريد",
  grantAction: "منح دور",
  loading: "جارٍ تحميل المستخدمين.",
  emptyTitle: "لا يوجد مستخدمون",
  emptyMessage: "لم يُسجَّل أي مستخدم بعد. امنح دوراً ببريد الشخص ليُسجَّل.",
  noMatchesTitle: "لا نتائج",
  noMatchesMessage: "لا يوجد مستخدم يطابق البحث. جرّب جزءاً آخر من البريد.",
  loadFailed: "تعذر تحميل المستخدمين. حاول مرة أخرى.",
  offline: "تعذر الوصول إلى الخادم. تحقق من الاتصال ثم أعد المحاولة.",
  retry: "إعادة المحاولة",
  count: (total: number) => `عدد المستخدمين: ${String(total)}`,
  noRoles: "لا أدوار",
  rolesLabel: "الأدوار",
  neverSignedIn: "لم يدخل بعد",
  lastSignIn: (date: string) => `آخر دخول: ${date}`,
  revokeShort: "سحب",
  revokeLabel: (role: Role, email: string) => `سحب دور «${roleNames[role]}» من ${email}`,
  previous: "السابق",
  next: "التالي",
  pageOf: (page: number, pages: number) => `الصفحة ${String(page)} من ${String(pages)}`,
  grantSheetTitle: "منح دور",
  emailLabel: "البريد",
  emailHint: "بريد حساب Google للشخص. إن لم يكن مسجلاً يُسجَّل به.",
  emailInvalid: "أدخل بريداً صحيحاً.",
  roleLabel: "الدور",
  roleMissing: "اختر الدور.",
  grantSubmit: "منح الدور",
  granted: (role: Role, email: string) => `مُنح دور «${roleNames[role]}» لـ ${email}.`,
  revokeSheetTitle: "سحب دور",
  revokeConfirm: (role: Role, email: string) =>
    `سيُسحب دور «${roleNames[role]}» من ${email}، وتُغلق جلساته المفتوحة في هذه الواجهة.`,
  revokeSubmit: "سحب الدور",
  revoked: (role: Role, email: string) => `سُحب دور «${roleNames[role]}» من ${email}.`,
  cancel: "إلغاء",
  close: "إغلاق",
  actionFailed: "تعذر تنفيذ العملية. حاول مرة أخرى.",
} as const;

const dateFormat = new Intl.DateTimeFormat("ar", {
  year: "numeric",
  month: "long",
  day: "numeric",
  calendar: "gregory",
  numberingSystem: "latn",
});

/** A date as the screen shows it: Gregorian, Arabic month names, Latin digits. */
export function formatDate(iso: string): string {
  return dateFormat.format(new Date(iso));
}
