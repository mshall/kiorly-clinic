# تسليم V3 (Kiorly One Patient App 03) بالعربي المصري: هيكل مولَّد 2026-12-18، محتاج مراجعة من متحدث أصلي (REVIEW_PENDING)

كل اللي هنا تجريبي (synthetic) وعلى AWS TEST بس. مفيش إنتاج، ولا عيادة حقيقية (ولا د. أحمد)، ولا مريض حقيقي، ولا رفع على المتاجر، ولا موافقة تجارية.

**الحالة النهائية: UNRELEASED (غير مُصدَر).** الصلاحية الحالية ما بتسمحش بنشر للعامة، وأي رقم هنا مش معناه إن المنتج جاهز تجاريا.

## 1. سلّم الحالة (كل درجة منفصلة)
| الدرجة | الوضع | الأساس |
|---|---|---|
| اتبنى (implemented) | وصلنا جزئيا | 31 rows BUILT or beyond |
| اتدمج (merged) | وصلنا جزئيا | 12 V3 PRs in deploy-table.json |
| اتنشر على AWS TEST | وصلنا جزئيا | 8 deploy rows with build id read back |
| نسخة موبايل اتبنت (native built) | لسه ما وصلناش | 0 test binaries recorded |
| اتجرّب على جهاز حقيقي | لسه ما وصلناش | 0 device runs recorded |
| جاهز للتجربة الميدانية (pilot) | لسه ما وصلناش | founder decision, not set by this tool |
| اتنشر للعامة | لسه ما وصلناش | ممنوع تحت التفويض ده |

القاعدة: نشر AWS لوحده عمره ما يثبت إن تطبيق الموبايل اتحدّث. وجود الكود المدموج مش دليل إنه اتجرّب على جهاز.

