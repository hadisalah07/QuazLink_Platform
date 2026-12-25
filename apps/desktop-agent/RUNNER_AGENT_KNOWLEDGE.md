# QuazLink Desktop Runner — Agent Knowledge & Continuous Learning Log
> **مسؤول السجل**: `runner-lead` (QuazLink Desktop Runner Lead & Manager)  
> **الغرض**: التوثيق التراكمي المستمر لكافة القرارات الهندسية، الدروس المستفادة، وتفاصيل حل الأخطاء لمنع تكرارها نهائياً وضمان تطور الوكيل باستمرار.

---

## 📌 المعايير الهندسية الثابتة (Architectural Invariants)

1. **معيار البث الآمن (Zero-Trust WebSocket Gateway):**
   - الرانر يتصل عبر `wss://api.quazlink.site` (أو الرابط المعرف في الإعدادات).
   - يتم تبادل الـ Heartbeat كل 30 ثانية.
   - في حال انقطاع الاتصال، يُطبق Exponential Backoff بفترات: 2s -> 4s -> 8s -> 16s (بحد أقصى 60s).

2. **معيار التشغيل التلقائي مع الويندوز (Windows Auto-Launch & Silent Boot):**
   - تفعيل الإقلاع عبر:
     ```ts
     app.setLoginItemSettings({
       openAtLogin: true,
       path: process.execPath,
       args: ['--hidden']
     });
     ```
   - عند رصد المعامل `--hidden`، يجب عدم إظهار النافذة الرئيسية نهائياً عند بدء التشغيل، والبدء كـ System Tray Icon مع إشعار بالبالون فقط.

3. **معيار منع السكون (Keep-System-Awake):**
   - استدعاء `powerSaveBlocker.start('prevent-app-suspension')` لمنع دخول المعالج أو بطاقة الشبكة في وضع الخمول أثناء تشغيل المهام المجدولة.

---

## 🧠 سجل الدروس المستفادة والأخطاء المحلولة (Historical Lessons & Solutions)

### الدرس #1: أخطاء التوجيه في تحديثات GitHub Releases (Host Whitelisting)
- **المشكلة**: خطأ `Security Violation: Redirect to unauthorized host 'https://release-assets.githubusercontent.com/...'` أثناء محاولة الرانر تحميل ملف التحديث `QuazLink-Runner-Setup.exe`.
- **السبب الجذري**: قامت GitHub بنقل استضافة الـ Release Assets من `objects.githubusercontent.com` إلى النطاق الجديد `release-assets.githubusercontent.com`، بينما كان كود الـ Updater يسمح فقط بالنطاق القديم.
- **الحل الجذري المتبع**:
  تحديث دالة التحقق من النطاقات في `app-updater.ts` لتشمل:
  ```ts
  const allowedHosts = [
    'github.com',
    'api.github.com',
    'objects.githubusercontent.com',
    'release-assets.githubusercontent.com'
  ];
  ```
- **القاعدة المستفادة**: لا تقم بحصر نطاقات التوجيه في نطاق واحد؛ اسمح بكلا النطاقين مع فحص مسار الـ Path للتأكد من أمان التحميل.

### الدرس #2: نقص استيراد الأنواع البرمجية (Missing Type Import)
- **المشكلة**: خطأ `error TS2304: Cannot find name 'ExecutionResult'` في `src/client/ws-client.ts`.
- **السبب الجذري**: تم استخدام النوع كـ return type في دالة تنفيذ المهام دون استيراده من `../executor/playwright-runner`.
- **الحل الجذري المتبع**:
  إضافة `import type { ExecutionResult } from '../executor/playwright-runner';`.
- **القاعدة المستفادة**: تشغيل `npx tsc --noEmit` إلزامي قبل تشغيل `npm run build` أو إعلان انتهاء أي تعديل.

### الدرس #3: منع العمليات الشبحية للمتصفح (Zombie Processes)
- **المشكلة**: في حال فشل مهمة أتمتة الواتساب أو فيسبوك بشكل مفاجئ، قد يظل مثيل `chrome.exe` يعمل في الخلفية ويستهلك الرام.
- **الحل المتبع**:
  استخدام بنية `try { ... } finally { await context.close(); await browser.close(); }` الصارمة لضمان تحرير كافة الموارد عند أي خطأ أو إلغاء مهمة.

---

## 📝 تعليمات التحديث المستمر للوكيل:
- بعد كل تعديل جديد، يقوم الوكيل بإضافة بند جديد تحت "سجل الدروس المستفادة" يوضح المشكلة، السبب، والحل المطبق.
- الالتزام بنظام الترقيم الدلالي (SemVer) عند كل إصدار جديد.


