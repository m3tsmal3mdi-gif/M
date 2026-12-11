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

الأسماء ملزمة بـ«عقد الرموز» في بطاقة المهمة T01-03، ولا تتغير إلا عبر المدير. وأضافت المهمة T01-07 المجموعات `borderWidth` و`focusRing` و`opacity`، وأضافت المهمة T01-10 (تصميم الدخول، D-024) المجموعتين `size` و`motion` وأسماء جديدة في `colors` و`radius` و`shadow` و`opacity` دون تغيير قيمة موجودة. وأضافت المهمة T01-12 (هيكل البوابة) `size.headerLogo` و`size.sideNav`.

| المجموعة                 | الأسماء                                                                                                                                                                                                                                                                 | القيمة                                                                                                                        |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `colors`                 | `primary`، `onPrimary`، `primarySurface`، `accent`، `onAccent`، `background`، `surface`، `text`، `textMuted`، `border`، `borderStrong`، `focus`، `success`، `successSurface`، `warning`، `warningSurface`، `danger`، `dangerSurface`، `info`، `infoSurface`، `ornament` | `#RRGGBB`                                                                                                                     |
| `fontFamily`             | `regular`، `medium`، `bold`                                                                                                                                                                                                                                             | `'Tajawal-Regular'`، `'Tajawal-Medium'`، `'Tajawal-Bold'`                                                                     |
| `fontSize` و`lineHeight` | `xs`، `sm`، `md`، `lg`، `xl`، `xxl`                                                                                                                                                                                                                                     | بكسل. `lineHeight.md` لـ `fontSize.md` وهكذا                                                                                  |
| `space`                  | `xs`، `sm`، `md`، `lg`، `xl`، `xxl`                                                                                                                                                                                                                                     | بكسل                                                                                                                          |
| `radius`                 | `sm`، `md`، `lg`، `xl`، `full`                                                                                                                                                                                                                                          | بكسل                                                                                                                          |
| `shadow`                 | `none`، `sm`، `md`، `lg`                                                                                                                                                                                                                                                | نص لخاصية `boxShadow`                                                                                                         |
| `breakpoints`            | `tablet`، `desktop`                                                                                                                                                                                                                                                     | أقل عرض للشاشة بالبكسل. ما دون `tablet` هاتف                                                                                  |
| `borderWidth`            | `thin`                                                                                                                                                                                                                                                                  | بكسل: حدود الحقول والأزرار والأقسام                                                                                           |
| `focusRing`              | `width`، `offset`                                                                                                                                                                                                                                                       | بكسل: سُمك إطار التركيز ومسافته من العنصر، ولونه `colors.focus`                                                                |
| `opacity`                | `pressed`، `disabled`، `backdrop`، `ornament`                                                                                                                                                                                                                           | بين 0 و1: أثر الضغط، والعنصر المعطَّل أو المنشغل، والغطاء خلف النافذة السفلية، والزخرفة الكوفية                                 |
| `size`                   | `icon`، `headerLogo`، `logo`، `sideNav`، `brandPanel`، `form`                                                                                                                                                                                                           | بكسل: الأيقونة، وقطر الشعار في رأس البوابة، وقطر الشعار، وعرض التنقل الجانبي، وأقل عرض للوحة الهوية، وأقصى عرض لبطاقة النموذج |
| `motion`                 | `enterDuration`                                                                                                                                                                                                                                                         | مللي ثانية: ظهور البطاقة. تُلغى الحركة حين يطلب المستخدم تقليلها                                                               |

والنوع `DesignTokens` يصف شكل المجموعات كلها.

### الألوان

- `primary` و`accent` و`background` هي الألوان الثلاثة المعتمدة في المادة 17 بلا تغيير. وكل لون آخر مشتق منها بقاعدة مكتوبة بجانبه في [`src/index.ts`](src/index.ts)، ويعيد الاختبار حسابها.
- **قاعدة الاستخدام:** النص على `background` أو `surface` أو `primarySurface` يكون `text` أو `textMuted` أو `primary` أو لون حالة (لا ألوان الحالات على `primarySurface`). على `primary` يُكتب بـ `onPrimary` (ولو كانت تحته الزخرفة)، وعلى `accent` بـ `onAccent`. ولون الحالة يُكتب على سطحه (`danger` على `dangerSurface` مثلاً). `accent` لا يُستخدم لوناً لنص على الخلفية.
- `ornament` للزخرفة الكوفية وحدها، لا لنص.
- `border` للفواصل الهادئة فقط. وحدود حقول الإدخال والعناصر التفاعلية بـ `borderStrong` (3:1 على الأقل على `background` و`surface`).
- لا تُبيَّن الحالة باللون وحده (المادة 23): يرافق لونَ الحالة نصٌّ أو رمز.

### الخط

تحدد الحزمة أسماء الخطوط فقط. تحميل ملفات Tajawal بهذه الأسماء مسؤولية التطبيق.

## الأوامر

| الأمر                                       | الوظيفة                                                                                     |
| ------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `pnpm --filter @almanarah/design typecheck` | فحص الأنواع                                                                                 |
| `pnpm --filter @almanarah/design test`      | الاختبارات: قيم الهوية، وقواعد الاشتقاق، ونسب التباين (4.5:1 للنص)، وتطابق الأسماء مع العقد |

تعمل الاختبارات بمشغّل Node المدمج (`node --test`) على ملفات TypeScript مباشرة، دون أداة اختبار إضافية.