## 2. أرقام الصفوف (من MANIFEST.json)
- 62 صف في 13 قسم (القسم 02 هو النتيجة المطلوبة للمنتج). الحالات: PLANNED 24، BLOCKED 1، BUILT 3، FIXTURE_TESTED 26، REVIEW_PENDING 1، DEFERRED 2، UNVERIFIED 3، MERGED 1، DEPLOYED_TEST 1.
- مجموعات: g1 (15 صف، 0 مدموج أو أعلى)، g2 (8 صف، 0 مدموج أو أعلى)، g3 (9 صف، 0 مدموج أو أعلى)، g4 (5 صف، 0 مدموج أو أعلى)، g5 (6 صف، 0 مدموج أو أعلى)، g6 (19 صف، 2 مدموج أو أعلى).
- تحذيرات التجميع: 12.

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
- P07-V3-R001 **FIXTURE_TESTED** (g3): apps/api/src/passport-v3-g3/visibility-core.ts, visibility-core.unit.spec.ts - nine visibilities, one decision table (DECISION_TABLE, GET admin/passport-v2/app-control/decision-table), market mode ceiling, DISABLED forbids commerce, SHADOW never exposes simulated supply
- P07-V3-R002 **FIXTURE_TESTED** (g3): visibility-core.ts evaluateModule, tests scope, rollout, cross-market - env/country/governorate/city/district/vertical/service/platform/min build/cohort, deterministic percentage that only grows, strict then restrictions then rollout, most restrictive wins, cross-market denied, direct care independent
- P07-V3-R003 **FIXTURE_TESTED** (g3): preview-core.ts, app-control.service.ts, test/passport-v3-g3.int.spec.ts - synthetic preview (3000 people plus 11 personas), impacted count, version diff, owner and reason, effective time, expiry cap 30 days, second approver when widening, kill switch at once, rollback as new version, append-only audit; hosted run with admin session NOT RUN
- P07-V3-R004 **FIXTURE_TESTED** (g3): config-core.ts resolveConfig, config-core.unit.spec.ts - strict schema (unknown fields and code rejected), checksum, max age 15 min, missing, corrupt, expired, stale, conflicting, out-of-order, wrong env, not yet effective; safe default keeps core open and stops commerce
- P07-V3-R005 **FIXTURE_TESTED** (g3): recheck(), POST me/passport-v2/app-control/recheck - server re-evaluates every sensitive action and link, never performs it, obligations stay open; client claims of internal or invited ignored (int test); no executable behavior in config
- P08-V3-R001 **FIXTURE_TESTED** (g3): activation-core.ts EG_OVERLAY_RULES, preview-activation.unit.spec.ts, int test - doctors and dental ACTIVE, lab INVITE_ONLY, imaging/pharmacy/nursing COMING_SOON, second district HIDDEN, UAE and Saudi HIDDEN, independent per vertical; TEST fixture only
- P08-V3-R002 **FIXTURE_TESTED** (g3): optIn(), AppControlService.optIn, int test - own choice only (automatic refused), verified identity, current terms shown then accepted, only missing fields, delegation recheck refuses dependents until the owning service answers, pseudonymous account key, refusal keeps direct care
- P08-V3-R003 **FIXTURE_TESTED** (g3): activation-core.ts SlotBook, onQuoteChange, onPaymentCallback, onProviderSuspended, onVisibilityRollback - last slot race, price or eligibility change, delayed and duplicate callback, provider suspension, rollback mid booking; pure decision model, the booking owner (passport-care) does not call it yet (DEFERRED, owner g3 follow-up or booking owner)
- P08-V3-R004 **FIXTURE_TESTED** (g3): pauseEffects, reconcile, recordReservationSource, commissionEligible - pause stops acquisition and preserves appointments, rescheduling, statements, refunds, results, complaints; ledger reconciles; source and agreement stored once per booking; historic direct relationships never earn a commission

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
| T01 | Upgrade a prior supported install | PASS | UNVERIFIED | UNVERIFIED | UNVERIFIED | PASS |
| T02 | Register from six products and independently; context isolation | PASS | UNVERIFIED | UNVERIFIED | UNVERIFIED | UNVERIFIED |
| T03 | Direct care with Marketplace disabled and discovery down | PASS | PASS | UNVERIFIED | UNVERIFIED | PASS |
| T04 | hidden to active with one binary | PASS | PASS | UNVERIFIED | UNVERIFIED | PASS |
| T05 | Decline, retain direct use, withdraw before dispatch | PASS | PASS | UNVERIFIED | UNVERIFIED | UNVERIFIED |
| T06 | Area/vertical/cohort/platform/old-build agreement | PASS | PASS | UNVERIFIED | UNVERIFIED | PASS |
| T07 | Pause and recover with obligations | PASS | PASS | UNVERIFIED | UNVERIFIED | UNVERIFIED |
| T08 | Every link: installed/uninstalled, auth states, replay, revoke | PASS | PASS | UNVERIFIED | UNVERIFIED | BLOCKED |
| T09 | Corrupt config, offline start, stale cache, module crash, interrupted sync | PASS | PASS | UNVERIFIED | UNVERIFIED | UNVERIFIED |
| T10 | Locales, RTL, assistive, low-end, browser, lifecycle | PASS | UNVERIFIED | UNVERIFIED | UNVERIFIED | UNVERIFIED |
| T11 | Metrics reconciliation and suppression | PASS | PASS | UNVERIFIED | UNVERIFIED | UNVERIFIED |
| T12 | Rollback and older clients | PASS | PASS | UNVERIFIED | UNVERIFIED | PASS |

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
- g1 kiorly-marketplace #352 (أقسام 04) DEPLOYED_TEST 61b7f9f0ebbe05a4c59adacfcdd10c172184a1ca Deploy to kx-test 50378190703 (main CI 50371434734 success) e6616794e393ca5ff666e30e4f237ce9f2b4a5b6
- g3 kiorly-marketplace #353 (أقسام 07,08) DEPLOYED_TEST bfb37c7c389f6a30961d4264e615fde79f2d7d01 Deploy to kx-test 50378190703 (main CI 50371434734 success) e6616794e393ca5ff666e30e4f237ce9f2b4a5b6
- g5 kiorly-marketplace #354 (أقسام 10,11) DEPLOYED_TEST 2f74e3dffa3ad7130435856135319b45630444d1 Deploy to kx-test 50378190703 (main CI 50371434734 success) e6616794e393ca5ff666e30e4f237ce9f2b4a5b6
- g2 kiorly-marketplace #355 (أقسام 05,06) DEPLOYED_TEST 8ada23d1d112c90eb8b1956d6994266173ff46e7 Deploy to kx-test 50378190703 (main CI 50371434734 success) e6616794e393ca5ff666e30e4f237ce9f2b4a5b6
- g4 kiorly-marketplace #365 (أقسام 09) DEPLOYED_TEST d3167503171bc302514429138c2145830e52cdb6 Deploy to kx-test 50378190703 (main CI 50371434734 success) e6616794e393ca5ff666e30e4f237ce9f2b4a5b6
- g5 kiorly-marketplace #376 (أقسام 10) DEPLOYED_TEST d05c24aa0abf7e4f8e6dd41e7205a7bdfb2c49c8 Deploy to kx-test 50378190703 (main CI 50371434734 success) e6616794e393ca5ff666e30e4f237ce9f2b4a5b6
- g4 kiorly-marketplace #378 (أقسام 09) DEPLOYED_TEST e6616794e393ca5ff666e30e4f237ce9f2b4a5b6 Deploy to kx-test 50378190703 (main CI 50371434734 success) e6616794e393ca5ff666e30e4f237ce9f2b4a5b6
- g6 kiorly-clinic #330 (أقسام 12,13) MERGED c8221b4a229e7b8f1241bc7dcd08fe770d3dee24  
- g1 kiorly-clinic #329 (أقسام 01,03,04) MERGED ea827f9f4b7fbf43d434767e0b81b5672b1cbb9b  
- g5 kiorly-clinic #331 (أقسام 10,11) MERGED 1054a599dab060aa98973dcf6a25f8b24ed655b3  
- logos kiorly-clinic #340 (أقسام 10) DEPLOYED_TEST 8fc03a17cda0c5d8754dd8c46827d683a3fc0bc8 Deploy to AWS (web) 50352753418 success 3ffea9103915b8ae39a9f8bddbfb34e998be5ef9
- g6 kiorly-clinic #350 (أقسام 12,13) MERGED 2f944524b760957307c605726fcd22372d77db25  
تفاصيل كل صف في `DEPLOY_TABLE.md`. نتيجة الـ specs المدموجة (marketplace `e6616794`، على Postgres محلي خاص وبيانات تجريبية، مستوى FIXTURE_TESTED مش مستضاف): unit 434/434 في 30 ملف، integration 296/297 في 20 ملف.

