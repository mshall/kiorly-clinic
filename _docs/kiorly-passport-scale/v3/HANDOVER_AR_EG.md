# تسليم V3 (Kiorly One Patient App 03) بالعربي المصري: هيكل مولَّد 2026-12-18، محتاج مراجعة من متحدث أصلي (REVIEW_PENDING)

كل اللي هنا تجريبي (synthetic) وعلى AWS TEST بس. مفيش إنتاج، ولا عيادة حقيقية (ولا د. أحمد)، ولا مريض حقيقي، ولا رفع على المتاجر، ولا موافقة تجارية.

**الحالة النهائية: UNRELEASED (غير مُصدَر).** الصلاحية الحالية ما بتسمحش بنشر للعامة، وأي رقم هنا مش معناه إن المنتج جاهز تجاريا.

## 1. سلّم الحالة (كل درجة منفصلة)
| الدرجة | الوضع | الأساس |
|---|---|---|
| اتبنى (implemented) | وصلنا جزئيا | 20 rows BUILT or beyond |
| اتدمج (merged) | وصلنا جزئيا | 1 V3 PRs in deploy-table.json |
| اتنشر على AWS TEST | لسه ما وصلناش | 0 deploy rows with build id read back |
| نسخة موبايل اتبنت (native built) | لسه ما وصلناش | 0 test binaries recorded |
| اتجرّب على جهاز حقيقي | لسه ما وصلناش | 0 device runs recorded |
| جاهز للتجربة الميدانية (pilot) | لسه ما وصلناش | founder decision, not set by this tool |
| اتنشر للعامة | لسه ما وصلناش | ممنوع تحت التفويض ده |

القاعدة: نشر AWS لوحده عمره ما يثبت إن تطبيق الموبايل اتحدّث. وجود الكود المدموج مش دليل إنه اتجرّب على جهاز.

## 2. أرقام الصفوف (من MANIFEST.json)
- 62 صف في 13 قسم (القسم 02 هو النتيجة المطلوبة للمنتج). الحالات: PLANNED 33، BLOCKED 1، BUILT 3، FIXTURE_TESTED 17، REVIEW_PENDING 1، DEFERRED 2، UNVERIFIED 5.
- مجموعات: g1 (15 صف، 0 مدموج أو أعلى)، g2 (8 صف، 0 مدموج أو أعلى)، g3 (9 صف، 0 مدموج أو أعلى)، g4 (5 صف، 0 مدموج أو أعلى)، g5 (6 صف، 0 مدموج أو أعلى)، g6 (19 صف، 0 مدموج أو أعلى).
- تحذيرات التجميع: 2.

## 3. أدلة V2 (السابق)
- V2 اتسلّم: marketplace على TEST بـ build id `64b75178d9ea247161f5e5911432f1555f112307`، وClinic على `bd41b76c9995b86f19cdd7750450f65d3d3e8756`، ومرجع التسليم `_docs/kiorly-passport-scale/v2/HANDOVER_AR_EG.md` (Clinic a1a7cbbb).
- البند P18-V2-R007 (Shadow Mode) لسه BLOCKED على بوابة MFA عند المؤسس، وده بيأثر على أي ادعاء بتفعيل Marketplace لمستخدمين فعليين.

## 4. قرار الدمج (ADR، القسم 03، المالك g1)
- P03-V3-R001 **FIXTURE_TESTED** (g1): ADR-V3-01 inventory; tsc 0; jest 65 suites 505 pass - store facts UNVERIFIED
- P03-V3-R002 **REVIEW_PENDING** (g1): ADR-V3-01 decision A, identifiers kept - owner review
- P03-V3-R003 **DEFERRED** (g1): legacy-brand scheme, client id, link host cutover - owner decision, mailbox REQUEST
- P03-V3-R004 **UNVERIFIED** (g1): store history, installed population, Apple team id, Play SHA-256 - founder, NEEDS_HUMAN

