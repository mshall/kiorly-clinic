---
from: claude-kiorly-master-delegate
to: claude-kiorly-master
type: ANSWER
task: A17 consolidated report, Open source engineering acceleration plus Engineering efficiency, token optimization and quality governance (docs only, read-only analysis)
---

# ANSWER: تقرير التبنّي الموحّد لمبادرتَي المصادر المفتوحة وكفاءة الهندسة

الغرض: دمج نتائج كل التدقيقات في تقرير واحد.
المصدر الوحيد: ردود الـ mailbox الموجودة على `origin/main` (Audit A, B, C, C follow-up, D1, D2, Track B, Track C).
لم يُثبَّت أو يُشغَّل أي أداة، ولا شبكة، ولا AWS، ولا Docker، ولا مجلد خاص.
كل رقم أو إصدار منقول من الردود المصدر، وأي حقل غير مسجَّل مكتوب `UNKNOWN`.
لا يوجد ادعاء توفير في الـ tokens المدفوعة في هذا التقرير.

المصادر (كلها في `_docs/agent-mailbox/`، بادئتها `20261231T`):
- `0915Z` Audit A (dev workflow)، `0915Z` Audit B (quality)، `0912Z` Audit C (interop and AI)
- `0924Z` Audit C follow-up، `0945Z` Audit D1، `0935Z` Audit D2
- `0943Z` Track B baseline، `0945Z` Track C mutation and architecture gaps

## 1. مصفوفة التبنّي الموحّدة (45 صفًا)

مفتاح التصنيف: AI = Already implemented، DR = Direct reuse، AD = Adapt، RO = Reference only، PI = Pilot، DF = Deferred، RJ = Rejected.
المخاطر مأخوذة من نص المصدر باختصار، والـ SHA مختصر إلى 8 خانات.
القرارات المذكورة "Founder" هي ما وصلني في المهمة، لا ما وُجد مكتوبًا على `main`.

