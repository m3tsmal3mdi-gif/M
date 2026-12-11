/**
 * رموز التصميم لمعهد المنارة: المصدر الوحيد لقيم الهوية البصرية (المادة 22 من الدستور).
 *
 * الأسماء المصدَّرة ملزمة بـ«عقد الرموز» في بطاقة المهمة T01-03، ولا تتغير إلا عبر المدير.
 * وأضافت المهمة T01-07 المجموعات `borderWidth` و`focusRing` و`opacity` بقيمها المؤقتة السابقة نفسها.
 * وأضافت المهمة T01-10 (تصميم الدخول المعتمد، D-024) رموزاً جديدة دون تغيير أي قيمة موجودة:
 * الألوان `primarySurface` و`ornament`، و`radius.xl`، و`shadow.lg`، و`opacity.ornament`،
 * والمجموعتين `size` و`motion`.
 * وأضافت المهمة T01-12 (هيكل البوابة) الرمزين `size.headerLogo` و`size.sideNav` دون تغيير أي قيمة.
 * الألوان الثلاثة المعتمدة من المادة 17 (D-009)، وكل لون آخر مشتق منها بقاعدة مذكورة بجانبه.
 * قواعد الاشتقاق يعيد حسابها الاختبار `test/tokens.test.ts`، فلا تُغيَّر قيمة هنا دون قاعدتها.
 */

/** الألوان الثلاثة المعتمدة في المادة 17. لا يُضاف إليها لون أساسي رابع. */
const identity = {
  /** الزيتوني المؤسسي. */
  olive: "#4F5D2F",
  /** الخردلي الذهبي. */
  mustard: "#C49A2C",
  /** العاجي الدافئ. */
  ivory: "#F7F3E8",
} as const;

export interface DesignTokens {
  readonly colors: {
    readonly primary: string;
    readonly onPrimary: string;
    readonly primarySurface: string;
    readonly accent: string;
    readonly onAccent: string;
    readonly background: string;
    readonly surface: string;
    readonly text: string;
    readonly textMuted: string;
    readonly border: string;
    readonly borderStrong: string;
    readonly focus: string;
    readonly success: string;
    readonly successSurface: string;
    readonly warning: string;
    readonly warningSurface: string;
    readonly danger: string;
    readonly dangerSurface: string;
    readonly info: string;
    readonly infoSurface: string;
    readonly ornament: string;
  };
  readonly fontFamily: {
    readonly regular: "Tajawal-Regular";
    readonly medium: "Tajawal-Medium";
    readonly bold: "Tajawal-Bold";
  };
  readonly fontSize: TypeScale;
  readonly lineHeight: TypeScale;
  readonly space: TypeScale;
  readonly radius: {
    readonly sm: number;
    readonly md: number;
    readonly lg: number;
    readonly xl: number;
    readonly full: number;
  };
  readonly shadow: {
    readonly none: string;
    readonly sm: string;
    readonly md: string;
    readonly lg: string;
  };
  readonly breakpoints: {
    readonly tablet: number;
    readonly desktop: number;
  };
  readonly borderWidth: {
    readonly thin: number;
  };
  readonly focusRing: {
    readonly width: number;
    readonly offset: number;
  };
  readonly opacity: {
    readonly pressed: number;
    readonly disabled: number;
    readonly backdrop: number;
    readonly ornament: number;
  };
  readonly size: {
    readonly icon: number;
    readonly headerLogo: number;
    readonly logo: number;
    readonly sideNav: number;
    readonly brandPanel: number;
    readonly form: number;
  };
  readonly motion: {
    readonly enterDuration: number;
  };
}

interface TypeScale {
  readonly xs: number;
  readonly sm: number;
  readonly md: number;
  readonly lg: number;
  readonly xl: number;
  readonly xxl: number;
}

/**
 * قواعد الاشتقاق (mix = مزج خطي لقنوات RGB، وHSL = تدرج اللون والتشبع والإضاءة):
 * - الحياديات: مزج الزيتوني أو النص مع العاجي أو الأبيض أو الأسود، فتبقى من عائلة الهوية.
 * - ألوان الحالات: تشبع الزيتوني وإضاءته (S ≈ 33%، L ≈ 27%) مع تدرج دلالي متعارف عليه،
 *   إلا التحذير فيأخذ تدرج الخردلي وتشبعه، لأنه لون التنبيه في الهوية نفسها.
 *   والخطأ وحده بتشبع الخردلي (63%) وإضاءة 35%، ليُقرأ أحمرَ خطأ واضحاً لا بنياً قريباً من النص.
 * - أسطح الحالات: HSL(تدرج لون الحالة، تشبع العاجي ≈ 48%، إضاءة 88%): لمسة هادئة من لون
 *   الحالة تميّز كل سطح عن الآخر وعن الخلفية.
 */
