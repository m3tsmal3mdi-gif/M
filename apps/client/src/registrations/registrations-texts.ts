import { formatDate } from "../users/users-texts";

/**
 * Every text of the owner's registrations screen (P03-03, D-028), in one place. No design file
 * covers this screen: every text here is the writer's own wording, open to the manager's change.
 */
export const registrationsTexts = {
  title: "طلبات التسجيل",
  checkingSession: "جارٍ التحقق من الجلسة.",
  ownerOnly: "مراجعة طلبات التسجيل لواجهة المالك وحدها.",
  backToPortal: "العودة إلى واجهتك",
  intro: "طلاب سجّلوا بأنفسهم وينتظرون القبول. لا يدخل الطالب قبل أن تقبل طلبه.",
  loading: "جارٍ تحميل الطلبات.",
  emptyTitle: "لا توجد طلبات",
  emptyMessage: "لا ينتظر أي طالب القبول الآن.",
  offline: "تعذر الوصول إلى الخادم. تحقق من الاتصال ثم أعد المحاولة.",
  loadFailed: "تعذر تحميل الطلبات. حاول مرة أخرى.",
  actionFailed: "تعذر تنفيذ العملية. حاول مرة أخرى.",
  retry: "إعادة المحاولة",
  count: (total: number) => `عدد الطلبات: ${String(total)}`,
  previous: "السابق",
  next: "التالي",
  pageOf: (page: number, pages: number) => `الصفحة ${String(page)} من ${String(pages)}`,
  fields: {
    email: "البريد",
    method: "طريقة التسجيل",
    birthDate: "تاريخ الميلاد",
    gender: "الجنس",
    nationality: "الجنسية",
    phone: "الهاتف",
    createdAt: "تاريخ الطلب",
  },
  methods: { google: "حساب Google", password: "البريد وكلمة المرور" },
  genders: { male: "ذكر", female: "أنثى" },
  accept: "قبول",
  reject: "رفض",
  acceptLabel: (name: string) => `قبول طلب ${name}`,
  rejectLabel: (name: string) => `رفض طلب ${name}`,
  rejectSheetTitle: "رفض الطلب",
  rejectConfirm: (name: string) => `سيُرفض طلب ${name}، ولن يتمكن من الدخول بهذا الحساب.`,
  rejectSubmit: "رفض الطلب",
  cancel: "إلغاء",
  accepted: (name: string) => `قُبل ${name} طالباً، ويمكنه الدخول الآن.`,
  rejected: (name: string) => `رُفض طلب ${name}.`,
  formatDate,
} as const;