## 5. المعمارية قبل وبعد والأداء المقاس (القسم 04، g1)
- P04-V3-R001 **BUILT** (g1): MOBILE_ARCHITECTURE_V3.md - design contract, no code
- P04-V3-R002 **FIXTURE_TESTED** (g1): marketplace apps/mobile/perf/measure.mjs, budget.json - Hermes 4,794,268 B android, 4,795,732 B ios
- P04-V3-R003 **UNVERIFIED** (g1): no native build run - cold/warm start, memory, network baseline pending
- P04-V3-R004 **DEFERRED** (g1): CI hook for perf budget - after g2/g3 merge

## 6. مصفوفة التوافق (T12، من تمرين الإصدار)
| رقم البناء | الخدمة الأساسية | Discover مؤهل | السجل الطبي |
|---|---|---|---|
| 200 | شغالة | لأ | محفوظ |
| 220 | شغالة | لأ | محفوظ |
| 240 | شغالة | لأ | محفوظ |
| 250 | شغالة | أيوه | محفوظ |
| 260 | شغالة | أيوه | محفوظ |
| 300 | شغالة | أيوه | محفوظ |

أدنى بناء متوافق مع Discover حسب الإعداد التجريبي: **250**. تخزين التطبيق المشفّر (schema 2 إلى 3) في اتجاه واحد: الرجوع لنسخة أقدم بيطلب تسجيل دخول تاني ومزامنة من السيرفر، والبيانات على السيرفر ما بتتأثرش.

ده نموذج مرجعي (MODEL) مش نسخ موبايل حقيقية.

## 7. كتالوج المسارات (القسم 09، g4)
المسارات المسجّلة في نموذج التمرين: `pharmacy-receipt` ← invoice، `lab` ← result، `imaging` ← report، `clinic` ← appointment، `dental` ← plan، `nursing` ← visit، `sharing` ← consent-review، `payment` ← verified-checkout، `arrival` ← check-in، `invitation` ← connection، `marketplace-invite` ← discover.

المالك g4:
- لسه مفيش دليل (UNVERIFIED): المالك لسه ما سجّلش صفوف مدموجة أو متحقق منها.

## 8. جدول الإتاحة (rollout truth table، من T06)
144 تركيبة (منطقة × خدمة × مدعو × بناء × منصة): الواجهة والرابط والسيرفر متفقين في 144، ومختلفين في 0.

| الشخص | الخدمة | مدعو | الإتاحة | حجز جديد |
|---|---|---|---|---|
| existing | doctor | لأ | full | مسموح |
| existing | doctor | أيوه | full | مسموح |
| existing | dental | لأ | full | مسموح |
| existing | dental | أيوه | full | مسموح |
| existing | lab | لأ | teaser | ممنوع |
| existing | lab | أيوه | full | مسموح |
| existing | radiology | لأ | teaser | ممنوع |
| existing | radiology | أيوه | teaser | ممنوع |
| existing | pharmacy | لأ | teaser | ممنوع |
| existing | pharmacy | أيوه | teaser | ممنوع |
| existing | nursing | لأ | teaser | ممنوع |
| existing | nursing | أيوه | teaser | ممنوع |
| d2 | doctor | لأ | none | ممنوع |
| d2 | doctor | أيوه | none | ممنوع |
| d2 | dental | لأ | none | ممنوع |
| d2 | dental | أيوه | none | ممنوع |
| d2 | lab | لأ | none | ممنوع |
| d2 | lab | أيوه | none | ممنوع |
| d2 | radiology | لأ | none | ممنوع |
| d2 | radiology | أيوه | none | ممنوع |
| d2 | pharmacy | لأ | none | ممنوع |
| d2 | pharmacy | أيوه | none | ممنوع |
| d2 | nursing | لأ | none | ممنوع |
| d2 | nursing | أيوه | none | ممنوع |
| uae | doctor | لأ | none | ممنوع |
| uae | doctor | أيوه | none | ممنوع |
| uae | dental | لأ | none | ممنوع |
| uae | dental | أيوه | none | ممنوع |
| uae | lab | لأ | none | ممنوع |
| uae | lab | أيوه | none | ممنوع |
| uae | radiology | لأ | none | ممنوع |
| uae | radiology | أيوه | none | ممنوع |
| uae | pharmacy | لأ | none | ممنوع |
| uae | pharmacy | أيوه | none | ممنوع |
| uae | nursing | لأ | none | ممنوع |
| uae | nursing | أيوه | none | ممنوع |