export const colors = Object.freeze({
  /** الزيتوني المعتمد (المادة 17). */
  primary: identity.olive,
  /** العاجي المعتمد على الزيتوني: تباين 6.44:1. */
  onPrimary: identity.ivory,
  /**
   * mix(الزيتوني، الأبيض، 88%): سطح فاتح من عائلة الزيتوني للعنصر المختار، كبطاقة الواجهة
   * المختارة في شاشة الدخول. يكتب عليه `text` (11.68:1) و`textMuted` (4.69:1) و`primary` (6.00:1).
   */
  primarySurface: "#EAECE6",
  /** الخردلي المعتمد (المادة 17). لا يُستخدم لوناً لنص على الخلفية (تباينه 2.37:1). */
  accent: identity.mustard,
  /** لون النص على الخردلي: تباين 5.30:1 (الأبيض لا يبلغ 4.5:1 عليه). */
  onAccent: "#282F18",
  /** العاجي المعتمد خلفيةً عامة (المادة 17). */
  background: identity.ivory,
  /** mix(العاجي، الأبيض، 50%): سطح أفتح قليلاً من الخلفية للحقول والنوافذ. */
  surface: "#FBF9F4",
  /** mix(الزيتوني، الأسود، 50%): نص داكن من عائلة الزيتوني. تباين 12.54:1 على الخلفية. */
  text: "#282F18",
  /** mix(النص، العاجي، 30%): نص ثانوي. تباين 5.04:1 على الخلفية. */
  textMuted: "#666A56",
  /** mix(الزيتوني، العاجي، 75%): حد فاصل هادئ للتقسيم (1.44:1)، لا لتمييز عنصر تفاعلي. */
  border: "#CDCEBA",
  /**
   * mix(الزيتوني، العاجي، 30%): حدود حقول الإدخال والعناصر التفاعلية.
   * تباين 3.29:1 على الخلفية و3.46:1 على السطح (المطلوب للعناصر غير النصية 3:1).
   */
  borderStrong: "#818A67",
  /** الزيتوني: حلقة التركيز. تباين 6.44:1 على الخلفية (المطلوب للعناصر غير النصية 3:1). */
  focus: identity.olive,
  /** HSL(130°، تشبع الزيتوني، إضاءة الزيتوني): أخضر النجاح. */
  success: "#2F5D37",
  /** HSL(تدرج النجاح، تشبع العاجي، 88%). */
  successSurface: "#D2EFD7",
  /** HSL(تدرج الخردلي، تشبع الخردلي، إضاءة الزيتوني): خردلي داكن للتحذير. */
  warning: "#725A1A",
  /** HSL(تدرج التحذير، تشبع العاجي، 88%). */
  warningSurface: "#EFE7D2",
  /** HSL(5°، تشبع الخردلي، إضاءة 35%): أحمر خطأ واضح. تباين 7.35:1 على الخلفية. */
  danger: "#922A21",
  /** HSL(تدرج الخطأ، تشبع العاجي، 88%). */
  dangerSurface: "#EFD4D2",
  /** HSL(210°، تشبع الزيتوني، إضاءة الزيتوني): أزرق رمادي للمعلومات. */
  info: "#2F465D",
  /** HSL(تدرج المعلومات، تشبع العاجي، 88%). */
  infoSurface: "#D2E0EF",
  /**
   * mix(الخردلي، العاجي، 50%): لون الزخرفة الكوفية على الزيتوني في لوحة الهوية (D-024).
   * زخرفي لا يُكتب به نص، ويُرسم بشفافية `opacity.ornament`. والنص فوق الزخرفة يكون `onPrimary`:
   * تباينه 5.14:1 على الزيتوني المغطى بالزخرفة.
   */
  ornament: "#DEC78A",
} as const satisfies DesignTokens["colors"]);

/** خط Tajawal (المادة 18) بثلاثة أوزان. الأسماء فقط؛ تحميل ملفات الخط مسؤولية التطبيق. */
export const fontFamily = Object.freeze({
  regular: "Tajawal-Regular",
  medium: "Tajawal-Medium",
  bold: "Tajawal-Bold",
} as const satisfies DesignTokens["fontFamily"]);

/** أحجام النصوص بالبكسل. 16 للنص الأساسي، والتدرج متدرج بهدوء للتسلسل الهرمي (المادة 20). */
export const fontSize = Object.freeze({
  xs: 12,
  sm: 14,
  md: 16,
  lg: 18,
  xl: 22,
  xxl: 28,
} as const satisfies DesignTokens["fontSize"]);

