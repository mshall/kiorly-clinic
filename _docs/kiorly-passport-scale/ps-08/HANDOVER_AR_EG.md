# تسليم PASSPORT_SCALE_01: جلسة ps-08 (17 ديسمبر 2026)

اتولّد أوتوماتيك من ملفات الأدلة (آخر تشغيل 2026-12-17T15:03:57.330Z). مفيش رقم هنا مكتوب بإيدي: كل رقم طالع من الـ tools.

ملاحظة مهمة: الـ Part A فيه **30 قسم** مش 32. الـ 32 قسم بتوع Part B (KIORLY_CLOSURE_32) سياق بس. الجدول تحت ماشي على الـ 30 قسم بنفس ترتيبهم الأصلي.

## النتيجة الفعلية وأهم العوائق

- اللي اتبنى واتجرّب: harness لرحلة المرجع (12 رحلة، 21 خطوة)، جداول الحقيقة (viewer / payer / importer، مصدر الحجز والرسوم، حالة الإطلاق والقناة)، بوابة CI بتفشّل أي action نشط من غير صلاحية أو اختبار أو دليل بالـ 4 لغات، 15 صف قبول، محاكي الإطلاق، موديل الـ cohort، حزم الدول (EG, AE, SA)، وتمرين rollback وrestore على بيانات synthetic.
- نتيجة الرحلات: ما فيش رحلة نجحت end-to-end. السبب إن علامات المنتج (clinic.passport_identity_v1 وclinic.passport_portal_v1 وغيرها) **launch-locked** ولسه محتاجة بوابة المؤسس بالـ MFA، ومفيش tenant تجريبي متاح ليا، وأقسام تانية (consent, Vault, booking) لسه ما اتدمجتش من أصحابها. كل ده متسجّل UNVERIFIED أو BLOCKED، مش PASS.
- صفوف القبول الـ 15: {"PASS":0,"FAIL":0,"UNVERIFIED":15,"BLOCKED":0,"NOT_APPLICABLE":0}. مفيش صف ACCEPTED، لإن الـ UI والـ device والـ audit لسه من غير دليل.
- الفحوصات المستضافة على AWS TEST من غير تسجيل دخول: {"PASS":10,"FAIL":0,"UNVERIFIED":0,"BLOCKED":2,"NOT_APPLICABLE":0}. اللغتين fr و es لسه بتتقدّم بالعربي لحد ما المؤسس يسجّل البوابة ويظبط SITE_SERVED_LOCALES.
- تمرين rollback/restore: 21/21 فحص نجح على Postgres 16 مؤقت وبيانات synthetic. ده **مش** restore مستضاف على AWS.

## ستة مستويات منفصلة (من صفوف الـ manifest)

| المستوى | العدد | من |
|---|---|---|
| Engineering (BUILT فما فوق) | 53 | 139 |
| Merged | 30 | 139 |
| TEST-deployed | 11 | 139 |
| Hosted-verified | 0 | 139 |
| Pilot-eligible | 0 | 139 |
| Live-commercial | 0 | 139 |

Pilot-eligible وLive-commercial بصفر لإن الاتنين محتاجين قرارات بشرية (دليل فهم المستخدمين، جاهزية الدعم، اتفاقيات المزودين، مراجعة قانونية) ومفيش حاجة منهم اتعملت.

## جدول الأقسام (30 قسم بترتيبها الأصلي)

