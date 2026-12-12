/**
 * Every text of the portal shell (T01-12), in one place so that wording can be changed without
 * touching the layout. Each entry says where it comes from. The institute's name and the logo's
 * label are shared with the sign-in screen (sign-in-texts.ts); the interface names live in
 * roles.ts.
 */
export const portalTexts = {
  header: {
    /** Heading of the user's area in the header: the current interface, e.g. «واجهة المالك». */
    interfacePrefix: "واجهة",
    /** From the portal page before T01-12. */
    signOut: "تسجيل الخروج",
    /** Function name from the T01-12 task card (D-013). */
    switchInterface: "التبديل بين الواجهات",
  },
  switchSheet: {
    /** Function name from the T01-12 task card (D-013). */
    title: "التبديل بين الواجهات",
    /**
     * D-013: the interface is chosen at sign-in; switching without signing in again is a proposal
     * not yet approved. So switching signs out and opens sign-in with the chosen interface.
     */
    // Drafted by the writer for the manager's approval: the user must know the next step.
    explanation: "يتطلب التبديل الدخول مرة أخرى بحساب Google إلى الواجهة المختارة.",
  },
  nav: {
    /** Accessible name of the navigation landmark. */
    label: "التنقل في البوابة",
    /** Item names from the T01-12 task card. */
    home: "الرئيسية",
    plan: "الخطة الدراسية",
    users: "المستخدمون",
    /** P03-03: the students waiting for the owner's acceptance (D-028). */
    registrations: "طلبات التسجيل",
    /** P04-02 (D-030): assigning subjects to teachers, and the teacher's own subjects. */
    teaching: "إسناد المقررات",
    courses: "مقرراتي",
    /** P04-03 (D-031): the supervisors' scopes, for the owner. */
    supervision: "نطاقات الإشراف",
  },
  home: {
    /** From the approved design file (docs/design/login-reference/, D-025). */
    welcome: "مرحباً بعودتك",
  },
  /** Shown on every portal page during the preview's demo mode (demo/demo.ts). */
  demoBanner: "عرض تجريبي ببيانات وهمية: ليست بيانات المعهد، ولا يُحفظ فيه شيء.",
  states: {
    /** From the portal page before T01-12. */
    checkingSession: "جارٍ التحقق من الجلسة.",
    /** The API's unified fallback message (api.ts), for a session answer that is not valid. */
    invalidSession: "حدث خطأ غير متوقع. حاول مرة أخرى لاحقاً.",
    /** From the sign-in screen (sign-in-texts.ts). */
    retry: "المحاولة مرة أخرى",
    /** From the portal page before T01-12. */
    signOutOffline: "تعذر الوصول إلى الخادم. تحقق من الاتصال ثم أعد المحاولة.",
    signOutFailed: "تعذر تسجيل الخروج. حاول مرة أخرى.",
  },
} as const;