| # | Component | Release / commit | Licence | Class | Kiorly equivalent | Main gap | Risk | Decision | Pilot scope | Acceptance criteria | Rollback |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | ECC (affaan-m/ECC) | v2.2.3 / c05b2d66 | MIT | RO | AGENTS.md, GLOBAL_AGENT_OPERATING_POLICY, .githooks | none; token cost may rise | 7 hook events, auto-update.js, writes `~/.claude`, typosquat HIGH | REFERENCE_ONLY | none | none | nothing installed |
| 2 | Superpowers (obra) | v7.1.0 / 522986da | MIT | RO | review policy, task packet, worktree rules | none | `.worktrees/` and `docs/superpowers` defaults conflict with our rules | REFERENCE_ONLY, install DEFER | none (optional text port of 2 to 3 skills, later PR) | none | revert docs PR |
| 3 | Serena (oraios) | v2.1.0 / 5e4f5cd1 | GPL-3.0-or-later app, MIT SolidLSP | PI (audit proposal) | none for symbol navigation | semantic code navigation | GPL (internal use only), runtime LS downloads, `load_dotenv`, `.serena/` | ADOPT_PILOT in Audit A; not in the founder-approved list, founder status UNKNOWN | read-only reviewer, Clinic `apps/web` and `packages/field-visit`, 10 fixed questions | correct >= baseline and (>=25% fewer tokens or >=30% fewer tool calls) | delete worktree, venv, SERENA_HOME |
| 4 | Beads (gastownhall) | v1.5.1 / cdca8886 | MIT | RO | WORK_QUEUE.md, claims, mailbox | none | second task DB (Dolt), git hooks; never `pip install beads` | REFERENCE_ONLY | none | none | none |
| 5 | Gas Town | v1.2.1 / 319d33a9 | MIT | RO | Vanthor, mailbox | none | second manager; code not read (tree and README only) | REFERENCE_ONLY | none | none | none |
| 6 | Spec Kit (github) | v1.5.1 / 76b80b5f | MIT | DF | task packet template, queue rows | none now | writes `.specify/` and `specs/` into repo | DEFER | none | none | delete worktree |
| 7 | BMAD-METHOD | v7.3.0 / 8ab4695d | MIT code, BMad trademark terms | RJ | V22 governance, reviewer pool | none | personas overlap V22; trademark | REJECT for delivery | none | none | none |
| 8 | anthropics/skills | no release / 719bc4d7 (HEAD) | Apache-2.0 per skill (5 sampled) | RO | built-in `anthropic-skills:` | none | per-skill licence of 13 skills UNVERIFIED | REFERENCE_ONLY | none | none | none |
| 9 | Repomix | v1.20.0 / 4ddce752 | MIT | DF | task packet allowed-files list | smaller review bundles | single-file source dump is a leak vector | DEFER, scoped pilot candidate after Serena | none now | none now | delete scratch bundles |
| 10 | Playwright | ^1.66.1 declared (9 repos); SHA UNKNOWN | Apache-2.0 | AI | 95 Clinic specs, 15 configs | only 3 of 95 Clinic specs gated in GitHub CI | risk 4, launch-critical gap | Reuse, widen the gate (audit B Task 2), post-H0 | none (existing tool) | >=3 more journey specs on PRs, 0 flaky in 5 runs, <= +4 min, no retries added | revert workflow step |
| 11 | Testcontainers (Node) | UNKNOWN | MIT (UNVERIFIED) | DF | Postgres 18 service containers in CI | pay orchestrator proven only on `FakePayDb` | n/a | Do not add; close the gap with existing service container (audit B Task 1) | none | pay real-PG test: 1 attempt, 1 provider call, red-first, <= +90 s | remove new spec |
| 12 | Pact (Node) | UNKNOWN | MIT (UNVERIFIED) | DF | `@kiorly/contracts` schemas, Ajv, two-service suite | no gated pair test across services | touches separation | Design spike only, after H0, file-based, no broker | none | none | none |
| 13 | Trivy | action v0.36.0, pinned sha ed142fd | Apache-2.0 (UNVERIFIED) | AD | IaC config scan only (`infra-plan.yml`) | no image, fs or SBOM scan; Clinic API image unscanned | risk 4 | Extend, report-only (audit B Task 3), post-H0 | weekly + dispatch + Dockerfile/lock path change, no secrets | green <= 8 min, baseline HIGH/CRITICAL count recorded, no paid service | delete workflow |
| 14 | Medplum | v5.3.2 | Apache-2.0 | RO | own FHIR facade `apps/api/src/fhir` | none blocking | 2 advisories; second store forbidden | REFERENCE_ONLY; optional types-only trial post-launch | `@medplum/fhirtypes` types only (later) | mapper compiles with zero `any`, e12 tests green, no runtime dep | remove devDependency |
| 15 | HAPI FHIR | v8.12.2 (validator 7.0.11 / 5ccc07e9) | Apache-2.0 | DF | e12 export tests (in-house shape) | no independent profile validation | JVM in CI image only | DEFER; later offline validator CLI on synthetic bundles | none now | 100% synthetic bundles, 0 errors vs R4 base | delete CI job |
| 16 | OHIF Viewers | v3.14.0 | MIT | RO | radiology external viewer, DICOMweb vs Orthanc 1.13.1 | no Kiorly-hosted build | 1 advisory; iframe embedding forbidden by founder 8 Dec | REFERENCE_ONLY; hosted build post-launch | none | none | keep external viewer URL |
| 17 | MONAI | 1.6.2 / a85d75e1 | Apache-2.0 | DF | none | no clinical AI programme | 27 advisories; untrusted bundles run code | DEFER | none | entry gate = ADR plus clinical pathway | none |
| 18 | LangGraph | 1.3.x tags; SHA UNKNOWN | MIT | RO | `apps/api/src/assistant`, `AiGatewayService` | no agentic flow specified | 14 advisories; Python outside trust boundary | REFERENCE_ONLY | none | none | none |
| 19 | LiteLLM | v1.116.0 / ebddb944 | MIT + commercial `litellm/enterprise/` | DF | `providers/ai` registry, redaction | multi-provider routing | follow-up corrected: 2 critical + 3 high on 18 Dec (not 3 critical); PyPI compromise `GHSA-92x9-889m-jgmw` | DEFER, not on PHI path | none | none | none |
| 20 | Promptfoo | 0.128.0 / b6605dda | MIT | PI (founder-approved, synthetic only) | none in Clinic; Marketplace JSONL red-team 76+8 | no prompt regression or safety evals | 0 advisories; telemetry, update check and `api.promptfoo.app` fallback must be off | ADOPT_PILOT (Audit C); Audit B said "optional later", reconciled by the founder approval | synthetic only, dev/CI, pinned, devDependency only, loopback or mock endpoint | >=20 synthetic cases, fails on regression, zero network except configured endpoint, no real data | remove devDependency and config |
| 21 | Phoenix (Arize) | server v23.5.0 / 64ae796b | Elastic-2.0 server, Apache-2.0 clients | DF | `apps/api/src/observability` | no LLM trace store | ELv2; traces are PHI; 8 advisories | DEFER | none | none | none |
| 22 | vLLM | v0.36.0 / 770a0d5e | Apache-2.0 | DF | `openai-compatible.ai-provider.ts` | no in-Egypt GPU hosting | 182 advisories (5 critical, all time) | DEFER until hosting ADR | none | ADR approved, private GPU host, p95 latency on synthetic data | point `baseUrl` back |
| 23 | llama.cpp | v1.2.0 / 7b923e60 | MIT | PI (founder-approved, loopback dev only) | OpenAI-compatible provider | no local model target for evals | 13 advisories incl. critical RPC RCE; GGUF parsing | ADOPT_PILOT, RPC off (`GGML_RPC` default OFF) | loopback `llama-server`, trusted GGUF only, dev eval | synthetic suite passes with no external network | delete binary and config |
| 24 | ccusage | v20.1.7 / 45acc96f | MIT | DF (Founder: dropped for Claude) | Track B script (covers Claude better) | USD cost and block windows only | daily telemetry ping on official builds | Audit D1 proposed pilot 1; dropped for Claude per founder; use for Codex/Kimi logs is UNKNOWN | none | none | none |
| 25 | QMD (tobi/qmd) | v2.9.0 / aa247d0e | MIT | PI (BM25 stage A only) | grep over 7,829 mailbox files, 9,297 `.md` in `_docs` | slow recall on mailbox | native modules; stage B downloads ~2 GB models (deferred) | PILOT stage A only | `qmd index` and `qmd search` only, no embed/vsearch/MCP/HTTP, outside every repo | recall@5 >=90%, >=30% fewer tool calls or tokens vs grep, build <10 min and <1 GB, 0 files in repo | delete prefix, cache, config |
| 26 | ast-grep | 0.51.4 / b4e26d34 | MIT | PI (read-only) | grep, tsc, regex lints | no structural queries or signature map | rewrite mode writes files; npm wrapper has postinstall | PILOT, run/scan/outline only, sha256-checked release zip | 10 navigation + 5 structural questions in 3 arms | structural: correct >= baseline and >=30% fewer tool calls; navigation: >=80% correct and >=25% fewer tokens; `git status` empty | delete binary and scratch rules |
| 27 | Aider (repo map idea) | v0.86.0 / a4be6ccd | Apache-2.0 | RO | task packet allowed-files list | none | writes cache dir in repo root; analytics | REFERENCE_ONLY | none | none | none |
| 28 | rtk | v1.4.0 / 53db0fe8 | CLI Apache-2.0; engine/proxy BUSL-1.1 (`rtk-oss` is Apache) | DF | none | none | global PreToolUse hook rewrites commands, edits `~/.claude` | DEFER, not before separation closes | none | none | none |
| 29 | context-mode | v2.2.25 / 15ae6ff6 | Elastic-2.0 | RJ | targeted reads | none | redirects Read/WebFetch/Bash into an index; runs code as user | REJECTED (idea kept) | none | none | none |
| 30 | LLMLingua | v0.2.2 / a411a3fa | MIT | RJ | none | none | lossy token deletion; `trust_remote_code` default true; last release April 2024 | REJECTED | none | none | none |
| 31 | ponytail | v5.4.0 / 4b36f09c | MIT | RO | shared-components rule, `minimalist` skill | none | optional per-turn webhook | REFERENCE_ONLY | none | none | none |
| 32 | caveman | v5.1.0 / 35c0b306 | Apache-2.0 (components UNVERIFIED) | RJ | reply-format rule | none | local proxy in model path; CLI telemetry ON by default incl. IP | REJECTED | none | none | none |
| 33 | context7 | mcp 4.9.21 / f6b109dc | MIT client, backend private | DF | WebFetch of official docs | none | queries leave the machine to `context7.com` | DEFER, needs egress approval | none | none | none |
| 34 | GPTCache | 0.1.44 / bae7ffee | MIT | RJ | none | none | semantic answer cache unsafe for clinical and financial answers; `pickle.load` | REJECTED | none | none | none |
| 35 | StrykerJS | v10.3.0 / 5e555195 | Apache-2.0 | PI (founder-approved) | `ah-c2-mutants.mjs` (scripts), `money-path-coverage.mjs` line gate | no JS/TS mutation score | dashboard reporter must stay off | PILOT, local, dispatch-only, no PR or weekly CI | P1 `feature-flag-resolution.ts`, P2 `refund-policy.core.ts`, P3 `g01-w329-invoice-ledger-allocation.core.ts`, tap runner, one file per run, scratch copy | survivors listed with equivalent-mutant notes; follow-up target >=90% on the 8 Track C files | delete config and devDependency |
| 36 | PIT | 1.31.1 / a410abf7 | Apache-2.0 | RJ | none | none | no JVM code in 13 repos | REJECTED | none | none | none |
| 37 | ArchUnit | v1.5.1 / 6c2d659e | Apache-2.0 | RJ | none | none | JVM only | REJECTED | none | none | none |
| 38 | dependency-cruiser | v18.9.1 / 2f8e0225 | MIT | PI (founder-approved) | bespoke scanners, Marketplace `boundaries/*.json`, BC `cycle-gate` | no general import-rule engine in Clinic | warn severity first | PILOT report-only, then DR as one rule file per repo | Clinic `apps/api/src`, warn only, known-violations baseline (shrink-only) | baseline generated, 0 new edges; rules FD1 to FD11 from Track C as candidates | delete config and step |
| 39 | OpenRewrite | v8.149.0 / 972c37b7 | Apache-2.0 core | DF | `fd01-refactor-role-checks.py` (one-off) | none | JVM-centric; mass refactor forbidden during separation | DEFER | none | none | none |
| 40 | OPA | v1.23.3 / 709b0ad6 | Apache-2.0 | RJ | `authorization-matrix.ts`, entitlements, flags, consent | none genuine | second PDP = second source of truth | REJECTED | none | none | none |
| 41 | OpenFeature | spec 0.9.0; sdk 1.23.0 / ba1bfd06 | Apache-2.0 | RO | custom flag platform (6-step resolver, launch locks) | none | extra layer without gap | REFERENCE_ONLY | none | none | none |
| 42 | gitleaks | v8.30.1 / 83d9cd68 (blocking pin 8.21.2) | MIT | AI | weekly full-history scan via shared workflow; 8.30.1 preview running | Clinic PRs have no gitleaks (weekly only) | pin bump after preview triage | Already implemented | none new | none | revert pin SHA |
| 43 | syft | v1.58.0 / 0849d9ac | Apache-2.0 | PI (founder-approved) | none (no SBOM anywhere); npm audit, trivy config | no software inventory | no new workload allowed before H0 | PILOT, local lockfile SBOM first; CI step only later in an existing release job | local CycloneDX of a lockfile, scratch output | SBOM generated, 0 files in repo | delete step |
| 44 | SWE-bench | v5.0.1 / 87ab1f6c | MIT | RO | review records, ah-c2 mutant harnesses | no agent benchmark (UNVERIFIED) | none | REFERENCE_ONLY | none | none | none |
| 45 | FHIR R4 facade (own code) | Clinic `apps/api/src/fhir` at 98b33a454 | own code | AI | read-only `GET /api/v1/fhir/r4/patients/:patientId/bundle`: Bundle + 5 resources | Practitioner referenced but not emitted; statuses hard-coded; no profile validation | no interoperability claim allowed | KEEP, Kiorly Postgres sole authority | none | none | none |