## درس مستفاد - نوفمبر 2026: مزامنة منافذ تحميل الرانر المكتبي (Desktop Runner Outlets)
1. **أحدث إصدار للرانر:** الإصدار المعتمد والمنشور رسمياً هو `v26.10.16` بحجم 76.61 MB.
2. **علاج روابط التحميل القديمة:** كانت بعض الصفحات تشير لـ `v26.10.14`، وتم توحيد كافة المنافذ (`/download`, `/settings`, `TopNav`, والـ API) لتقديم `QuazLink-Runner-Setup.exe` و `QuazLink-Runner-Setup-v26.10.16.exe` مباشرة من السيرفر بسرعة قصوى مع الـ Fallback المباشر لـ GitHub Release `v26.10.16`.

### الدرس #4: استقرار التشغيل التلقائي مع الويندوز (`v26.10.17` — Windows Auto-Launch & Silent Boot)
- **المشكلة**: كانت خاصية `autoLaunch` معطلة افتراضياً (`false`)، كما أن استدعاء `app.getLoginItemSettings()` بدون تمرير `{ path: process.execPath, args: ['--hidden'] }` على الويندوز يعيد `openAtLogin: false` دائماً عند وجود معاملات تشغيل، مما يمنع التحقق الدقيق من التسجيل أو كشف تعطيل التطبيق من Task Manager.
- **الحل الجذري المتبع**:
  1. إنشاء وحدة مستقلة `src/services/auto-launch-service.ts` تتولى التسجيل عبر `app.setLoginItemSettings` مع تحقق ومزامنة مباشرة لمفتاح Electron الأصلي `HKCU\Software\Microsoft\Windows\CurrentVersion\Run\electron.app.quazlink-desktop-runner` وتنظيف أي مفاتيح قديمة مكررة، وكشف `disabledByTaskManager` بدقة عبر `executableWillLaunchAtLogin`.
  2. جعل `autoLaunch: true` هو الإعداد الافتراضي للتثبيت الجديد والحالي (عند عدم ضبطه مسبقاً)، مع إخفاء أيقونة شريط المهام (`skipTaskbar: isHiddenLaunch`) وإظهار إشعار System Tray عند الإقلاع الصامت `--hidden`.
  3. تسجيل المفتاح مباشرة في `installer.nsh` داخل `customInstall` وإزالته بنظافة داخل `customUnInstall` حتى يعمل الإقلاع التلقائي فور التثبيت دون ترك مخلفات بعد الإزالة.

### الدرس #5: قاعدة النشر الإلزامية على المنصة الحية فوراً بعد أي تحديث (`Zero-Forget Platform Deploy`)
- **المشكلة**: تم نشر `v26.10.17` على GitHub Releases فقط دون رفع الـ `.exe` إلى `/data/downloads/` وإعادة بناء حاويات `web` و`api` على سيرفر الإنتاج (`164.68.115.239`)، فظل الموقع الحي `https://app.quazlink.site` يعرض النسخة القديمة `v26.10.16`.
- **القاعدة الإلزامية الصارمة (مطبّقة في `AGENTS.md` وعلى كافة وكلاء المنظومة):** ممنوع نهائياً إعلان اكتمال أي تحديث قبل:
  1. رفع النسخة المرقمة والعامة إلى `164.68.115.239:/data/downloads/` عبر SFTP ذرياً.
  2. مزامنة `/data/quazlink-repo` وإعادة بناء وتشغيل `web` و`api` في `/data/coolify/services/n7serqao6hoykbzgragyiiif`.
  3. التحقق الحي بـ `curl` من ظهور رقم الإصدار الجديد في `https://app.quazlink.site` واستجابة رابط التحميل بـ `200 OK`.

### الدرس #6: كشف إرسال رسائل الواتساب المباشرة وتحديث الرانر التلقائي الصامت (`v26.10.18`)
- **المشكلة (1) — فشل كاذب لإرسال الواتساب المباشر + تسرب للـ AI Status Driver**: كان `whatsapp-node.ts` يعتمد فقط على أسماء `data-icon` القديمة (`msg-check`, `msg-dblcheck`)، وعند تغير DOM واتساب ويب الحديث كان ينتظر 25 ثانية ثم يفشل برسالة `pending clock icon` رغم أن الفاتورة وصلت بـ `✓✓` فعلياً، ثم يسقط خطأً إلى `Autonomous AI Driver` الذي يحاول الضغط على أيقونة الحالة `status-v3`.
- **الحل (1)**:
  1. منع سقوط أخطاء الرسائل المباشرة (`Direct Message`) إلى `AI Status Driver` نهائياً.
  2. أخذ لقطة (`prevOutSnapshot`) قبل الإرسال واستخدام كشف متعدد الإشارات لعلامة الصح (`data-icon*="check"`, `data-testid`, `aria-label`, `svg title`, مع تحقق ذكي من ظهور فقاعة صادرة جديدة + فراغ مربع الكتابة دون ساعة أو خطأ) وطباعة تشخيص فعلي في السجلات.
