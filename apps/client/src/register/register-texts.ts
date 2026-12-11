/** Keeps a date or number left to right inside an Arabic sentence (Unicode isolate marks). */
const ltr = (text: string) => `\u2066${text}\u2069`;

/**
 * Every text of the student registration (P03-03). Unless marked otherwise, each text is taken
 * word for word from the supervisor's design (docs/design/register-reference/index.html).
 */
export const registerTexts = {
  title: "إنشاء حساب طالب",
  intro: "أهلاً بك في معهد المنارة، يرجى إدخال بياناتك لإنشاء حسابك والبدء في رحلتك التعليمية.",
  methods: {
    google: "التسجيل باستخدام حساب Google",
    or: "أو",
    email: "التسجيل باستخدام البريد الإلكتروني",
    change: "تغيير طريقة التسجيل",
    fromGoogle: "تم الجلب من حساب Google",
  },
  fields: {
    fullName: "الاسم الكامل *",
    fullNamePlaceholder: "الاسم الأول واسم العائلة",
    birthDate: "تاريخ الميلاد *",
    /** Not in the design file, which uses a date picker: the format the field expects. */
    birthDateHint: `بالصيغة: السنة-الشهر-اليوم، مثل ${ltr("2005-03-14")}`,
    gender: "الجنس *",
    male: "ذكر",
    female: "أنثى",
    nationality: "الجنسية *",
    chooseNationality: "اختر الجنسية",
    phone: "رقم الهاتف * (يُفضّل أن يكون عليه واتساب)",
    phonePlaceholder: "5X XXX XXXX",
    email: "البريد الإلكتروني *",
    emailPlaceholder: "name@example.com",
    password: "كلمة المرور *",
    passwordHint: "8 أحرف على الأقل",
    search: "ابحث عن الدولة…",
    /** Not in the design file: the title of the country sheet for the phone's calling code. */
    dialTitle: "مفتاح الدولة",
  },
  submit: "إنشاء الحساب",
  done: {
    title: "تم إنشاء الحساب بنجاح",
    /** Not in the design file, whose message says the student can start now: an account waits for acceptance (D-028). */
    message: "حسابك الآن قيد المراجعة، وستتمكن من الدخول بعد قبول إدارة المعهد.",
    restart: "العودة إلى بداية التسجيل",
  },
  haveAccount: "لديك حساب بالفعل؟",
  signIn: "تسجيل الدخول",
  /** Not in the design file: what each field needs, shown under it after a failed check. */
  errors: {
    fullName: "اكتب الاسم الكامل.",
    birthDate: `اكتب تاريخ ميلاد صحيحاً بالصيغة ${ltr("2005-03-14")}.`,
    gender: "اختر الجنس.",
    nationality: "اختر الجنسية.",
    phone: "اكتب رقم الهاتف دون مفتاح الدولة، أرقاماً فقط.",
    email: "اكتب بريداً إلكترونياً صحيحاً.",
    password: "كلمة المرور 8 أحرف على الأقل.",
    googleFailed: "تعذر التسجيل بحساب Google. حاول مرة أخرى.",
    offline: "لا يوجد اتصال بالإنترنت. تحقق من الاتصال ثم حاول مرة أخرى.",
    unexpected: "حدث خطأ غير متوقع. حاول مرة أخرى لاحقاً.",
  },
} as const;
