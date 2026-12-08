# معهد المنارة لتخريج الدعاة: النظام الرقمي

نظام رقمي واحد بنواة مركزية، يعمل على ثلاث منصات: موقع إلكتروني، وتطبيق Android، وتطبيق iOS.

**الحالة الحالية:** المرحلة `01` (تأسيس النواة). اكتمل هيكل المستودع الواحد، ويجري العمل على الخادم ورموز التصميم وهيكل التطبيق. التفاصيل في [`docs/04-project-state.md`](docs/04-project-state.md).

## المراجع

| الملف | المحتوى | من يعدّله |
|---|---|---|
| [`docs/01-concept.md`](docs/01-concept.md) | فكرة المعهد وأهدافه ومراحله وخطته الدراسية | المالك |
| [`docs/02-constitution.md`](docs/02-constitution.md) | دستور البرمجة والتصميم والبنية التقنية | المالك |
| [`docs/03-operating-model.md`](docs/03-operating-model.md) | نظام العمل متعدد الوكلاء وآلية تشغيله | المالك يعتمد، والمدير يقترح |
| [`docs/04-project-state.md`](docs/04-project-state.md) | المرحلة واللوحة والقرارات والمسائل المفتوحة والتسليم | مدير المرحلة |
| [`CLAUDE.md`](CLAUDE.md) | التعليمات الملزمة لكل وكيل | المدير بموافقة المالك |
| [`docs/archive/`](docs/archive/) | المسودات الأصلية (Word وHTML) والشعار، للرجوع التاريخي فقط | لا تُعدَّل |

## التشغيل

### المتطلبات

- **Node.js** بالإصدار المثبّت في [`.nvmrc`](.nvmrc) (الفرع 26 LTS). مع nvm: `nvm use`.
- **pnpm** بالإصدار المثبّت في حقل `packageManager` في [`package.json`](package.json). يُثبَّت عبر corepack، فيُستخدم الإصدار الصحيح تلقائياً. لا يأتي corepack مع Node 26، فيُثبَّت أولاً:

  ```sh
  npm install --global corepack@latest
  corepack enable
  ```

يرفض التثبيت العمل بإصدار Node مختلف (`engineStrict` في `pnpm-workspace.yaml`).

### التثبيت

```sh
pnpm install --frozen-lockfile
```

### الأوامر

تُشغَّل من جذر المستودع، وتشمل كل المساحات (`apps/*` و`packages/*`):

| الأمر | الوظيفة |
|---|---|
| `pnpm lint` | فحص الكود بـ ESLint |
| `pnpm typecheck` | فحص الأنواع بـ TypeScript في كل مساحة فيها أمر `typecheck` |
| `pnpm test` | الاختبارات في كل مساحة فيها أمر `test` |
| `pnpm format` | تنسيق الملفات بـ Prettier |
| `pnpm format:check` | التحقق من التنسيق دون تعديل |

الإعدادات المشتركة: إعدادات TypeScript الصارمة في [`tsconfig.base.json`](tsconfig.base.json)، وإعدادات ESLint وPrettier في [`packages/config/`](packages/config/). ويشغّل الفحص الآلي (GitHub Actions) الأوامر نفسها على كل طلب دمج وكل دفع إلى `main`.

## التقنيات المعتمدة

TypeScript في كل الأجزاء: تطبيق واحد بتقنية Expo تُبنى منه نسخة الويب وتطبيقا iOS وAndroid (التطبيقات انعكاس للموقع)، وNestJS للخادم الخلفي، وPostgreSQL لقاعدة البيانات، وREST للواجهات البرمجية. الخط Tajawal. المصدر: الدستور، الباب الثالث والملحق الثاني.