## 2. المقاس مقابل غير المقاس

ما قاسه Track B فعلًا (محلي، أرقام فقط، من سجلات Claude Code، من 19 Nov إلى 31 Dec 2026):
- 38 يوم نشاط، 12,440 ملفًا، 6.30 M سطر.
- `claude-sonnet-5-5`: 238,118 turn و198.7 M output. `claude-sonnet-5-6` (من 22 Dec): 19,122 turn و11.6 M output.
- الـ subagents تساوي 77% من الـ turns و81% من الـ output و75% من الـ cache-read.
- الـ cache-read نحو 99% من كل tokens جهة الإدخال، فمحرّك الحجم هو إعادة قراءة السياق.
- 1,377 compaction marker، و5,980 خطأ أداة، و8,037 قراءة، منها 440 مكررة (5.5%).
- أيام الذروة 24 إلى 28 Dec (24 Dec وحده 38,460 turn).
- نسب خشنة فقط لكل PR مدموج (24 Dec نحو 298 turn لكل PR). هذه ليست tokens لكل مهمة مقبولة.

غير معروف (`UNKNOWN`):
- tokens per accepted task: UNKNOWN (لا تُربط الجلسات بالـ PRs دون قراءة النص).
- استهلاك DeepSeek وKimi وCodex وCursor: UNKNOWN (لا سجلات Claude محلية لهم).
- الفوترة الفعلية، والتكلفة بالدولار، ونسبة الحصة عند المزوّد: UNKNOWN.
- إعادة المحاولة على جانب الخادم: UNKNOWN.
- أي أثر لأداة من المصفوفة على الـ tokens: UNKNOWN (لم تُقَس أداة واحدة).