| # | القسم | المسؤول | الصفوف | Merged فما فوق | Deployed | Blocked | أول صف لسه مش خلصان | الخطوة الجاية |
|---|---|---|---|---|---|---|---|---|
| 01 | Product boundaries | ps-01 | 4 | 1 | 0 | 0 | P01-R002 (PLANNED) | Owner session to inspect current behaviour, classify existing/partial/absent, th |
| 02 | Lifecycle | ps-02 | 5 | 5 | 0 | 0 | كلها Merged فما فوق | تحقق على TEST بعد النشر |
| 03 | Claim existing profile | ps-02 | 8 | 1 | 0 | 0 | P03-R002 (FIXTURE_TESTED) | Owner session to inspect current behaviour, classify existing/partial/absent, th |
| 04 | Stable identifiers | ps-02 | 6 | 5 | 0 | 0 | P04-R004 (FIXTURE_TESTED) | Owner session to inspect current behaviour, classify existing/partial/absent, th |
| 05 | Registration and reception | ps-03 | 8 | 1 | 1 | 0 | P05-R001 (RUNNING) | Owner session to inspect current behaviour, classify existing/partial/absent, th |
| 06 | Activation touchpoints | ps-03 | 6 | 5 | 5 | 0 | P06-R001 (RUNNING) | Owner session to inspect current behaviour, classify existing/partial/absent, th |
| 07 | No-install access | ps-03 | 4 | 0 | 0 | 0 | P07-R001 (RUNNING) | Owner session to inspect current behaviour, classify existing/partial/absent, th |
| 08 | Branded provider portal | ps-03 | 6 | 4 | 4 | 0 | P08-R003 (PLANNED) | Owner session to inspect current behaviour, classify existing/partial/absent, th |
| 09 | Marketplace listing drafts | ps-05 | 5 | 0 | 0 | 0 | P09-R001 (PLANNED) | Owner session to inspect current behaviour, classify existing/partial/absent, th |
| 10 | Unified booking | ps-05 | 5 | 0 | 0 | 0 | P10-R001 (PLANNED) | Owner session to inspect current behaviour, classify existing/partial/absent, th |
| 11 | Patient inbox | ps-03 | 4 | 1 | 1 | 0 | P11-R001 (RUNNING) | Owner session to inspect current behaviour, classify existing/partial/absent, th |
| 12 | Connected care timeline | ps-03 | 3 | 0 | 0 | 0 | P12-R001 (PLANNED) | Owner session to inspect current behaviour, classify existing/partial/absent, th |
| 13 | Cross-provider service requests | ps-05 | 5 | 0 | 0 | 0 | P13-R001 (PLANNED) | Owner session to inspect current behaviour, classify existing/partial/absent, th |
| 14 | Patient-led provider connection | ps-05 | 4 | 0 | 0 | 0 | P14-R001 (PLANNED) | Owner session to inspect current behaviour, classify existing/partial/absent, th |
| 15 | Financial center | ps-06 | 4 | 3 | 0 | 1 | P15-R003 (BLOCKED) | Owner session to inspect current behaviour, classify existing/partial/absent, th |
| 16 | Insurance readiness | ps-06 | 4 | 4 | 0 | 0 | كلها Merged فما فوق | تحقق على TEST بعد النشر |
| 17 | Family workspace | ps-04 | 4 | 0 | 0 | 0 | P17-R001 (PLANNED) | Owner session to inspect current behaviour, classify existing/partial/absent, th |
| 18 | Trust | ps-05 | 4 | 0 | 0 | 0 | P18-R001 (PLANNED) | Owner session to inspect current behaviour, classify existing/partial/absent, th |
| 19 | Health Vault and portability | ps-04 | 5 | 0 | 0 | 0 | P19-R001 (PLANNED) | Owner session to inspect current behaviour, classify existing/partial/absent, th |
| 20 | Consent center and QR sharing | ps-04 | 6 | 0 | 0 | 0 | P20-R001 (PLANNED) | Owner session to inspect current behaviour, classify existing/partial/absent, th |
| 21 | Recovery and exceptions | ps-02 | 4 | 0 | 0 | 0 | P21-R001 (FIXTURE_TESTED) | Owner session to inspect current behaviour, classify existing/partial/absent, th |
| 22 | Supply and demand intelligence | ps-07 | 3 | 0 | 0 | 0 | P22-R001 (PLANNED) | Owner session to inspect current behaviour, classify existing/partial/absent, th |
| 23 | Launch readiness engine | ps-07 | 4 | 0 | 0 | 0 | P23-R001 (PLANNED) | Owner session to inspect current behaviour, classify existing/partial/absent, th |
| 24 | Waitlist | ps-07 | 3 | 0 | 0 | 0 | P24-R001 (PLANNED) | Owner session to inspect current behaviour, classify existing/partial/absent, th |
| 25 | Activation without repeat registration | ps-05 | 3 | 0 | 0 | 0 | P25-R001 (PLANNED) | Owner session to inspect current behaviour, classify existing/partial/absent, th |
| 26 | One patient application | ps-08 | 3 | 0 | 0 | 0 | P26-R001 (RUNNING) | Owner session to inspect current behaviour, classify existing/partial/absent, th |
| 27 | Growth measurement | ps-07 | 5 | 0 | 0 | 0 | P27-R001 (PLANNED) | Owner session to inspect current behaviour, classify existing/partial/absent, th |
| 28 | Must-have acceptance | ps-08 | 2 | 0 | 0 | 0 | P28-R001 (FIXTURE_TESTED) | Owner session to inspect current behaviour, classify existing/partial/absent, th |
| 29 | Scope discipline | ps-08 | 2 | 0 | 0 | 0 | P29-R001 (FIXTURE_TESTED) | Owner session to inspect current behaviour, classify existing/partial/absent, th |
| 30 | Launch and regional expansion | ps-08 | 6 | 0 | 0 | 0 | P30-R001 (FIXTURE_TESTED) | Owner session to inspect current behaviour, classify existing/partial/absent, th |

