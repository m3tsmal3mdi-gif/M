# `@almanarah/design`: رموز التصميم

المصدر الوحيد لقيم الهوية البصرية (المادة 22 من الدستور). تستورد الواجهات القيم من هنا، ولا تكتب ألواناً أو أحجاماً من عندها. الحزمة TypeScript خالصة، لا تعتمد على React أو Expo.

## الاستخدام

```ts
import { colors, fontFamily, fontSize, lineHeight, space } from "@almanarah/design";
import type { DesignTokens } from "@almanarah/design";

const title = {
  color: colors.text,
  fontFamily: fontFamily.bold,
  fontSize: fontSize.xl,
  lineHeight: lineHeight.xl,
  marginBottom: space.md,
};
```

أضِف الحزمة إلى مساحة العمل المستهلكة بـ `"@almanarah/design": "workspace:*"`. تُصدَّر ملفات TypeScript المصدرية مباشرة، فيترجمها المجمّع (Metro في Expo).

## الرموز

الأسماء ملزمة بـ«عقد الرموز» في بطاقة المهمة T01-03، ولا تتغير إلا عبر المدير. وأضافت المهمة T01-07 المجموعات `borderWidth` و`focusRing` و`opacity`.

| المجموعة | الأسماء | القيمة |
|---|---|---|
| `colors` | `primary`، `onPrimary`، `accent`، `onAccent`، `background`، `surface`، `text`، `textMuted`، `border`، `borderStrong`، `focus`، `success`، `successSurface`، `warning`، `warningSurface`، `danger`، `dangerSurface`، `info`، `infoSurface` | `#RRGGBB` |
| `fontFamily` | `regular`، `medium`، `bold` | `'Tajawal-Regular'`، `'Tajawal-Medium'`، `'Tajawal-Bold'` |
| `fontSize` و`lineHeight` | `xs`، `sm`، `md`، `lg`، `xl`، `xxl` | بكسل. `lineHeight.md` لـ `fontSize.md` وهكذا |
| `space` | `xs`، `sm`، `md`، `lg`، `xl`، `xxl` | بكسل |
| `radius` | `sm`، `md`، `lg`، `full` | بكسل |
| `shadow` | `none`، `sm`، `md` | نص لخاصية `boxShadow` |
| `breakpoints` | `tablet`، `desktop` | أقل عرض للشاشة بالبكسل. ما دون `tablet` هاتف |
| `borderWidth` | `thin` | بكسل: حدود الحقول والأزرار والأقسام |
| `focusRing` | `width`، `offset` | بكسل: سُمك إطار التركيز ومسافته من العنصر، ولونه `colors.focus` |
| `opacity` | `pressed`، `disabled`، `backdrop` | بين 0 و1: أثر الضغط، والعنصر المعطَّل أو المنشغل، والغطاء خلف النافذة السفلية |

والنوع `DesignTokens` يصف شكل المجموعات كلها.

### الألوان

- `primary` و`accent` و`background` هي الألوان الثلاثة المعتمدة في المادة 17 بلا تغيير. وكل لون آخر مشتق منها بقاعدة مكتوبة بجانبه في [`src/index.ts`](src/index.ts)، ويعيد الاختبار حسابها.
- **قاعدة الاستخدام:** النص على `background` أو `surface` يكون `text` أو `textMuted` أو `primary` أو لون حالة. على `primary` يُكتب بـ `onPrimary`، وعلى `accent` بـ `onAccent`. ولون الحالة يُكتب على سطحه (`danger` على `dangerSurface` مثلاً). `accent` لا يُستخدم لوناً لنص على الخلفية.
- `border` للفواصل الهادئة فقط. وحدود حقول الإدخال والعناصر التفاعلية بـ `borderStrong` (3:1 على الأقل على `background` و`surface`).
- لا تُبيَّن الحالة باللون وحده (المادة 23): يرافق لونَ الحالة نصٌّ أو رمز.

### الخط

تحدد الحزمة أسماء الخطوط فقط. تحميل ملفات Tajawal بهذه الأسماء مسؤولية التطبيق.

## الأوامر

| الأمر | الوظيفة |
|---|---|
| `pnpm --filter @almanarah/design typecheck` | فحص الأنواع |
| `pnpm --filter @almanarah/design test` | الاختبارات: قيم الهوية، وقواعد الاشتقاق، ونسب التباين (4.5:1 للنص)، وتطابق الأسماء مع العقد |

تعمل الاختبارات بمشغّل Node المدمج (`node --test`) على ملفات TypeScript مباشرة، دون أداة اختبار إضافية.