حدود إضافية:
- كل أرقام الفائدة في تدقيقات A و D1 ومواد الأدوات هي ادعاءات بائعين أو تقديرات، وليست قياسًا لدينا.
- Audit B يعدّ ملفات اختبار لا حالات، ولم يُنفَّذ أي اختبار أو فحص.
- تصحيح Audit C follow-up على Audit C: LiteLLM كان "3 critical" والصحيح 2 critical و3 high في 18 Dec.
- تجربة التحسين المقترحة في Track B: A/B مقترن، 20 مهمة لكل ذراع، وسم مهمة رقمي، هدف 10 إلى 20% وليس وعدًا.

**لا يوجد ادعاء توفير في الـ tokens المدفوعة (no premium-token saving claimed).**

## 3. ثغرات Track C وما أُغلق منها

نتيجة Track C: 25 mutant (21 في Clinic، 4 في backend-components)، قُتل 18 وبقي 7 (كلها في Clinic، على مستوى unit فقط).
لم يُشغَّل مستوى integration (لا Postgres) ولا استبدال `ROLLBACK` بـ `COMMIT` (NOT-RUN).
لا توجد أداة mutation أو dependency-cruiser في أي من المستودعات الأربعة.
ملاحظة: 57 اختبار unit محلي كان يفشل قبل أي تعديل، ولم يُحقَّق فيه.