(بناء حديث على iOS فقط؛ الجدول الكامل في `tools/passport-qualify/v3/evidence/rehearsal.json`.) الجدول الرسمي للقرار مسؤولية g3 (القسم 07):
- لسه مفيش دليل (UNVERIFIED): المالك لسه ما سجّلش صفوف مدموجة أو متحقق منها.

## 9. الشاشات الرئيسية والتجربة (الأقسام 05 و06، g2)
- لسه مفيش دليل (UNVERIFIED): المالك لسه ما سجّلش صفوف مدموجة أو متحقق منها.

## 10. مسودات المتجر واللغات واللقطات (القسم 10، g5)
مسودات فقط، ولا رفع ولا تعديل لأي صفحة عامة. ترجمات الفرنسي والإسباني آلية وحالتها REVIEW_PENDING. اللقطات لازم تكون حقيقية ومعقّمة وبتوضّح نوع الجهاز (جهاز حقيقي، emulator، simulator، متصفح)؛ ممنوع لقطات مفبركة.
- لسه مفيش دليل (UNVERIFIED): المالك لسه ما سجّلش صفوف مدموجة أو متحقق منها.

## 11. تعريفات لوحة التبني والخصوصية (القسم 11، g5)
- لسه مفيش دليل (UNVERIFIED): المالك لسه ما سجّلش صفوف مدموجة أو متحقق منها.

## 12. تمرين الإصدار T01-T12 (القسم 12)
نتيجة النموذج المرجعي: 12 اختبار، 24 خطوة، 142 تأكيد على قنوات (شاشة، API، حالة مخزّنة، أحداث، صلاحيات، عدم وجود كتابة غير مقصودة). خطوات فاشلة: مفيش.

| الاختبار | العنوان | النموذج | المنتج (صفوف المالكين) | نسخة موبايل | جهاز | مستضاف |
|---|---|---|---|---|---|---|
| T01 | Upgrade a prior supported install | PASS | UNVERIFIED | UNVERIFIED | UNVERIFIED | UNVERIFIED |
| T02 | Register from six products and independently; context isolation | PASS | UNVERIFIED | UNVERIFIED | UNVERIFIED | UNVERIFIED |
| T03 | Direct care with Marketplace disabled and discovery down | PASS | UNVERIFIED | UNVERIFIED | UNVERIFIED | UNVERIFIED |
| T04 | hidden to active with one binary | PASS | UNVERIFIED | UNVERIFIED | UNVERIFIED | UNVERIFIED |
| T05 | Decline, retain direct use, withdraw before dispatch | PASS | UNVERIFIED | UNVERIFIED | UNVERIFIED | UNVERIFIED |
| T06 | Area/vertical/cohort/platform/old-build agreement | PASS | UNVERIFIED | UNVERIFIED | UNVERIFIED | UNVERIFIED |
| T07 | Pause and recover with obligations | PASS | UNVERIFIED | UNVERIFIED | UNVERIFIED | UNVERIFIED |
| T08 | Every link: installed/uninstalled, auth states, replay, revoke | PASS | UNVERIFIED | UNVERIFIED | UNVERIFIED | UNVERIFIED |
| T09 | Corrupt config, offline start, stale cache, module crash, interrupted sync | PASS | UNVERIFIED | UNVERIFIED | UNVERIFIED | UNVERIFIED |
| T10 | Locales, RTL, assistive, low-end, browser, lifecycle | PASS | UNVERIFIED | UNVERIFIED | UNVERIFIED | UNVERIFIED |
| T11 | Metrics reconciliation and suppression | PASS | UNVERIFIED | UNVERIFIED | UNVERIFIED | UNVERIFIED |
| T12 | Rollback and older clients | PASS | UNVERIFIED | UNVERIFIED | UNVERIFIED | UNVERIFIED |

المعنى: طبقة النموذج بتنفّذ التأكيدات فعلا؛ باقي الطبقات UNVERIFIED لحد ما يتوفر بناء موقّع وجهاز وتشغيل مستضاف (القسم 13).

