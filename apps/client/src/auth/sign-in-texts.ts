/**
 * Every text of the sign-in screen, in one place so that approved wording can be changed without
 * touching the layout (T01-10, D-024). No phrase here is the writer's own: each comes from the
 * approved design file (docs/design/login-reference/), from the screen as it was before T01-10,
 * or from the manager. The names of the four interfaces live in roles.ts, shared with the portal.
 */
export const signInTexts = {
  brand: {
    /** From the approved design file: the institute's name beside the logo, on two lines. */
    name: "معهد المنارة",
    nameSub: "لتخريج الدعاة",
    /** Approved by the supervisor, sent by the manager: the small heading above the main one. */
    eyebrow: "محضنٌ لإعداد الدعاة",
    /** Approved by the supervisor, sent by the manager: the main heading. */
    heading: "نُعِدّ الداعية علماً وعملاً وسلوكاً",
    /** Approved as is (D-024). */
    paragraph: "نُرافقك في رحلتك العلمية والدعوية بمنهجٍ راسخ وإشرافٍ متخصص.",
    logoLabel: "شعار معهد المنارة",
  },
  card: {
    /** From the approved design file. */
    heading: "مرحباً بعودتك",
    /** From the approved design file. */
    subheading: "سجّل دخولك لمتابعة مسيرتك في المعهد.",
  },
  roles: {
    legend: "اختر واجهتك",
    groupLabel: "الواجهة",
    chooseFirst: "اختر الواجهة أولاً.",
  },
  google: {
    label: "الدخول بحساب Google",
    notConfigured: "الدخول بحساب Google غير مهيأ بعد في هذه النسخة. تواصل مع إدارة المعهد.",
  },
  states: {
    checkingSession: "جارٍ التحقق من الجلسة.",
    googleFailed: "لم يكتمل الدخول بحساب Google. حاول مرة أخرى.",
    offline: "تعذر الوصول إلى الخادم. تحقق من الاتصال ثم أعد المحاولة.",
    forbiddenTitle: "لا يمكن الدخول بهذه الواجهة",
    failedTitle: "تعذر الدخول",
    unexpected: "حدث خطأ غير متوقع. حاول مرة أخرى لاحقاً.",
    chooseAnother: "اختيار واجهة أخرى",
    retry: "المحاولة مرة أخرى",
  },
  /** Student sign-in with email and password (D-027); each text is from the approved design file. */
  password: {
    email: "البريد الإلكتروني",
    emailPlaceholder: "name@example.com",
    password: "كلمة المرور",
    passwordPlaceholder: "أدخل كلمة المرور",
    submit: "تسجيل الدخول",
    or: "أو",
    noAccount: "ليس لديك حساب؟",
    register: "إنشاء حساب جديد",
    /** Not in the design file: shown when a field is left empty. */
    missing: "اكتب البريد الإلكتروني وكلمة المرور.",
  },
  devPreview: "صفحة معاينة المكونات (للتطوير)",
  /** The preview's demo mode; not in the design file, absent from production builds. */
  demo: {
    label: "عرض الواجهة تجريبياً دون دخول",
    note: "للمعاينة فقط: بيانات وهمية، ولا يُحفظ فيه شيء.",
  },
  footer: {
    /** From the approved design file. */
    name: "معهد المنارة لتخريج الدعاة",
    /** From the approved design file, followed by the current year. */
    rights: "جميع الحقوق محفوظة ©",
  },
} as const;