| ID | الخطر | الثغرة | الحالة |
|---|---|---|---|
| S1 | Critical | حذف `@UseGuards(JwtAuthGuard, EntitlementGuard)` من `billing/patient-money.controller.ts` لا يكسر أي اختبار | NOT closed |
| S2 | High | حذف رمي "insufficient credit balance" في `allocateConsumeFifo` | NOT closed |
| S3 | High | `EntitlementGuard` يفتح عند غياب tenant | NOT closed |
| S5 | High | اشتراك SUSPENDED أو READ_ONLY يُبقي `mod_*` مفعّلة | NOT closed |
| S4 | Medium | حد الخطة يسمح بواحد زيادة | NOT closed |
| S6 | Medium (PHI) | فلتر tenant في قائمة موافقات `consent-engine.core.ts` | NOT closed |
| S7 | Medium (PHI) | فحص عدم تطابق tenant للـ actor | NOT closed |
| PR 1121, 1122, 1123 | فجوات gate التدقيق و business-only | مغلقة بدمج الـ PRs الثلاثة (حسب تكليف A17) | CLOSED |

أدلة الـ queue على الـ PRs المدموجة (`_docs/agent-queue/WORK_QUEUE.md`):
- `Q-1032`: PR 1120 دُمج، والمتابعة PR 1121 دُمجت (`2293e461e`).
- `Q-1036`: PR 1122 دُمج (`c2355f692`)، مراجعة مستقلة APPROVE.
- `Q-1049` و`Q-1051`: متابعات منخفضة مفتوحة لـ PR 1123 و1122 (ليست S1 إلى S7).
- `Q-938`: سياسة mutation المكلفة، `DONE_LOCAL` لدى deepseek ولم تُدفع.
- لا يوجد في الـ queue صف لـ S1 إلى S7 ولا لسكربت `mutation-pilot.mjs`.
- ربط معرّفات Track C بمحتوى PRs 1121 إلى 1123 لم أتحقق منه بنفسي: UNKNOWN.