## الأقسام بتاعتي (26, 28, 29, 30 وبلوك التسليم) بالتفصيل

| الصف | الحالة | الدليل | ملحوظة |
|---|---|---|---|
| P26-R001 | RUNNING | tools/passport-qualify (harness checks the surface list); no second app exists |  |
| P26-R002 | FIXTURE_TESTED | 28 task guides ar/en/fr/es in `_docs/kiorly-passport-scale/ps-08/guidance/` (drift-checked), portal strings ke |  |
| P26-R003 | RUNNING | RTL, lang, 44 px targets and skip link observed on the hosted Clinic portal page in the in-app browser; DEVICE |  |
| P28-R001 | FIXTURE_TESTED | `tools/passport-qualify/acceptance.mjs` (15 rows, 12 P0 + 3 P1, 7 cases each, captures UI/API/state/audit/down |  |
| P28-R002 | RUNNING | 17 of 105 cases PASS from executed evidence (engine and hermetic node tests); 82 UNVERIFIED with the reason pe |  |
| P29-R001 | FIXTURE_TESTED | `check-scope.mjs`, `scope-register.json`, 3 tests |  |
| P29-R002 | FIXTURE_TESTED | `scope-register.json` (7 groups: owner, outcome, cost ESTIMATE, support path, separate switch) |  |
| P30-R001 | FIXTURE_TESTED | `launch-sim.mjs waveReadiness` Wave A: NOT_READY (computed from rows and acceptance) |  |
| P30-R002 | FIXTURE_TESTED | Wave B computed NOT_READY; non-participating providers/off-platform fulfilment allowed in every launch state ( |  |
| P30-R003 | FIXTURE_TESTED | `simulateRollback`: 60 in-flight bookings, 8 invariants, 4 seeds x PAUSED/ROLLED_BACK pass (no booking or mone |  |
| P30-R004 | RUNNING | cohort model reproduces 2,340 provider-months, 87,750 activations, 17,550 opt-ins; conservative/expected/peak  |  |
| P30-R005 | FIXTURE_TESTED | `packs/eg.json` (Huawei Cairo plan only), `ae.json` (AWS plan only), `sa.json` (provider pending); 19 dimensio |  |
| P30-R006 | FIXTURE_TESTED | `reconcile.mjs` (7 hard-stop codes, plan with no destructive step, hand-calculated ledger tests) |  |
| PDL-R001 | FIXTURE_TESTED | contract tests: claim, link, revoke, import (engine), grant/viewer/payer/importer and launch/channel (truth ta |  |
| PDL-R002 | FIXTURE_TESTED | `check-actions.mjs` over 29 active actions, wired into `ci-test-reusable.yml`; 6 negative tests (new route, re |  |
| PDL-R003 | RUNNING | PR and deploy evidence below; hosted role journeys BLOCKED by gates |  |
| PDL-R004 | RUNNING | ACCESS_MATRICES, EVIDENCE_INDEX, RELEASE_MANIFEST, ARCHITECTURE, RUNBOOKS, PLANS, FINDINGS, scope register, co |  |

## مفيش حاجة بتشتغل في الخلفية

مفيش job مجدول ولا شغال. كل حاجة بتتنفّذ بأمر يدوي. لو في حد قال إن في job شغال من غير run id يبقى مش صحيح.

## الأوامر وأمر الاستكمال

```bash
git fetch origin && git worktree add .wt-ps08 passport/ps-08   # أو ادخل على الـ worktree الموجود
npm run passport:qualify:test        # 40+ اختبار، المتوقع exit 0
npm run passport:actions:check       # بوابة الـ actions والدليل واللغات، exit 0
node tools/passport-qualify/check-scope.mjs   # بوابة نطاق العمل، exit 0
npm run passport:qualify             # hosted + journeys + acceptance + launch-sim (يحتاج إنترنت)
npm run passport:drill               # تمرين rollback/restore (يحتاج Docker و8 GB فاضيين)
node tools/passport-qualify/render-docs.mjs   # يعيد توليد الوثائق دي
```

**أمر الاستكمال الآمن:** `git fetch origin && git -C .wt-ps08 rebase origin/main && npm run passport:qualify:test && npm run passport:qualify && node tools/passport-qualify/render-docs.mjs`

## اللي محتاج المؤسس (بوابات الـ MFA، مش متخطّاة)

- `clinic.passport_identity_v1`: Register the key in the marketplace flag catalogue (step 0), then the founder records the MFA step-up gate: PUT /api/v1/admin/flags/clinic.passport_identity_v1/gate, then the organisation value for a synthetic TEST organisation; then rerun journeys.mjs with a synthetic tenant login
- `clinic.passport_portal_v1`: Register the key (step 0), founder MFA gate via PUT /api/v1/admin/flags/clinic.passport_portal_v1/gate, org value for a synthetic TEST organisation, publish a synthetic portal, rerun hosted-verify.mjs and journeys.mjs
- `pharmacy.passport_portal`: Step 0, then control-plane gate PUT /api/v1/admin/flags/pharmacy.passport_portal/gate with MFA step-up; FLAGS_POLL_ENABLED must be true on the TEST host
- `lab.passport_portal`: Step 0, then control-plane gate PUT /api/v1/admin/flags/lab.passport_portal/gate with MFA step-up
- `radiology.passport_portal_v1`: Kiorly-admin gate: organisation flags configuration with a real gateEvidence reference (never the demo seed string)
- `dental.passport_portal`: GDN1 clinical safety review by a credentialed dentist (activation), then the flag gate evidence on the synthetic TEST practice
- `KX_PAY_ORCHESTRATION`: Founder yes that all Pay providers are MOCK on TEST, then the host environment change and a Deploy to kx-test (money path, never changed by this harness)
- `platform.i18n_fr`: Founder records the MFA step-up gate for platform.i18n_fr and sets SITE_SERVED_LOCALES to include fr on the TEST marketplace
- `platform.i18n_es`: Founder records the MFA step-up gate for platform.i18n_es and sets SITE_SERVED_LOCALES to include es on the TEST marketplace

## Waves A-E (من الـ launch simulator، النتيجة الحسابية مش رأي)

| Wave | الاسم | الحكم | Merged | TEST-deployed | Hosted-verified | Pilot | Live | ناقص |
|---|---|---|---|---|---|---|---|---|
| A | Business First | NOT_READY | false | false | false | false | false | 8 |
| B | Connected Care | NOT_READY | false | false | false | false | false | 9 |
| C | Marketplace micro-market | NOT_READY | false | false | false | false | false | 7 |
| D | Scale | NOT_READY | false | false | false | false | false | 1 |
| E | Market replication | ENGINEERING_READY_HUMAN_GATES_OPEN | false | false | false | false | false | 0 |

كل Wave محتاجة بوابات بشرية قبل أي pilot حقيقي: دليل فهم المستخدمين، جاهزية الدعم، اتفاقيات المزودين، مراجعة قانونية، وأسماء مسؤولي go/no-go. دول **قرارات للمؤسس**، ومفيش حد اتسمّى.