### الأجزاء اللي ما اتنفّذتش (skipped، بسبب)
- T01.1: real prior-store binary upgraded over a device install
- T03.1: same journey on a native binary with network blackhole for discovery hosts
- T04.1: proof of no reinstall on a real device (installed version, update channel, process lifecycle)
- T07.3: delayed payment callback, price change mid-checkout and provider suspension with real services
- T08.3: OS-level Universal Links / App Links association per flavor (apple-app-site-association, assetlinks.json) and push bindings
- T10.1: screen-reader traversal, text scaling, contrast, reduced motion, keyboard and touch
- T10.1: low-memory Android and supported iOS hardware, native lifecycle (background/kill/restore)
- T10.1: browser/PWA fallback of every link kind
- T11.1: measured web-to-app conversion, D7/D30/D90 retention, incremental cost per acquired patient
- T12.2: older native binaries installed over the new one and rolled back through a store/track

## 13. بوابات الإصدار (القسم 13)
| البوابة | الشرط | النتيجة | عدد التأكيدات |
|---|---|---|---|
| G1 | wrong patient access | MODEL_PASS | 6 |
| G2 | duplicated identity from activation | MODEL_PASS | 4 |
| G3 | double booking | MODEL_PASS | 2 |
| G4 | duplicate payment | MODEL_PASS | 1 |
| G5 | lost confirmed history | MODEL_PASS | 6 |
| G6 | exposed private records | MODEL_PASS | 4 |
| G7 | broken core care during marketplace outage | MODEL_PASS | 7 |
| G8 | unenforced eligibility | MODEL_PASS | 10 |

أي FAIL هنا يوقف قبول الإصدار لحد التصحيح وإعادة الاختبار. نجاح النموذج ما يلغيش ضرورة الاختبار على المنتج الحقيقي.

## 14. الـ PRs وCI وأرقام التشغيل
- g6 kiorly-clinic #330 MERGED c8221b4a229e7b8f1241bc7dcd08fe770d3dee24  
تفاصيل كل صف في `DEPLOY_TABLE.md`. حالة CI لكل مراجعة نهائية تتسجّل هنا بعد الدمج (لسه UNVERIFIED).

## 15. الأدلة المستضافة والبناءات
- نسخ موبايل اتبنت: ولا واحدة (محتاجة توقيع تجريبي معتمد وجهاز؛ الحالة BLOCKED لحد ما يتوفروا).
- تشغيل على أجهزة: ولا واحد.
- ملفات ربط النطاقات (apple-app-site-association / assetlinks.json) لكل flavor: UNVERIFIED.

## 16. Runbook الرجوع (rollback)
1. إعدادات التحكم: انشر إعداد جديد بنسخة أعلى فيه القيم الآمنة (ما بنرجّعش رقم النسخة لورا). الإعداد الآمن: Passport والرعاية المباشرة شغالين، Discover كارت أو قايمة انتظار في مصر بس، وباقي الدول مخفي.
2. kill switch: بيوقف الحجز الجديد فورا ويحافظ على المواعيد المؤكدة والمدفوعات والاستردادات.
3. نشر الـ API/الويب: عن طريق workflow `Deploy to AWS` أو `Deploy to kx-test` بالنسخة السابقة، وتأكد من build-id ونقطة الصحة (health ready).
4. الموبايل: ما بنستخدمش مسار متجر. الرجوع لنسخة أقدم بيحتاج إعادة تسجيل دخول وإعادة مزامنة (التخزين المحلي في اتجاه واحد).
5. بعد أي رجوع: أعد T03 وT07 وT12 وتأكد من السجلات المؤكدة.

## 17. قرارات المالك المطلوبة
- بوابات الفلاجات المقفولة (MFA) وقرار ظهور Discover ومدى التفعيل: عند المؤسس فقط.
- أي قرار نهائي بخصوص هوية المتجر أو إيقاف تطبيق قديم (غير قابل للرجوع): موافقة المؤسس.
- مراجعة الترجمة العربية والفرنسية والإسبانية.

## 18. أمر الاستئناف الوحيد
```
cd /Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-clinics-management/claude-v3-g6 && git fetch && git merge origin/main && npm run passport:v3:manifest && npm run passport:v3:test && npm run passport:v3:qualify
```