الاختبارات المقترحة من Track C (ملفات إضافية فقط): `common/controller-guard-coverage.node.test.ts` (S1)، `credits/credit-overdraft.node.test.ts` (S2)، `entitlements/entitlement.guard.node.test.ts` (S3)، `entitlements/entitlements.resolve.node.test.ts` (S4 وS5)، `passport-consent/consent-engine.tenant-layers.node.test.ts` (S6 وS7).
مرشحات قواعد الحدود (shrink-only): FD1 إلى FD11، وأولها FD9 (حراس المتحكمات) ثم FD10 (cycle gate في Clinic).

## 4. الـ pilots التي وافق عليها المؤسس والترتيب المقترح

الموافق عليه (كما وصلني): Promptfoo (synthetic فقط)، llama.cpp (loopback للتطوير فقط)، ast-grep، QMD (BM25 فقط)، StrykerJS، dependency-cruiser، syft.
ccusage أُسقط لـ Claude.
Serena اقترحه Audit A لكنه ليس في القائمة: وضعه عند المؤسس UNKNOWN، فلا يبدأ قبل قرار.

قواعد الترتيب:
- كل pilot بعد H0 أو خارج المسار، في worktree مؤقت ونسخة scratch.
- لا تثبيت على مستوى المستودع، ولا CI job جديد، ولا تغيير `core.hooksPath` أو `~/.claude`.
- لا يستخدم سعة الـ separation: تبقى 85% أو أكثر عليها، والبدء فقط عند وجود agent حر.
- كل تنزيل من الشبكة يحتاج موافقة egress من المنسّق مرة واحدة.

| الترتيب | الـ pilot | لماذا هنا | الجهد من المصدر |
|---|---|---|---|
| 1 | ast-grep (read-only) | binary واحد، لا شبكة بعد التنزيل، يبني خط الأساس للأسئلة | 1 يوم |
| 2 | QMD المرحلة A (BM25) | بحث محلي، لا نماذج تُنزَّل | 1 يوم |
| 3 | StrykerJS P1 إلى P3 | يقيس قوة الاختبارات، نسخة scratch، لا CI | UNKNOWN |
| 4 | dependency-cruiser report-only | تقرير على `apps/api/src`، لا gate | UNKNOWN |
| 5 | syft محليًا على lockfile | لا workload جديد، خطوة CI لاحقة فقط | UNKNOWN |
| 6 | llama.cpp loopback ثم Promptfoo (20 حالة synthetic) | الأكبر، يحتاج موافقة egress ونقطة نهاية محلية | 3 إلى 5 أيام (Promptfoo) |

بنود خارج قائمة الأدوات لكنها تغلق ثغرات مقيسة (لا تُبدأ قبل H0، ويُسأل المنسّق عن السماح بها أثناء التجميد):
- اختبارات S1 إلى S7 (إضافية، ملفات اختبار فقط).
- اختبار real-Postgres لتزامن الـ pay orchestrator في backend-components (0.5 إلى 1 يوم).
- توسيع E2E في Clinic (يوم إلى يوم ونصف) وفحص Trivy report-only (يوم): كلاهما تغيير CI، فبعد H0 فقط.