- **المشكلة (2) — تحديث يدوي للرانر**: كان التحديث يتطلب تدخل المستخدم والضغط على `Update Now`.
- **الحل (2)**:
  1. تفعيل خيار `Automatic Background Updates` افتراضياً مع ربطه في الواجهة و`System Tray`.
  2. فحص واجهة السحابة `https://api.quazlink.site/api/downloads/info` أولاً (مع `Fallback` لـ GitHub Releases) عند الإقلاع وكل 15 دقيقة، وتأجيل التحديث إذا كان `wsClient.isBusy()` نشطاً، ثم تنزيل وتثبيت التحديث بصمت عبر `/S` وإعادة تشغيل الرانر تلقائياً.

### الدرس #7: جلسة واتساب الدافئة الاختيارية (`Keep WhatsApp Ready`) ودرع الحماية ضد الحظر (`v26.10.26`)
- **الهدف**: تسريع مهام الواتساب المتتالية عبر خيار `keepSessionReady` (مغلق افتراضياً للحفاظ على الرام) مع حماية كاملة لرقم الحساب ومنع تضارب البروفايل أو العمليات الشبحية.
- **المعايير الهندسية والأمنية المطبّقة**:
  1. **عزل الجلسات الدافئة (`Warm Session Pool`)**: تجميع جلسات واتساب فقط لكل حساب (`${socialAccountId}_whatsapp`، حد أقصى حسابين، تدوير كسول بعد 6 ساعات أو 50 مهمة، وفحص حي `!page.isClosed()` + `evaluate(() => 1)` قبل الاستخدام).
  2. **منع تضارب قفل البروفايل (`Profile Lock Safety`)**: استدعاء `beginLoginSession` / `endLoginSession` لإغلاق أي جلسة دافئة قبل `openLoginBrowser`، وحظر تنفيذ مهام لنفس الحساب أثناء فتح نافذة مسح الـ QR.
  3. **إغلاق غير متزامن نظيف (`Async Teardown`)**: `wsClient.cleanupAsync()` يوقف الطابور (`queue.clear()`) ويغلق كافة الجلسات الدافئة (بمهلة 4 ثوانٍ) قبل `before-quit` و `SIGINT`/`SIGTERM` و `reinitializeRunnerClient` و `AppUpdater`.
  4. **منع تسريب المستمعات وتداخل المهلة (`Listener & Timeout Hygiene`)**: تسجيل `page.on('dialog')` مرة واحدة لكل `Page` عبر `WeakSet`، وتمرير `AbortSignal` في مهلة 120 ثانية لإيقاف المهمة المعلّقة وإخلاء الجلسة الدافئة فوراً.
  5. **درع الحماية ضد الحظر (`WhatsApp Safety Shield`)**: كشف صريح لإشعارات الحظر وتسجيل الخروج، `Circuit Breaker` معزول لكل حساب واتساب فقط (لا يعطل Facebook/Instagram/TikTok ولا يُحسب عليه أخطاء تحميل الصور أو `whatsappless`)، وتهدئة تكيفية في `LocalJobQueue` (`5-12s` عادي و `15-30s` عند ضغط ≥10 رسائل خلال 10 دقائق) حتى للرسائل الفردية المتتابعة.

### الدرس #8: تبديل محادثات واتساب بدون Reload (`Zero-Reload In-SPA`) وإصلاح الحقن الصامت (`v26.10.27`)
- **المشكلة (1) — Reload كامل مع كل رسالة رغم الجلسة الدافئة**: `sendDirectMessage()` كانت تنفذ `page.goto('https://web.whatsapp.com/send?phone=...')` في كل مهمة، مما يعيد تحميل واتساب ويب (~13 ثانية ضائعة).
- **الحل (1)**: إضافة `tryOpenChatInSpa()` بـ 3 مستويات: (0) إعادة استخدام المحادثة المفتوحة حالياً فوراً لو نفس الرقم (`0ms`)، (1) فتح المحادثة من زر **New Chat** والبحث المباشر داخل نفس الصفحة بدون Reload (لجهات الاتصال المسجلة وغير المسجلة)، (2) الرجوع الآمن لـ `page.goto` كـ Fallback فقط عند الحاجة.
- **المشكلة (2) — فشل الإرسال في الوضع الصامت (`Show Browser Window = OFF`) بخطأ `no-out-msgs`**: في Chromium Headless، دالة `navigator.clipboard.writeText()` تفشل بصمت بسبب عدم التركيز (`Document is not focused`) فيضغط `Ctrl+V` على مربع فارغ ثم `Enter`.
- **الحل (2)**: تحديث `pasteTextViaClipboard()` ليستخدم حدث `ClipboardEvent('paste')` مصطنع ثم التحقق الفعلي من امتلاء المربع، مع Fallback عبر CDP `page.keyboard.insertText()` سطراً بسطر (`Shift+Enter` للأسطر الجديدة)، ثم الضغط على زر الإرسال المرئي قبل اللجوء لـ `Enter`.