## 15. الأدلة المستضافة والبناءات
- نسخ موبايل اتبنت: ولا واحدة (محتاجة توقيع تجريبي معتمد وجهاز؛ الحالة BLOCKED لحد ما يتوفروا).
- تشغيل على أجهزة: ولا واحد.
- ملفات ربط النطاقات (apple-app-site-association / assetlinks.json): served (HTTP 200/200) but placeholders=true and com.kiorly.app listed=false; Apple Team ID and Android SHA-256 fingerprints missing, so Universal Links/App Links are not verifiable. الحالة BLOCKED لحد ما المؤسس يدّي Apple Team ID وبصمات SHA-256 الخاصة بتوقيع Android لتطبيق `com.kiorly.app`.

### فحوصات AWS TEST المستضافة (من غير تسجيل دخول، قراءة بس، V3H01..V3H07)
| الفحص | النتيجة | الملاحظة |
|---|---|---|
| V3H01.marketplace.build | PASS | buildId e6616794e393ca5ff666e30e4f237ce9f2b4a5b6 built 2026-12-18T20:10:19.275Z; expected e6616794e393ca5ff666e30e4f237ce9f2b4a5b6 |
| V3H02.marketplace.health | PASS | HTTP 200 |
| V3H03.clinic.build | PASS | buildId 3ffea9103915b8ae39a9f8bddbfb34e998be5ef9 |
| V3H04.auth-enforced | PASS | 16 routes refuse an anonymous caller (401/403) |
| V3H05.links-default-off | PASS | links flag KX_PASSPORT_V3_G4_LINKS is OFF on TEST: preview 403 FEATURE_DISABLED, issue 403 FEATURE_DISABLED; x-robots-tag noindex, nofollow; safe default confirmed, link behaviour behind the flag is NOT exercised here |
| V3H06.association-files | BLOCKED | served (HTTP 200/200) but placeholders=true and com.kiorly.app listed=false; Apple Team ID and Android SHA-256 fingerprints missing, so Universal Links/App Links are not verifiable |
| V3H07.security-headers | PASS | referrer-policy no-referrer, x-robots-tag noindex, nofollow |

التشغيل: 2026-12-18T20:25:53.078Z. الفحوصات دي بتثبت إن البناء والصحة والمصادقة وحالة الأمان الافتراضية سليمين (VERIFIED_TEST للصفوف PASS بس). **مش** بتثبت رحلات المريض بعد تسجيل الدخول ولا سلوك الروابط والتنقل بعد تشغيل الفلاجات، لأن مفيش دخول تجريبي مسموح وكل الفلاجات المقفولة OFF.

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