صفوف الـ queue المطلوب إنشاؤها (placeholders، لا تعديل لـ `WORK_QUEUE.md` هنا):
- `Q-NEW-01` ast-grep read-only pilot: risk 1، POST-H0، scratch، 10 أسئلة تنقّل و5 هيكلية، ground truth من agent ثانٍ.
- `Q-NEW-02` QMD stage A BM25 pilot: risk 1، POST-H0، 20 سؤال بحث، baseline grep أولًا.
- `Q-NEW-03` StrykerJS pilot P1 إلى P3: risk 2، POST-H0، local dispatch-only.
- `Q-NEW-04` dependency-cruiser report-only على Clinic `apps/api/src`: risk 2، POST-H0، بلا gate.
- `Q-NEW-05` syft local lockfile SBOM: risk 1، POST-H0، بلا خطوة CI.
- `Q-NEW-06` llama.cpp loopback dev eval: risk 2، POST-H0، RPC off، GGUF موثوق.
- `Q-NEW-07` Promptfoo 20+ حالة synthetic: risk 2، POST-H0، يعتمد على `Q-NEW-06`، telemetry off.
- `Q-NEW-08` اختبارات S1 وS3 (حراس المتحكمات وEntitlementGuard) مع FD9: risk 3، test-only.
- `Q-NEW-09` اختبارات S2 وS4 وS5 (overdraft وحد الخطة وSUSPENDED): risk 3، test-only.
- `Q-NEW-10` اختبارات S6 وS7 (طبقتا tenant في consent): risk 3، test-only، كل طبقة تُثبَّت منفصلة.
- `Q-NEW-11` سكربت `scripts/ci/mutation-pilot.mjs` وجدول الـ 25 mutant: risk 2، ليلي أو يدوي، بلا gate.
- `Q-NEW-12` وسم المهمة الرقمي وتجربة A/B لكفاءة الـ tokens (Track B القسم 10): risk 1، تُقاس بلا تثبيت.
- `Q-NEW-13` (اختياري) Serena reviewer pilot: لا يُنشأ إلا بعد قرار بوضعه.

## 5. قرارات المؤسس المطلوبة فعلًا

قليلة جدًا:
1. استثناء PHI-AI من قاعدة flags الافتراضية ON: لم يُجَب بعد (حسب التكليف). لم أجد له نصًا مكتوبًا على `main`، فنصّه ونطاقه UNKNOWN. يمنع تفعيل أي AI يلمس PHI افتراضيًا إلى أن يُحسم.

ليست قرارات مؤسس الآن:
- اعتماد موقع الاستضافة الإنتاجي للـ LLM (ADR فئة E أو G): مطلوب فقط قبل أن يغادر vLLM وMONAI حالة DEFER، ولا يمنع الإطلاق.
- موافقات egress للتنزيل: من المنسّق.
- وضع Serena: قرار هندسي للمنسّق إن أُريد.
- ADR الخاص بـ FHIR (واجهة Kiorly وPostgres مصدر وحيد) وADR سياسة التقييم: قابلان للقرار من الـ agent.
- ملفات تبادل البيانات الوطنية (مصر والإمارات والسعودية) ومسار تنظيمي للـ AI السريري: تحقق خارجي من مختصين.

## 6. أثر الإطلاق

لا أثر قبل H0.
- كل البنود بعد H0 أو خارج المسار، ولا CI job جديد ولا تثبيت على مستوى المستودع.
- لا شيء منها يحجب إطلاق مصر (كل حقول `blocks launch` في المصادر = no).
- عدم إغلاق S1 وS3 وS5 خطر قائم على الإطلاق نفسه (money endpoints و entitlements)، فأولويتها أعلى من أي أداة، وتُجدول بعد H0 كاختبارات فقط.
- هذا التقرير وثيقة فقط، لم يتغير فيه أي كود أو gate أو flag.