/**
 * ارتفاع الأسطر بالبكسل لكل حجم من `fontSize` بالاسم نفسه. بين 1.5 و1.67 ضعف الحجم،
 * لأن الحروف العربية وعلامات التشكيل تحتاج ارتفاعاً أكبر من اللاتينية.
 */
export const lineHeight = Object.freeze({
  xs: 20,
  sm: 22,
  md: 26,
  lg: 28,
  xl: 34,
  xxl: 42,
} as const satisfies DesignTokens["lineHeight"]);

/** تدرج المسافات بالبكسل، على شبكة أساسها 4. */
export const space = Object.freeze({
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
} as const satisfies DesignTokens["space"]);

/** أنصاف الأقطار بالبكسل. `full` للعناصر الدائرية أو الكبسولية. */
export const radius = Object.freeze({
  sm: 4,
  md: 8,
  lg: 12,
  /** البطاقات الكبيرة، كبطاقة الدخول، والحافة السفلية للوحة الهوية في الهاتف. */
  xl: 24,
  full: 9999,
} as const satisfies DesignTokens["radius"]);

/**
 * الظلال قليلة وهادئة (المادة 20)، بلون النص (#282F18 = rgb(40, 47, 24)) وشفافية منخفضة.
 * القيم صالحة لخاصية `boxShadow` في CSS وReact Native.
 */
export const shadow = Object.freeze({
  none: "none",
  sm: "0px 1px 2px 0px rgba(40, 47, 24, 0.08)",
  md: "0px 2px 8px 0px rgba(40, 47, 24, 0.10)",
  /** ظل البطاقة البارزة الوحيدة في الشاشة، كبطاقة الدخول. */
  lg: "0px 16px 40px 0px rgba(40, 47, 24, 0.14)",
} as const satisfies DesignTokens["shadow"]);

/**
 * أقل عرض للشاشة بالبكسل لكل فئة أجهزة (المادة 30). ما دون `tablet` هاتف.
 * 768: أصغر عرض شائع للأجهزة اللوحية عمودياً. 1024: عرض اللوحي أفقياً وبداية شاشات الكمبيوتر.
 */
export const breakpoints = Object.freeze({
  tablet: 768,
  desktop: 1024,
} as const satisfies DesignTokens["breakpoints"]);

/** سُمك الحدود بالبكسل. */
export const borderWidth = Object.freeze({
  /** حدود الحقول والأزرار والأقسام. */
  thin: 1,
} as const satisfies DesignTokens["borderWidth"]);

/** إطار التركيز بلوحة المفاتيح بالبكسل، ولونه `colors.focus`. */
export const focusRing = Object.freeze({
  /** سُمك الإطار. */
  width: 2,
  /** المسافة بين العنصر وإطاره. */
  offset: 2,
} as const satisfies DesignTokens["focusRing"]);

/** درجات الشفافية، بين 0 و1. */
export const opacity = Object.freeze({
  /** أثر الضغط على الزر أثناء الضغط. */
  pressed: 0.85,
  /** العنصر المعطَّل أو المنشغل. تُعلَن الحالة أيضاً، فلا تُبيَّن بالشفافية وحدها (المادة 23). */
  disabled: 0.5,
  /** الغطاء المعتم خلف النافذة السفلية، ولونه `colors.text`. */
  backdrop: 0.4,
  /** الزخرفة الكوفية فوق الزيتوني: حاضرة دون أن تنافس النص (المادة 20). */
  ornament: 0.13,
} as const satisfies DesignTokens["opacity"]);

/** أحجام العناصر بالبكسل، بترتيب تصاعدي. */
export const size = Object.freeze({
  /** الأيقونة داخل زر أو خيار. */
  icon: 20,
  /** قطر الشعار في رأس البوابة بعد الدخول: أصغر من لوحة الهوية ليبقى الرأس قليل الارتفاع. */
  headerLogo: 44,
  /** قطر الشعار في لوحة الهوية. */
  logo: 72,
  /** عرض التنقل الجانبي للبوابة في الجهاز اللوحي والكمبيوتر. */
  sideNav: 240,
  /** أقل عرض للوحة الهوية حين تكون بجانب لوحة الدخول في الكمبيوتر. */
  brandPanel: 360,
  /** أقصى عرض لبطاقة النموذج، لتبقى الأسطر مقروءة. */
  form: 480,
} as const satisfies DesignTokens["size"]);

/**
 * الحركة بالمللي ثانية. قليلة وهادفة (المادة 25)، وتُلغى حين يطلب المستخدم تقليل الحركة
 * من إعدادات جهازه.
 */
export const motion = Object.freeze({
  /** ظهور البطاقة عند فتح الشاشة. */
  enterDuration: 600,
} as const satisfies DesignTokens["motion"]);
