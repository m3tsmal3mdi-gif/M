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

## المعاينة

نسخة تجريبية تُفتح من متصفح الآيباد، وتتحدث وحدها بعد كل دمج في `main` (القرار D-015). هي معاينة وليست الإنتاج، وكل خدماتها بالخطط المجانية.

| الجزء | الخدمة | الرابط |
|---|---|---|
| الواجهة | Cloudflare Pages | <https://almanarah-preview.pages.dev> (وصفحة المكونات: `/dev/components`) |
| الخادم | Render | يظهر بعد الخطوة 2، مثل `https://almanarah-api.onrender.com` |
| الواجهة (رابط بديل) | Render | رابط الخادم نفسه، لمن لا تفتح عنده `pages.dev` |
| قاعدة البيانات | Neon | لا رابط عاماً لها |

يفتح التطبيق رابط الواجهة وحده، وطلباته إلى `/v1/...` تمرّ عبر الرابط نفسه إلى خادم Render (`preview/functions/`). فالواجهة والخادم يظهران للمتصفح موقعاً واحداً، فلا يحجب Safari على الآيباد ملفات تعريف الدخول.

وبعض الشبكات تحجب نطاق `pages.dev`، فيخدم خادم Render الواجهة نفسها على رابطه أيضاً: يبني نسخة الويب عند كل نشر، ويقدّمها من المجلد الذي في `WEB_DIST_DIR`، وما ليس تحت `/v1` يُجاب بصفحة التطبيق. فرابط الخادم يفتح التطبيق كاملاً، وطلباته إلى `/v1` من الموقع نفسه.

الخادم المجاني يتوقف بعد 15 دقيقة دون استخدام، وأول فتح بعدها ينتظر نحو دقيقة أو أكثر قليلاً. فعند كل استيقاظ يُجلب pnpm ويُفحص مخطط قاعدة البيانات قبل أن يبدأ الخادم.

### خطوات المالك (مرة واحدة)

أسماء الأزرار كما تظهر في المواقع بالإنجليزية. رابط قاعدة البيانات ورمز Cloudflare سرّيان: يُلصقان في الأماكن المذكورة فقط، ولا يُرسلان في محادثة ولا يُكتبان في المستودع.

**1. قاعدة البيانات (Neon)**

1. افتح <https://neon.com> واضغط **Sign up**، ثم **Continue with Google**.
2. في نموذج المشروع الأول: الاسم `almanarah`، و**Postgres version** هو 16، و**Region** هو **AWS Europe Central 1 (Frankfurt)**. ثم **Create project**.
3. اضغط **Connect**، وأطفئ **Connection pooling**. تأكد أن القائمة على **Connection string**، ثم اضغط **Copy snippet**. يجب أن يبدأ ما نسخته بـ `postgresql://`. وإن بدأ بغيره (مثل `psql`) فغيّر القائمة وانسخ مرة أخرى. وجزء `sslmode=require&channel_binding=require` في آخره يبقى كما هو.

**2. الخادم (Render)**

1. افتح <https://render.com> واضغط **Get Started**، ثم **Google**.
2. اضغط **New** ثم **Blueprint**، ثم **GitHub** لربط حسابك. اختر **Only select repositories**، وحدد هذا المستودع، ثم **Install**.
3. اضغط **Connect** بجانب المستودع. اكتب في **Blueprint Name** الاسم `almanarah`.
4. في خانة `DATABASE_URL` الصق رابط Neon، ثم اضغط **Deploy Blueprint**.
5. انتظر حتى تظهر **Live** بجانب `almanarah-api`. البناء الأول قد يأخذ عدة دقائق. افتحها وانسخ رابطها الظاهر تحت الاسم.
6. للتحقق افتح الرابط مضافاً إليه `/v1/health`. النجاح يظهر فيه `"status":"ok"`.

بعدها يُحدَّث الخادم وحده بعد كل دمج في `main` ونجاح الفحص الآلي، ويُرحَّل مخطط قاعدة البيانات عند كل تشغيل.

**3. التحديث التلقائي للواجهة (Cloudflare وGitHub)**

1. افتح <https://dash.cloudflare.com> وادخل بالحساب الذي فيه مشروع `almanarah-preview`، وإلا فشل النشر. افتح **Workers & Pages** من القائمة الجانبية. في جانب الصفحة قسم **Account details**، وفيه **Account ID** رمز من 32 حرفاً ورقماً. اضغط **Click to copy** بجانبه.
2. اضغط أيقونة الحساب ثم **Profile**، ثم **API Tokens**، ثم **Create Token**. عند **Create Custom Token** اضغط **Get started**.
3. اكتب في **Token name** الاسم `almanarah-preview`. في **Permissions** اختر **Account** ثم **Cloudflare Pages** ثم **Edit**. ثم **Continue to summary** ثم **Create Token**، وانسخ الرمز (يظهر مرة واحدة).
4. في GitHub افتح المستودع، ثم **Settings**، ثم **Secrets and variables**، ثم **Actions**.
5. اضغط **New repository secret**: الاسم `CLOUDFLARE_API_TOKEN` والقيمة رمز Cloudflare، ثم **Add secret**.
6. افتح تبويب **Variables** واضغط **New repository variable** مرتين، ثم **Add variable** في كل مرة:
   - `CLOUDFLARE_ACCOUNT_ID`: رقم الحساب من الخطوة 1.
   - `PREVIEW_API_URL`: رابط الخادم من Render، دون `/` في آخره.
7. للتجربة: افتح **Actions** ثم **Preview** ثم **Run workflow** ثم **Run workflow**. حين تظهر العلامة الخضراء افتح رابط الواجهة.

بعدها تُنشر الواجهة وحدها بعد كل دمج في `main` ونجاح الفحص الآلي (`.github/workflows/preview.yml`). وللتحقق من وصولها إلى الخادم افتح رابط الواجهة مضافاً إليه `/v1/health`.

**4. زر الدخول بحساب Google في المعاينة:** في تبويب **Variables** نفسه أضف المتغير `GOOGLE_WEB_CLIENT_ID`، وقيمته معرّف عميل الويب من Google Cloud (ينتهي بـ `.apps.googleusercontent.com`، وليس سرّاً). يُقرأ عند بناء الواجهة، فيظهر أثره بعد النشر التالي (أو بتشغيل **Preview** يدوياً كما في الخطوة 3). وما دام غائباً يبقى الزر معطلاً. ويلزم في إعدادات العميل نفسه في Google Cloud أن يكون رابط الواجهة `https://almanarah-preview.pages.dev` ضمن **Authorized JavaScript origins** و**Authorized redirect URIs**، وأن يكون المعرّف نفسه ضمن `GOOGLE_CLIENT_IDS` في Render. ولزر Google على رابط Render: أضف المعرّف نفسه في Render باسم `GOOGLE_WEB_CLIENT_ID`، وأضف رابط Render إلى القائمتين نفسيهما في Google Cloud. أما الدخول بالبريد وكلمة المرور والتسجيل فيعملان دونه.

## التقنيات المعتمدة

TypeScript في كل الأجزاء: تطبيق واحد بتقنية Expo تُبنى منه نسخة الويب وتطبيقا iOS وAndroid (التطبيقات انعكاس للموقع)، وNestJS للخادم الخلفي، وPostgreSQL لقاعدة البيانات، وREST للواجهات البرمجية. الخط Tajawal. المصدر: الدستور، الباب الثالث والملحق الثاني.