## 17ب. قضايا ونواقص مفتوحة (من release-state.json)
- **V3-F01** (BLOCKED، المالك: المؤسس (جلسة admin لـ tofu apply)): مفتاح روابط V3 (KX_PASSPORT_V3_G4_LINKS) مكتوب true في قالب kx-test، لكن السيرفر على TEST بيرد 403 FEATURE_DISABLED (فحص V3H05). نشر kx-test بيغيّر الصورة بس، ومتغيرات البيئة بتتحط من infra/tofu (container-service). يعني الإعدادات PASSPORT_V3_* (التنقل، قريبا، التحكم، النمو) غالبا نفس الحكاية ومحدش يقدر يأكدها من غير تسجيل دخول. لحد ما تتطبّق، أي رحلة V3 على TEST بعد الفلاجات UNVERIFIED.
- **V3-B01** (BLOCKED، المالك: المؤسس (Apple Team ID وSHA-256 لتوقيع Play)): ملفات apple-app-site-association وassetlinks.json على app.test.kiorly.com فيها TODO_NEEDS_HUMAN وبتخص com.kiorly.business بس، ومفيهاش com.kiorly.app. Universal Links وApp Links مش قابلة للتحقق (فحص V3H06).
- **V3-B02** (BLOCKED، المالك: المؤسس + مسار البناء المعتمد): مفيش نسخة موبايل مبنية بتوقيع تجريبي، ولا جهاز: native_built وdevice_verified مش وصلنا. T01 وT10 وT12 على تطبيق حقيقي ماتعملوش.
- **V3-T01** (UNVERIFIED، المالك: g3): في تشغيل integration الكامل (296 من 297) اختبار واحد في passport-v3-g3 فشل ("participation is refused where the service is not open"، خطأ PREVIEW_ERRORS من propose)، ونجح لما اتشغّل الملف لوحده (9 من 9). يبان إنه اعتماد على ترتيب الاختبارات؛ السبب لسه ماتحددش. مفيش دليل إنه عيب في المنتج، لكن لازم g3 يعزل الاختبار.
- **V3-I01** (MERGED، المالك: coordinator): الـ CI الرئيسي لـ marketplace على d3167503 فشل مرة (تضارب prefix للـ migration في growth-w8a2-schema) واتصلح بـ PR #378 (e6616794)، وده البناء المنشور على TEST. مفيش أثر على بيانات.
- **V3-U01** (UNVERIFIED، المالك: المالكين g1-g5): ملفات PROGRESS للمجموعات g1-g5 لسه فيها FIXTURE_TESTED وبعضها صيغة مش بتتفسّر، مفيش MERGED أو DEPLOYED_TEST (g6 ما بيعدّلش ملفات غيره). حالة الدمج والنشر الفعلية في DEPLOY_TABLE.md.
- **V3-U02** (UNVERIFIED، المالك: g3 + المؤسس): استعادة إعدادات TEST الآمنة (Passport والرعاية المباشرة شغالين، اكتشاف مصر teaser أو waitlist بس) ما اتقراش من الـ admin لأن مفيش جلسة admin. g6 ما غيّرش أي إعداد على TEST، يعني الوضع الافتراضي لسه زي ما هو.
- **V3-R01** (REVIEW_PENDING، المالك: متحدث أصلي): النسخة العربية المصرية للتسليم مولّدة وتحتاج مراجعة لغوية. الفرنسي والإسباني ترجمة آلية.

## 17ج. محتاج بوابة المؤسس (مش هنقلبها إحنا)
- فلاجات launch-locked ومحمية بـ MFA بتفضل OFF ومحدش قلبها: clinic.passport_* (منها clinic.passport_v2_commerce_v1)، فلاجات بوابة Passport للصيدلية والمعمل والأشعة والأسنان، ترجمة fr/es، KX_PAY_*، kiorly.patient_insurance. القرار والتسجيل عند المؤسس بس.
- P18-V2-R007 (Shadow Mode) لسه BLOCKED على خطوة admin MFA.
- Apple Team ID وSHA-256 لشهادة Play لـ com.kiorly.app (وبعدها نسخة موبايل تجريبية موقّعة بمسار معتمد).
- tofu apply لتفعيل متغيرات PASSPORT_V3_* و KX_PASSPORT_V3_G4_LINKS على TEST (جلسة admin عند المؤسس).
- فحص خصوصية deviceRef، وقرار حزمة اللوجو مقابل brief الـ waveform القديم، واختيار أيقونة Business (A/B/C).
- أي نشر عام أو رفع على المتاجر ممنوع تحت التفويض ده، والحالة النهائية UNRELEASED.

## 18. أمر الاستئناف الوحيد
```
cd /Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-clinics-management/g6-v3-final && git fetch && git merge origin/main && npm run passport:v3:test && G6_MARKETPLACE_DIR=<marketplace worktree at the deployed SHA> TEST_DATABASE_URL=<private local postgres> node tools/passport-qualify/v3/product-run.mjs && node tools/passport-qualify/v3/hosted-run.mjs --expect-marketplace <sha> && npm run passport:v3:qualify
```
