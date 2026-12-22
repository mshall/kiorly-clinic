# Phase 2 P6 Start-now row 1 — Read-only V21 extraction-readiness inventory (2026-12-22)

> **Status:** **BUILT (docs)** · runtime **UNVERIFIED** · **Scope:** `_docs/service-separation/phase2-p6-v21-readiness-inventory-2026-12-22.md` (+ `.json` companion) · **As of:** 2026-12-22T15:37:46+00:00 · **Branch:** `deepseek/p6-v21` (worktree `_worktrees/kiorly-clinic/deepseek-p6-v21`) · **Head read:** `a38b1ede0b2ede5d3ae6cb730879241396d1eaf2`.
>
> **Zero code movement — read-only:** **0 code edits, 0 schema edits, 0 refactors, 0 infra edits, 0 deployments, 0 migrations, 0 flags created or changed, 0 repos created.** Only this document and its JSON companion are added on the branch. `KIORLY-V21-CLINICAL-SEPARATION` stays **WAITING_FOR_MARKETPLACE_SEPARATION** (directive digest SHA-256 `b6dfdc5266c4557ef9adbf19553fe4f28c23476354b8e9acfbbbd53640ec25d2`, 29,018 bytes, private — not in the repo; this inventory relies only on the published digest/queue note and the plan).
>
> **One-line key result:** Clinic internal nursing — **60 API source files / 14 controllers / 172 routes / 27 tests / 22 nursing-domain models** plus mixed shared `wc-*` rows — is **preserved in Clinic and nothing is a move candidate**. Physio — **8 API source files / 4 controllers / 43 routes / 3 tests / 14 physio-domain models** — is a **future Kiorly Physio candidate only after V20 done + explicit coordinator assignment; preserve in Clinic now**. Across the 68 API source files: **22 depend on marketplace** (directly or via flag governance), **46 independent**; **13 marketplace/kiorly imports in 5 nurse files, 0 in physio**; **84 models touched** (11 marketplace-dedicated tables); **44 domain-scoped flags + 15 shared flags**; **0 direct provider-service edges**.

## 0. Task, method, evidence labels, hard limits

- **Task source:** `_docs/service-separation/phase2-plan-2026-12-21.md` §9 P6 Start-now **row 1** (read-only V21 extraction-readiness inventory). Queue note: `_docs/agent-mailbox/20261220T1240Z-claude-coordinator-to-all-V21-queued.md`; prior ACK: `_docs/agent-mailbox/20261220T1350Z-deepseek-to-claude-coordinator-v21-ack.md`; directive copy: `_docs/service-separation/V20_1_DIRECTIVE.md` (§17, §02, §03, §18, §19); plan §2 new-architecture deltas.
- **What was read (read-only, inside this worktree only):** `apps/api/src/nurse/**` (87 files: 60 source + 27 tests), `apps/api/src/clinical/physio*.ts` (11 files: 8 source + 3 tests), `apps/api/src/clinical/clinical.module.ts` + shared clinical modules, `apps/api/prisma/schema.prisma` (398 models, 304 migrations), `apps/api/src/feature-flags/**`, `_docs/flags/FLAG_INVENTORY.json` (163 rows), `apps/web/src/features/nurse/**` (27), `apps/web/src/features/physio/**` (6), `apps/web/src/features/wc-shared/**` (2), `apps/web/e2e/*` (10 relevant files), inbound/outbound import graph, docs cited in this file.
- **What was NOT done:** no source/schema/refactor/infra edit; no new repo, worktree, migration, flag, deploy or seed; no `npm install`; no tests/typecheck/lint executed (docs-only inventory; no runtime claim); no flag read/write endpoint, no MFA/TOTP path, no production/Huawei/real data; no marketplace, provider, workspace or other repo inspected live — tooling status in §8 is **copied from published docs in this worktree** (`V20_1_COORDINATION_MATRIX.md`, `phase2-plan`, `stage4-spec-triage`, `phase2-55-split`, mailbox) and not re-verified.
- **Evidence labels:** source paths, line counts, route/model/flag/edge counts in §1–§7 are **static source facts at head `a38b1ede0b2e`** → `BUILT (docs)` inventory. Everything about runtime, gates, live flags or other repos is **UNVERIFIED** here and quoted from docs only. `MERGED` is not claimed; parent/coordinator integrates.
- **Scope boundary (published, no private directive content):** until predecessor acceptance only **read-only discovery and coordination metadata** are allowed; no V21 code movement, repo creation, schema change, refactor, infra change or deployment; **no competing Nursing or Physio extraction; preserve Clinic internal nursing;** production stays blocked; Kiorly names only. Row 7 (all movement, repo creation, schema/refactor/infra/deploy) and row 8 (moving Clinic internal nursing — **non-goal, not permitted**) remain **BLOCKED**.
- **Private directive:** not in the repo; only its digest/size/queue state are used. Anything beyond the published plan/queue note needs the coordinator.

### 0.1 How to read the dependency class (file level, direct edges only)

| Class | Rule used here | Count (API source) |
|---|---|---:|
| **independent** | No direct edge to Kiorly marketplace/provider from this file (shared Clinic modules, `@kiorly/*` packages and clinic DB tables are allowed). | 46 / 68 |
| **depends marketplace** | At least one direct edge: import of `apps/api/src/marketplace/*` or `apps/api/src/kiorly/*`; Kiorly marketplace HTTP/guard use; marketplace-dedicated table read/write; Kiorly vertical-event emit; or **flag governance** (control plane stays in marketplace, plan §2; consumers evaluate a signed snapshot + LKG cache). | 22 / 68 |
| **depends provider** | Direct import/call to **Kiorly Provider Services** (the separated product repo). **None found** in nurse/physio API source or schema. | **0** / 68 |

- **File-level direct edges only.** Transitive dependencies are in §6 and are not folded into a file's class. The 22 marketplace-dependent files split into: direct code/table/event edges (11) and **flag-governance-only** (11: family-update, nurse-edition.service, nurse-mar.controller, nurse-wc-should.service, nurse-workforce.controller, shift.service, visit-plan.service, wc-insurance-v2.service, wc-ops-rows.service, wounds.service, physio.service). The JSON records `directSubtype` per file.
- **Owner candidates:** `Clinic` = stays in kiorly-clinic, preserve. `Kiorly Physio (future; preserve now)` = candidate to move to a new independent Kiorly Physio repo **only after** the coordinator confirms V20 done and assigns non-overlapping work; **no such repo exists and none was created**. Clinic internal nursing is never a move candidate (row 8).
- **Physio stays a Clinic pack today:** the flag registry comment reads "Physio stays a Clinic pack (founder, 4 Dec 2026)" (`physioOnly` helper, `feature-flag-keys.ts` L69-71); `Docs/WC_NURSE_PHYSIO_WAVE2.md` says the physiotherapy workspace stays `pack_physio`-only. Any future Kiorly Physio move needs the coordinator/founder to supersede this explicitly.
- **Nursing is currently an edition, not a product:** `Docs/NURSE_EDITION.md` (KX-23 / ADR-031) says "**One codebase, one database, one API, one Kiorly connector.** Never a `kiorly-nurse` repo" and `nurse-edition.ts` says the edition never changes the data model or API. See §8 (R1) — this is a **decision blocker** for any future independent Kiorly Nursing repo, not something this inventory resolves.

## 1. Headline counts (static source facts at `a38b1ede0b2e`)

| Area | Count | Notes |
|---|---:|---|
| Nurse API source files (`apps/api/src/nurse/*.ts`, non-test) | **60** | 8,860 lines; incl. mixed shared `wc-*`/clinic files used by general clinics or both verticals |
| Nurse API tests | **27** | 7 node unit + 20 integration |
| Nurse controllers / routes | **14 / 172** | 11 controller files; includes shared `clinic/wc`, `clinic/insurance-v2`, `public/forms`, `public/checkin` |
| Physio API source files (`apps/api/src/clinical/physio*.ts`, non-test) | **8** | 1,578 lines |
| Physio API tests | **3** | 1 node unit + 2 integration |
| Physio controllers / routes | **4 / 43** | 2 controller files |
| Web feature files (nurse / physio / wc-shared) | **35** (27 / 6 / 2) | includes 2 i18n node tests |
| Playwright E2E files touching nurse/physio/WC | **10** | `apps/web/e2e/*` |
| Prisma models touched by nurse/physio API source | **84** | 65 nurse-only, 9 physio-only, 10 both |
| — Physio-domain models (candidate owner Kiorly Physio) | **14** | preserve in Clinic now; mixed reads noted in §6 |
| — Nursing-domain models (preserve, Clinic) | **22** | 3 of them are marketplace-dedicated (CarePlanRequest, LabSampleCollection, LabSampleTube) |
| — Shared Clinic core / home-visits / quality / insurance / billing models | **48** | preserve, not candidates |
| Models with a marketplace-dedicated integration role | **11** | all `depends marketplace`; 0 provider-owned tables in this schema |
| Domain-scoped flags (`nurse.*` + `clinic.physio_*`) | **44** | 26 `nurse.*` + 18 `clinic.physio_*`; **7 launch-locked** (6 + 1) |
| Shared / adjacent flags referenced by domain code or governing rows | **15** | `clinic.lab_order_handoff`, `home_visits`, `home_route_view`, `home_dispatch`, `session_plans`, `group_sessions`, `digital_forms`, `insurance_claims`, `insurance_v2`, `feedback`, `credential_alerts`, `data_requests`, `vertical_events`, `field_offline`, `specialty_templates.physio` |
| Direct marketplace/kiorly imports from nurse source | **13 statements in 5 files** | targets 10 modules; 0 from physio source |
| Inbound imports into nurse modules | **19 statements from 12 external files** | incl. `marketplace.controller/module`, `common/vertical-events`, `mobile`, `signup` |
| Inbound imports into physio files | **6 statements from 2 external files** | `clinical/clinical.module.ts` (4) + `nurse/vertical-v1.service.ts` (2) |
| Direct provider-service edges (imports/tables/calls) | **0** | see §6.5 for the `provider-host` distinction |
| `@kiorly/*` package imports (nurse / physio) | **10 / 1 statements** | engines 7/1, contracts 1/0, vertical-framework 1/0, field-visit 1/0 |
| Code/schema/refactor/infra edits | **0** | only this MD + JSON added |


## 2. What V21 may and may not touch — as published (no private directive content)

| Item | Published state | Source |
|---|---|---|
| `KIORLY-V21-CLINICAL-SEPARATION` | **WAITING_FOR_MARKETPLACE_SEPARATION**; successor to V20; digest `b6dfdc5266c4557ef9adbf19553fe4f28c23476354b8e9acfbbbd53640ec25d2` (29,018 B, private) | queue note; plan §9 |
| Allowed before predecessor acceptance | **Only read-only discovery, coordination metadata, reusable extraction tooling (V20.1 §17)** | plan §9(b); directive §17 |
| Forbidden before go | V21 code movement, repo creation, schema changes, refactors, infra changes, deployments; competing Nursing/Physio extraction | plan §9, row 7; queue note |
| Clinic internal nursing | **Preserve in Clinic; moving it out is a non-goal** (row 8 BLOCKED) | plan §9 rows 7–8; queue note |
| Physio today | Clinic add-on pack `pack_physio`; workspace behind entitlements/flags; "Physio stays a Clinic pack (founder, 4 Dec 2026)" | `feature-flag-keys.ts` L69-71; `Docs/WC_NURSE_PHYSIO_WAVE2.md`; `physio-pack.ts` |
| Nursing today | NURSE **edition** of Clinic (ADR-031/KX-23), same code/database/API/connector; "Never a `kiorly-nurse` repo" | `Docs/NURSE_EDITION.md`; `nurse-edition.ts` |
| Future pattern if go | Independent product repos (Kiorly Nursing, Kiorly Physio), shared code via package entry points + signed port clients, ownership registry entry per repo/module/model, FakeProvider/two-service harness, routing through `api.test.kiorly.com`, separate DB per service, independent deploy/rollback — not a fork | plan §9(a) |
| Reusable tooling allowed now | ownership-registry generator + gate (§02), X1/X3/X5 scanner, stage-4 triage heuristic, two-service/FakeProvider harness, drill harness, evidence ledger (§19) | plan §9(a); directive §17 |
| Production / gates | Production blocked; MFA/TOTP, LAUNCH_LOCKED flags, `platform.i18n_fr/es`, `PROVIDER_SITES_ENABLED`, G20, production stay founder-controlled; separation must not reset flag defaults | plan §2, §0 |


## 3. Candidate inventory — every API source/test/web candidate with owner, class and preserve/move note

> Class is the **file-level direct edge** defined in §0.1. For files whose only edge is flag governance, the edge cell lists the flag keys. Model/route/flag detail is in §5–§7 and the JSON (`sourceFiles.*`). 

### 3.1 Nurse API source — `apps/api/src/nurse/` (60 files; owner candidate Clinic; **all preserve**, none move)


| # | Source path | Role · LOC | Direct edges to marketplace / tables / flags | Dependency class | Owner candidate | Preserve vs move |
|---|---|---|---|---|---|---|
| 1 | `apps/api/src/nurse/agency.service.ts` | Service — agency roster & pay (KNAG01-04) · 79 L | — | **independent** | Clinic | Preserve (Clinic internal nursing); reads shared home-visits + Clinic core. |
| 2 | `apps/api/src/nurse/assessments.service.ts` | Service — N01 scored assessments & triggered care tasks · 162 L | flags: clinic.vertical_events, nurse.assessments; vertical event emit | **depends marketplace** | Clinic | Preserve; N01 safety scoring; emits vertical event under launch-locked clinic.vertical_events; flag nurse.assessments. |
| 3 | `apps/api/src/nurse/care-plan-request.service.ts` | Service — Kiorly care-plan request inbox (P3, accept/decline) · 214 L | imports mkt: marketplace/marketplace-patient-intake.service; tables: CarePlanRequest; flags: nurse.care_plans | **depends marketplace** | Clinic | Preserve; marketplace-facing inbox — imports marketplace MarketplacePatientIntakeService; flag nurse.care_plans; keep bridge. |
| 4 | `apps/api/src/nurse/care-plan-schedule.ts` | Helper — care-plan scheduling rules · 32 L | — | **independent** | Clinic | Preserve; pure helper. |
| 5 | `apps/api/src/nurse/care-plan.service.ts` | Service — KNCP care plans (create/pause/resume/extend/end) · 232 L | tables: PatientRecordShareConsent; flags: nurse.care_plans | **depends marketplace** | Clinic | Preserve; KNCP; uses PatientRecordShareConsent (Kiorly vault share) + flag nurse.care_plans. |
| 6 | `apps/api/src/nurse/clinic-insurance-v2.controller.ts` | Controller — /clinic/insurance-v2 (CM06 shared clinic; NURSE refused in service) · 114 L | — | **independent** | Clinic | Preserve in Clinic; general-clinic shared controller living in nurse dir — NOT a V21 move candidate; flag clinic.insurance_v2 via service. |
| 7 | `apps/api/src/nurse/clinic-wc.controller.ts` | Controllers — /clinic/wc + /public/forms (FC-WC shared rows for general clinics) · 179 L | — | **independent** | Clinic | Preserve; FC-WC shared rows opened to all clinics — do not extract; not V21 scope. |
| 8 | `apps/api/src/nurse/doctor-order.service.ts` | Service — doctor orders (KNMAR02/03) · 69 L | — | **independent** | Clinic | Preserve; ADR-025 nursing safety path; DoctorOrder.externalRef = Kiorly shared-order receipt. |
| 9 | `apps/api/src/nurse/family-update.service.ts` | Service — KNFAM01 family WhatsApp updates · 102 L | flags: nurse.family_updates | **depends marketplace** | Clinic | Preserve; flag nurse.family_updates; messaging/whatsapp dependency. |
| 10 | `apps/api/src/nurse/incidents.service.ts` | Service — N05 incident register & two-person review · 179 L | — | **independent** | Clinic | Preserve; raw SQL FOR UPDATE on ClinicalIncident; no flag (ADR-025). |
| 11 | `apps/api/src/nurse/insurance-denial-codes.ts` | Helper — insurance denial code map · 27 L | — | **independent** | Clinic | Preserve; pure helper (shared insurance rows). |
| 12 | `apps/api/src/nurse/lab-sample-events.ts` | Helper — Kiorly Lab hand-off event shapes · 57 L | — | **independent** | Clinic | Preserve; Kiorly Lab contract helpers. |
| 13 | `apps/api/src/nurse/lab-sample-safety.ts` | Helper — lab collection safety checks (never flagged) · 126 L | — | **independent** | Clinic | Preserve; safety checks must remain in Clinic. |
| 14 | `apps/api/src/nurse/lab-sample.service.ts` | Service — KNLAB01 lab sample collection & Kiorly Lab hand-off · 335 L | imports mkt: marketplace/record-share.service; tables: LabSampleCollection, LabSampleTube; flags: clinic.lab_order_handoff | **depends marketplace** | Clinic | Preserve; imports marketplace RecordShareService; KNLab hand-off + marketplace status push; flag clinic.lab_order_handoff. |
| 15 | `apps/api/src/nurse/mar-safety.ts` | Helper — MAR safety rules (no order no administration, never flagged) · 103 L | — | **independent** | Clinic | Preserve; safety control (never flagged). |
| 16 | `apps/api/src/nurse/medication-administration.service.ts` | Service — KNMAR01 medication administrations · 92 L | — | **independent** | Clinic | Preserve; row locks + advisory lock; safety control (never flagged). |
| 17 | `apps/api/src/nurse/nurse-agency.controller.ts` | Controller — /nurse/agency · 34 L | — | **independent** | Clinic | Preserve (Clinic internal nursing). |
| 18 | `apps/api/src/nurse/nurse-clinical.controller.dto.ts` | DTO — nurse clinical endpoints · 150 L | — | **independent** | Clinic | Preserve; DTO. |
| 19 | `apps/api/src/nurse/nurse-clinical.controller.ts` | Controller — /nurse (care plans, records, vitals, shifts, reports) · 211 L | — | **independent** | Clinic | Preserve (Clinic internal nursing). File-level independent; delegated services carry flag edges. |
| 20 | `apps/api/src/nurse/nurse-edition.controller.dto.ts` | DTO — nurse edition/signup · 45 L | — | **independent** | Clinic | Preserve; DTO. |
| 21 | `apps/api/src/nurse/nurse-edition.controller.ts` | Controllers — /public/nurse + /nurse (context, onboarding, edition change) · 83 L | — | **independent** | Clinic | Preserve; Kiorly Nurse edition (ADR-031) signup/login surface; /public/nurse family token. |
| 22 | `apps/api/src/nurse/nurse-edition.service.ts` | Service — KNED edition context, signup gate, onboarding, edition change · 94 L | flags: clinic.home_dispatch, clinic.home_route_view, clinic.home_visits, clinic.lab_order_handoff, nurse.care_plans, nurse.edition, nurse.family_updates, nurse.individual_kiorly_listing, nurse.individual_tenants, nurse.mar, nurse.private_duty_shifts | **depends marketplace** | Clinic | Preserve; edition gate; evaluates 11 flag keys incl. shared home-visits/lab flags. |
| 23 | `apps/api/src/nurse/nurse-edition.ts` | Helper (pure) — edition, brand, terminology, navigation (ADR-031) · 123 L | — | **independent** | Clinic | Preserve; pure; imported by auth/kiorly-oidc.controller + signup. |
| 24 | `apps/api/src/nurse/nurse-lab.controller.ts` | Controller — /nurse lab orders/collection/custody · 55 L | — | **independent** | Clinic | Preserve; lab hand-off routes. |
| 25 | `apps/api/src/nurse/nurse-mar.controller.dto.ts` | DTO — MAR · 38 L | — | **independent** | Clinic | Preserve; DTO. |
| 26 | `apps/api/src/nurse/nurse-mar.controller.ts` | Controller — /nurse/mar (orders, administrations) · 64 L | flags: nurse.mar | **depends marketplace** | Clinic | Preserve; structured MAR behind launch-locked nurse.mar. |
| 27 | `apps/api/src/nurse/nurse-metrics.service.ts` | Service — nurse operations metrics · 115 L | — | **independent** | Clinic | Preserve (Clinic internal nursing). |
| 28 | `apps/api/src/nurse/nurse-operations.service.ts` | Service — nurse operations day · 88 L | — | **independent** | Clinic | Preserve (Clinic internal nursing). |
| 29 | `apps/api/src/nurse/nurse-plans.ts` | Constants — proposed NURSE plans (NEEDS_HUMAN) · 88 L | — | **independent** | Clinic | Preserve; proposed prices only (NEEDS_HUMAN NH-036) — no price published. |
| 30 | `apps/api/src/nurse/nurse-reports.service.ts` | Service — KNRPT01 reports summary · 43 L | — | **independent** | Clinic | Preserve (Clinic internal nursing). |
| 31 | `apps/api/src/nurse/nurse-services.ts` | Constants — KNSVC 8-service HOME catalogue + shift durations · 31 L | — | **independent** | Clinic | Preserve; imported by signup/signup-provision.service. |
| 32 | `apps/api/src/nurse/nurse-wc-should.service.ts` | Service — N03 visit verification, N07 shift offers, N08 checklists, N10 order photo, route plan · 442 L | flags: nurse.mar, nurse.procedure_checklists, nurse.route_planning, nurse.shift_offers, nurse.visit_verification | **depends marketplace** | Clinic | Preserve; flags nurse.mar/procedure_checklists/route_planning/shift_offers/visit_verification + pack_physio check for route planner. |
| 33 | `apps/api/src/nurse/nurse-wc.controller.dto.ts` | DTO — nurse WC endpoints · 632 L | — | **independent** | Clinic | Preserve; DTO. |
| 34 | `apps/api/src/nurse/nurse-wc.controller.ts` | Controllers — /nurse WC rows + /public/checkin · 442 L | — | **independent** | Clinic | Preserve; WC rows incl. shared wc service handlers; /public/checkin. |
| 35 | `apps/api/src/nurse/nurse-workforce.controller.ts` | Controller — /nurse/workforce (replacements, payroll draft) · 39 L | flags: nurse.payroll_draft, nurse.replacement_suggestions | **depends marketplace** | Clinic | Preserve; endpoints launch-locked (nurse.replacement_suggestions, nurse.payroll_draft). |
| 36 | `apps/api/src/nurse/nurse-workforce.logic.ts` | Helper — workforce numeric logic · 49 L | — | **independent** | Clinic | Preserve; pure logic. |
| 37 | `apps/api/src/nurse/nurse-workforce.service.ts` | Service — KNAG replacement suggestions & payroll draft · 123 L | — | **independent** | Clinic | Preserve; reads enterprise/workforce pure helpers. |
| 38 | `apps/api/src/nurse/nurse.module.ts` | Nest module — NurseModule wiring · 59 L | imports mkt: marketplace/marketplace-patient-intake.service, marketplace/record-share.service | **depends marketplace** | Clinic | Preserve; imports 2 marketplace services (MarketplacePatientIntakeService, RecordShareService); NurseModule is imported by marketplace + mobile modules. |
| 39 | `apps/api/src/nurse/replacement-suggest.ts` | Helper (pure) — replacement suggestion ranking · 84 L | — | **independent** | Clinic | Preserve; pure; @kiorly/engines workforcePlan. |
| 40 | `apps/api/src/nurse/shift-overlap.contract.ts` | Contract — assertNoShiftOverlap (appt-book advisory lock) · 12 L | — | **independent** | Clinic | Preserve; imported by 4 clinic-core/marketplace files — keep contract stable. |
| 41 | `apps/api/src/nurse/shift.service.ts` | Service — KNSH01 private-duty shifts · 114 L | flags: nurse.private_duty_shifts | **depends marketplace** | Clinic | Preserve; flag nurse.private_duty_shifts; advisory lock; @kiorly/field-visit coarsen. |
| 42 | `apps/api/src/nurse/vertical-v1.controller.contract.ts` | Contract — re-export for marketplace.module · 2 L | — | **independent** | Clinic | Preserve; registered by marketplace.module as controller. |
| 43 | `apps/api/src/nurse/vertical-v1.controller.ts` | Controller — /vertical/v1 (Kiorly patient-app signed API) · 167 L | imports mkt: marketplace/marketplace-auth.guard.contract, marketplace/marketplace-client.decorator.contract, marketplace/platform-integration-client.service | **depends marketplace** | Clinic | Preserve; Kiorly patient-app signed API (/vertical/v1, HMAC MarketplaceAuthGuard) — keep integration bridge. |
| 44 | `apps/api/src/nurse/vertical-v1.service.ts` | Service — S01/S03/S04/S07/S16/N04 vertical v1 for NURSE + PHYSIO · 507 L | imports mkt: marketplace/kiorly-connect.service, marketplace/marketplace-booking.service, marketplace/platform-integration-client.service, marketplace/slot-hold.service; imports kiorly: kiorly/attribution-evidence.service, kiorly/commission-statement-signing.contract; tables: PatientExternalRef, SlotHold, VerticalFormSubmission, VerticalHold, VerticalPlanAcceptance; flags: clinic.physio_digital_forms, clinic.physio_hep_app, clinic.physio_online_booking, clinic.vertical_events, nurse.digital_forms, nurse.family_portal, nurse.online_booking; vertical event emit; imports physio: clinical/physio-pack.contract, clinical/physio-wc.service | **depends marketplace** | Clinic | Preserve; most marketplace-coupled file (imports marketplace/kiorly + physio pack/service; uses Vertical*/PatientExternalRef/SlotHold); serves NURSE + PHYSIO; 7 flag keys incl. vertical_events. |
| 45 | `apps/api/src/nurse/visit-plan.scheduler.ts` | Scheduler — monthly visit-plan renewals · 26 L | — | **independent** | Clinic | Preserve; renewals skipped under NODE_ENV=test / KIORLY_DISABLE_SCHEDULERS=1. |
| 46 | `apps/api/src/nurse/visit-plan.service.ts` | Service — N09/clinic.session_plans visit plans (nurse + physiotherapy) · 420 L | flags: clinic.session_plans, nurse.care_plans | **depends marketplace** | Clinic | Preserve; nurse.care_plans / clinic.session_plans (physiotherapy) both launch-locked GKN1; shared by nurse + physio session plans. |
| 47 | `apps/api/src/nurse/visit-plan.ts` | Helper (pure) — visit-plan rules · 175 L | — | **independent** | Clinic | Preserve; pure helper. |
| 48 | `apps/api/src/nurse/visit-plans.controller.ts` | Controller — /visit-plans · 86 L | — | **independent** | Clinic | Preserve; nurse + physiotherapy visit plans. |
| 49 | `apps/api/src/nurse/visit-plans.dto.contract.ts` | Contract — re-export for marketplace.controller · 2 L | — | **independent** | Clinic | Preserve; re-export consumed by marketplace.controller. |
| 50 | `apps/api/src/nurse/visit-plans.dto.ts` | DTO — visit plans · 78 L | — | **independent** | Clinic | Preserve; DTO. |
| 51 | `apps/api/src/nurse/visit-record-amendments.service.ts` | Service — N06 signed-record amendments · 124 L | — | **independent** | Clinic | Preserve; raw SQL FOR UPDATE on VisitRecord. |
| 52 | `apps/api/src/nurse/visit-record.service.ts` | Service — KNREC01 visit record (checklist, sign/lock) · 212 L | — | **independent** | Clinic | Preserve; KNREC01 safety path; imported by mobile.service. |
| 53 | `apps/api/src/nurse/vitals.ts` | Helper (pure) — vitals thresholds/flags (KNREC02) · 92 L | — | **independent** | Clinic | Preserve; pure; VitalsInput type imported by mobile.service. |
| 54 | `apps/api/src/nurse/wc-forms.service.ts` | Service — S03 digital forms on KVF (Clinic + Nurse + Physio) · 263 L | flags: clinic.digital_forms, clinic.physio_digital_forms, clinic.vertical_events, nurse.digital_forms; vertical event emit | **depends marketplace** | Clinic | Preserve; shared Clinic/Nurse/Physio rows (KVF); flags clinic.digital_forms/nurse.digital_forms/clinic.physio_digital_forms; emits vertical event. |
| 55 | `apps/api/src/nurse/wc-insurance-v2.service.ts` | Service — CM06 plan registry (Clinic shared; NURSE refused) · 279 L | flags: clinic.insurance_v2 | **depends marketplace** | Clinic | Preserve; shared Clinic finance rows; launch-locked clinic.insurance_v2; NURSE refused; NOT nurse-only. |
| 56 | `apps/api/src/nurse/wc-insurance.service.ts` | Service — S06 insurance eligibility/preauth/denials (Clinic shared; NURSE refused) · 201 L | flags: clinic.insurance_claims, clinic.vertical_events; vertical event emit | **depends marketplace** | Clinic | Preserve; shared Clinic rows; clinic.insurance_claims; emits vertical event; NURSE refused; NOT nurse-only. |
| 57 | `apps/api/src/nurse/wc-nurse-scope.ts` | Helper — NURSE edition scope checks / role guards · 31 L | — | **independent** | Clinic | Preserve; NURSE edition guard (reads Tenant edition). |
| 58 | `apps/api/src/nurse/wc-ops-rows.service.ts` | Service — S09 analytics, S10 inventory, S11 equipment, S23 self check-in (Nurse + Physio) · 255 L | flags: clinic.physio_analytics, clinic.physio_equipment, clinic.physio_inventory, clinic.physio_self_checkin, nurse.analytics, nurse.inventory | **depends marketplace** | Clinic | Preserve; shared Nurse+Physio rows; flags nurse.analytics/inventory + clinic.physio_analytics/inventory/equipment/self_checkin. |
| 59 | `apps/api/src/nurse/wc-shared-rows.service.ts` | Service — S05/S07/S08/S12/S19 shared staff rows (Nurse + Physio + general clinic) · 396 L | tables: VisitFeedback, VisitSurvey; flags: clinic.credential_alerts, clinic.data_requests, clinic.feedback, clinic.physio_credential_alerts, clinic.physio_data_requests, clinic.physio_feedback, clinic.physio_followup_reminders, clinic.physio_instalments, nurse.credential_alerts, nurse.data_requests, nurse.feedback, nurse.instalments | **depends marketplace** | Clinic | Preserve; most mixed file (Nurse+Physio+Clinic); imported by marketplace.module + common/vertical-events; 12 flags; Kiorly survey/feedback tables — not a clean move candidate. |
| 60 | `apps/api/src/nurse/wounds.service.ts` | Service — N02 wound care records & photos · 184 L | flags: nurse.wound_care | **depends marketplace** | Clinic | Preserve; flag nurse.wound_care; clinical-media + storage. |


### 3.2 Nurse API tests — `apps/api/src/nurse/` (27 files; owner candidate Clinic; preserve)


| # | Source path | Role · LOC | Dependency class | Owner candidate | Preserve vs move |
|---|---|---|---|---|---|
| 1 | `apps/api/src/nurse/family-grant-verifier.node.test.ts` | Node unit test · 54 L | independent | Clinic | Preserve with Clinic nursing tests; covers Clinic internal nursing behaviour — do not move to a product repo. |
| 2 | `apps/api/src/nurse/insurance-denial-codes.node.test.ts` | Node unit test · 17 L | independent | Clinic | Preserve with Clinic nursing tests; covers Clinic internal nursing behaviour — do not move to a product repo. |
| 3 | `apps/api/src/nurse/k1-nursing-day.integration.test.ts` | Integration test · 206 L | depends marketplace | Clinic | Preserve with Clinic nursing tests; covers Clinic internal nursing behaviour — do not move to a product repo. |
| 4 | `apps/api/src/nurse/kn01-nurse.integration.test.ts` | Integration test · 297 L | depends marketplace | Clinic | Preserve with Clinic nursing tests; covers Clinic internal nursing behaviour — do not move to a product repo. |
| 5 | `apps/api/src/nurse/kn02-care-plans.integration.test.ts` | Integration test · 99 L | depends marketplace | Clinic | Preserve with Clinic nursing tests; covers Clinic internal nursing behaviour — do not move to a product repo. |
| 6 | `apps/api/src/nurse/kn03-care-plan-requests.integration.test.ts` | Integration test · 102 L | depends marketplace | Clinic | Preserve; covers the Kiorly marketplace/vertical integration bridge in Clinic. |
| 7 | `apps/api/src/nurse/lab-sample.integration.test.ts` | Integration test · 181 L | depends marketplace | Clinic | Preserve; covers the Kiorly marketplace/vertical integration bridge in Clinic. |
| 8 | `apps/api/src/nurse/lab-sample.node.test.ts` | Node unit test · 95 L | independent | Clinic | Preserve; covers the Kiorly marketplace/vertical integration bridge in Clinic. |
| 9 | `apps/api/src/nurse/nurse-integrity.integration.test.ts` | Integration test · 102 L | independent | Clinic | Preserve with Clinic nursing tests; covers Clinic internal nursing behaviour — do not move to a product repo. |
| 10 | `apps/api/src/nurse/nurse-operations.integration.test.ts` | Integration test · 78 L | independent | Clinic | Preserve with Clinic nursing tests; covers Clinic internal nursing behaviour — do not move to a product repo. |
| 11 | `apps/api/src/nurse/nurse-workforce.logic.node.test.ts` | Node unit test · 55 L | independent | Clinic | Preserve with Clinic nursing tests; covers Clinic internal nursing behaviour — do not move to a product repo. |
| 12 | `apps/api/src/nurse/nurse.node.test.ts` | Node unit test · 239 L | depends marketplace | Clinic | Preserve with Clinic nursing tests; covers Clinic internal nursing behaviour — do not move to a product repo. |
| 13 | `apps/api/src/nurse/replacement-suggest.node.test.ts` | Node unit test · 46 L | independent | Clinic | Preserve with Clinic nursing tests; covers Clinic internal nursing behaviour — do not move to a product repo. |
| 14 | `apps/api/src/nurse/shift-overlap.integration.test.ts` | Integration test · 47 L | independent | Clinic | Preserve with Clinic nursing tests; covers Clinic internal nursing behaviour — do not move to a product repo. |
| 15 | `apps/api/src/nurse/visit-plan.node.test.ts` | Node unit test · 84 L | independent | Clinic | Preserve with Clinic nursing tests; covers Clinic internal nursing behaviour — do not move to a product repo. |
| 16 | `apps/api/src/nurse/visit-plans.integration.test.ts` | Integration test · 134 L | depends marketplace | Clinic | Preserve with Clinic nursing tests; covers Clinic internal nursing behaviour — do not move to a product repo. |
| 17 | `apps/api/src/nurse/wc-forms.integration.test.ts` | Integration test · 151 L | depends marketplace | Clinic | Preserve; covers shared Clinic/Nurse/Physio wc rows (some general-clinic) — keep in Clinic. |
| 18 | `apps/api/src/nurse/wc-general-clinic-rows.integration.test.ts` | Integration test · 195 L | depends marketplace | Clinic | Preserve; covers shared Clinic/Nurse/Physio wc rows (some general-clinic) — keep in Clinic. |
| 19 | `apps/api/src/nurse/wc-insurance-v2.integration.test.ts` | Integration test · 159 L | depends marketplace | Clinic | Preserve; covers shared Clinic/Nurse/Physio wc rows (some general-clinic) — keep in Clinic. |
| 20 | `apps/api/src/nurse/wc-insurance.integration.test.ts` | Integration test · 114 L | depends marketplace | Clinic | Preserve; covers shared Clinic/Nurse/Physio wc rows (some general-clinic) — keep in Clinic. |
| 21 | `apps/api/src/nurse/wc-nurse-must.integration.test.ts` | Integration test · 217 L | independent | Clinic | Preserve with Clinic nursing tests; covers Clinic internal nursing behaviour — do not move to a product repo. |
| 22 | `apps/api/src/nurse/wc-nurse-should.integration.test.ts` | Integration test · 191 L | independent | Clinic | Preserve with Clinic nursing tests; covers Clinic internal nursing behaviour — do not move to a product repo. |
| 23 | `apps/api/src/nurse/wc-ops-rows.integration.test.ts` | Integration test · 144 L | depends marketplace | Clinic | Preserve; covers shared Clinic/Nurse/Physio wc rows (some general-clinic) — keep in Clinic. |
| 24 | `apps/api/src/nurse/wc-shared-rows.integration.test.ts` | Integration test · 118 L | independent | Clinic | Preserve; covers shared Clinic/Nurse/Physio wc rows (some general-clinic) — keep in Clinic. |
| 25 | `apps/api/src/nurse/wc-vertical-v1.integration.test.ts` | Integration test · 129 L | depends marketplace | Clinic | Preserve; covers the Kiorly marketplace/vertical integration bridge in Clinic. |
| 26 | `apps/api/src/nurse/wc-vertical-writes.integration.test.ts` | Integration test · 135 L | depends marketplace | Clinic | Preserve; covers the Kiorly marketplace/vertical integration bridge in Clinic. |
| 27 | `apps/api/src/nurse/wc-visit-plan-pause.integration.test.ts` | Integration test · 89 L | independent | Clinic | Preserve; covers shared Clinic/Nurse/Physio wc rows (some general-clinic) — keep in Clinic. |


### 3.3 Physio API source — `apps/api/src/clinical/physio*.ts` (8 files; **Kiorly Physio move candidates after go only — preserve in Clinic now**)


| # | Source path | Role · LOC | Direct edges to marketplace / tables / flags | Dependency class | Owner candidate | Preserve vs move |
|---|---|---|---|---|---|---|
| 1 | `apps/api/src/clinical/physio-pack.contract.ts` | Contract — re-export of physio-pack for vertical-v1.service · 2 L | imports physio: clinical/physio-pack | **independent** | Kiorly Physio (new product repo) — candidate only; preserve in Clinic now | Move candidate for Kiorly Physio (owner: new product repo) only after V20 done + coordinator assignment; preserve now. Cross-imported by nurse/vertical-v1.service — split on go. |
| 2 | `apps/api/src/clinical/physio-pack.ts` | Pure rules — CL07-PT pack constants/validators (template flag physio/GPR2) · 120 L | — | **independent** | Kiorly Physio (new product repo) — candidate only; preserve in Clinic now | Strongest move candidate (pure, no Nest/DB); owner candidate Kiorly Physio; preserve now (no go). |
| 3 | `apps/api/src/clinical/physio-wc.controller.dto.ts` | DTO — physio WC endpoints · 249 L | — | **independent** | Kiorly Physio (new product repo) — candidate only; preserve in Clinic now | Physio candidate for Kiorly Physio; preserve now in Clinic clinical/. |
| 4 | `apps/api/src/clinical/physio-wc.controller.ts` | Controllers — /clinical/physio/wc + /public/physio (T01-T07, S21) · 216 L | imports physio: clinical/physio-wc.controller.dto, clinical/physio-wc.service | **independent** | Kiorly Physio (new product repo) — candidate only; preserve in Clinic now | Physio candidate for Kiorly Physio; preserve now. Service enforces pack_physio per handler; includes general-clinic group-session routes (T05). |
| 5 | `apps/api/src/clinical/physio-wc.service.ts` | Service — T01-T07 world-class physiotherapy rows + shared rows + raw SQL FOR UPDATE on GroupSession · 640 L | flags: clinic.group_sessions, clinic.physio_hep_app, clinic.physio_insurance, clinic.physio_outcomes, clinic.physio_referrer_portal, clinic.specialty_templates.physio, clinic.vertical_events; vertical event emit; imports physio: clinical/physio-pack | **depends marketplace** | Kiorly Physio (new product repo) — candidate only; preserve in Clinic now | Physio candidate for Kiorly Physio; preserve now. Imports shared instruments/media/outbox/vertical-events; emits vertical event; read by nurse/vertical-v1.service (programmeOf); T05 group sessions serve general clinics. |
| 6 | `apps/api/src/clinical/physio.controller.dto.ts` | DTO — physio referrals/assessments/plans · 20 L | imports physio: clinical/physio.service | **independent** | Kiorly Physio (new product repo) — candidate only; preserve in Clinic now | Physio candidate for Kiorly Physio; preserve now. |
| 7 | `apps/api/src/clinical/physio.controller.ts` | Controllers — /clinical/physio + /public/physio/hep (CL07-PT01..05) · 89 L | imports physio: clinical/physio.controller.dto, clinical/physio.service | **independent** | Kiorly Physio (new product repo) — candidate only; preserve in Clinic now | Physio candidate for Kiorly Physio; preserve now. Requires entitlement pack_physio + encounter.template.physio scope. |
| 8 | `apps/api/src/clinical/physio.service.ts` | Service — CL07-PT referrals/assessments/plans/progress/discharge/home programme · 242 L | flags: clinic.specialty_templates.physio; imports physio: clinical/physio-pack, clinical/physio-wc.service | **depends marketplace** | Kiorly Physio (new product repo) — candidate only; preserve in Clinic now | Physio candidate for Kiorly Physio; preserve now. Launch-locked clinic.specialty_templates.physio (GPR2, never recorded by code); depends on shared PatientServicePackage + messaging. |


### 3.4 Physio API tests — `apps/api/src/clinical/` (3 files; candidates after go; preserve now)


| # | Source path | Role · LOC | Dependency class | Owner candidate | Preserve vs move |
|---|---|---|---|---|---|
| 1 | `apps/api/src/clinical/physio-pack.node.test.ts` | Node unit test · 58 L | independent | Kiorly Physio (new product repo) — candidate only; preserve in Clinic now | Physio test candidate for Kiorly Physio; preserve now; runs on clinic app/DB today. |
| 2 | `apps/api/src/clinical/physio.integration.test.ts` | Integration test · 98 L | independent | Kiorly Physio (new product repo) — candidate only; preserve in Clinic now | Physio test candidate for Kiorly Physio; preserve now; runs on clinic app/DB today. |
| 3 | `apps/api/src/clinical/wc-physio.integration.test.ts` | Integration test · 190 L | independent | Kiorly Physio (new product repo) — candidate only; preserve in Clinic now | Physio test candidate for Kiorly Physio; preserve now; runs on clinic app/DB today. |


### 3.5 Web feature files — `apps/web/src/features/` (35 files)


| # | Source path | Role · LOC | Dependency class | Owner candidate | Preserve vs move |
|---|---|---|---|---|---|
| 1 | `apps/web/src/features/nurse/amendments-panel.tsx` | Web UI — Nurse edition · 117 L | independent | Clinic | Preserve in Clinic web; Nurse edition UI (mirrors apps/api/src/nurse). |
| 2 | `apps/web/src/features/nurse/assessment-panel.tsx` | Web UI — Nurse edition · 120 L | independent | Clinic | Preserve in Clinic web; Nurse edition UI (mirrors apps/api/src/nurse). |
| 3 | `apps/web/src/features/nurse/availability-zones.tsx` | Web UI — Nurse edition · 101 L | independent | Clinic | Preserve in Clinic web; Nurse edition UI (mirrors apps/api/src/nurse). |
| 4 | `apps/web/src/features/nurse/care-plan-detail-page.tsx` | Web UI — Nurse edition · 135 L | independent | Clinic | Preserve in Clinic web; Nurse edition UI (mirrors apps/api/src/nurse). |
| 5 | `apps/web/src/features/nurse/care-plans-page.tsx` | Web UI — Nurse edition · 186 L | independent | Clinic | Preserve in Clinic web; Nurse edition UI (mirrors apps/api/src/nurse). |
| 6 | `apps/web/src/features/nurse/dispatch-page.tsx` | Web UI — Nurse edition · 347 L | depends marketplace | Clinic | Preserve; imports MarketplaceHomeCard from features/kiorly — only direct Kiorly UI import in features/nurse. |
| 7 | `apps/web/src/features/nurse/family-reports-pages.tsx` | Web UI — Nurse edition · 161 L | independent | Clinic | Preserve in Clinic web; Nurse edition UI (mirrors apps/api/src/nurse). |
| 8 | `apps/web/src/features/nurse/incidents-page.tsx` | Web UI — Nurse edition · 188 L | independent | Clinic | Preserve in Clinic web; Nurse edition UI (mirrors apps/api/src/nurse). |
| 9 | `apps/web/src/features/nurse/lab-page.tsx` | Web UI — Nurse edition · 295 L | independent | Clinic | Preserve in Clinic web; Nurse edition UI (mirrors apps/api/src/nurse). |
| 10 | `apps/web/src/features/nurse/mar-page.tsx` | Web UI — Nurse edition · 284 L | independent | Clinic | Preserve in Clinic web; Nurse edition UI (mirrors apps/api/src/nurse). |
| 11 | `apps/web/src/features/nurse/nurse-home-gate.tsx` | Web UI — Nurse edition · 17 L | independent | Clinic | Preserve in Clinic web; Nurse edition UI (mirrors apps/api/src/nurse). |
| 12 | `apps/web/src/features/nurse/nurse-i18n.node.test.ts` | Web test — i18n · 76 L | independent | Clinic | Preserve; i18n unit test (EN/AR keys). |
| 13 | `apps/web/src/features/nurse/nurse-nav-items.ts` | Web UI — Nurse edition · 26 L | independent | Clinic | Preserve in Clinic web; Nurse edition UI (mirrors apps/api/src/nurse). |
| 14 | `apps/web/src/features/nurse/nurse-nav.tsx` | Web UI — Nurse edition · 19 L | independent | Clinic | Preserve in Clinic web; Nurse edition UI (mirrors apps/api/src/nurse). |
| 15 | `apps/web/src/features/nurse/nurse-setup-card.tsx` | Web UI — Nurse edition · 90 L | independent | Clinic | Preserve in Clinic web; Nurse edition UI (mirrors apps/api/src/nurse). |
| 16 | `apps/web/src/features/nurse/nurse-shared-utils.ts` | Web UI — Nurse edition · 110 L | independent | Clinic | Preserve in Clinic web; Nurse edition UI (mirrors apps/api/src/nurse). |
| 17 | `apps/web/src/features/nurse/nurse-shared.tsx` | Web UI — Nurse edition · 168 L | independent | Clinic | Preserve in Clinic web; Nurse edition UI (mirrors apps/api/src/nurse). |
| 18 | `apps/web/src/features/nurse/onboarding-page.tsx` | Web UI — Nurse edition · 67 L | independent | Clinic | Preserve in Clinic web; Nurse edition UI (mirrors apps/api/src/nurse). |
| 19 | `apps/web/src/features/nurse/operations-metrics.tsx` | Web UI — Nurse edition · 54 L | independent | Clinic | Preserve in Clinic web; Nurse edition UI (mirrors apps/api/src/nurse). |
| 20 | `apps/web/src/features/nurse/operations-page.tsx` | Web UI — Nurse edition · 89 L | independent | Clinic | Preserve in Clinic web; Nurse edition UI (mirrors apps/api/src/nurse). |
| 21 | `apps/web/src/features/nurse/requests-inbox-page.tsx` | Web UI — Nurse edition · 171 L | independent | Clinic | Preserve in Clinic web; Nurse edition UI (mirrors apps/api/src/nurse). |
| 22 | `apps/web/src/features/nurse/safety-page.tsx` | Web UI — Nurse edition · 207 L | independent | Clinic | Preserve in Clinic web; Nurse edition UI (mirrors apps/api/src/nurse). |
| 23 | `apps/web/src/features/nurse/services-page.tsx` | Web UI — Nurse edition · 97 L | independent | Clinic | Preserve in Clinic web; Nurse edition UI (mirrors apps/api/src/nurse). |
| 24 | `apps/web/src/features/nurse/shift-offers-page.tsx` | Web UI — Nurse edition · 88 L | independent | Clinic | Preserve in Clinic web; Nurse edition UI (mirrors apps/api/src/nurse). |
| 25 | `apps/web/src/features/nurse/should-panels.tsx` | Web UI — Nurse edition · 164 L | independent | Clinic | Preserve in Clinic web; Nurse edition UI (mirrors apps/api/src/nurse). |
| 26 | `apps/web/src/features/nurse/visit-record-page.tsx` | Web UI — Nurse edition · 307 L | independent | Clinic | Preserve in Clinic web; Nurse edition UI (mirrors apps/api/src/nurse). |
| 27 | `apps/web/src/features/nurse/wounds-page.tsx` | Web UI — Nurse edition · 171 L | independent | Clinic | Preserve in Clinic web; Nurse edition UI (mirrors apps/api/src/nurse). |
| 28 | `apps/web/src/features/physio/body-chart.tsx` | Web UI — Physiotherapy workspace/public pages · 73 L | independent | Kiorly Physio (new product repo) — candidate only; preserve in Clinic web now | Physio UI move candidate for Kiorly Physio after go; preserve now in Clinic web. |
| 29 | `apps/web/src/features/physio/physio-api.ts` | Web UI — Physiotherapy workspace/public pages · 26 L | independent | Kiorly Physio (new product repo) — candidate only; preserve in Clinic web now | Physio UI move candidate for Kiorly Physio after go; preserve now in Clinic web. |
| 30 | `apps/web/src/features/physio/physio-i18n.node.test.ts` | Web test — i18n · 52 L | independent | Kiorly Physio (new product repo) — candidate only; preserve in Clinic web now | Physio UI move candidate for Kiorly Physio after go; preserve now in Clinic web. |
| 31 | `apps/web/src/features/physio/physio-pages.tsx` | Web UI — Physiotherapy workspace/public pages · 178 L | independent | Kiorly Physio (new product repo) — candidate only; preserve in Clinic web now | Physio UI move candidate for Kiorly Physio after go; preserve now in Clinic web. |
| 32 | `apps/web/src/features/physio/physio-public-pages.tsx` | Web UI — Physiotherapy workspace/public pages · 81 L | independent | Kiorly Physio (new product repo) — candidate only; preserve in Clinic web now | Physio UI move candidate for Kiorly Physio after go; preserve now in Clinic web. |
| 33 | `apps/web/src/features/physio/physio-workspace-page.tsx` | Web UI — Physiotherapy workspace/public pages · 310 L | independent | Kiorly Physio (new product repo) — candidate only; preserve in Clinic web now | Physio UI move candidate for Kiorly Physio after go; preserve now in Clinic web. |
| 34 | `apps/web/src/features/wc-shared/instrument-form.tsx` | Web UI — shared WC instrument form / trend chart · 107 L | independent | Clinic | Preserve in Clinic web; shared Nurse/Physio/Clinic UI component — reusable, not a clean move candidate. |
| 35 | `apps/web/src/features/wc-shared/trend-chart.tsx` | Web UI — shared WC instrument form / trend chart · 53 L | independent | Clinic | Preserve in Clinic web; shared Nurse/Physio/Clinic UI component — reusable, not a clean move candidate. |


### 3.6 Playwright E2E files touching Nurse / Physio / WC — `apps/web/e2e/` (10 files; owner Clinic; preserve)


| # | Source path | Role · LOC | Class | Owner candidate | Note |
|---|---|---|---|---|---|
| 1 | `apps/web/e2e/kiorly-tab-nurse.spec.ts` | Playwright E2E — Nurse edition · 97 L | independent | Clinic | Preserve; current Clinic E2E. Future product-repo E2E would be new tests, not a move. |
| 2 | `apps/web/e2e/nurse-agency.spec.ts` | Playwright E2E — Nurse edition · 55 L | independent | Clinic | Preserve; current Clinic E2E. Future product-repo E2E would be new tests, not a move. |
| 3 | `apps/web/e2e/nurse-fixtures.ts` | E2E fixtures/helpers · 131 L | independent | Clinic | Preserve; current Clinic E2E. Future product-repo E2E would be new tests, not a move. |
| 4 | `apps/web/e2e/nurse-gated.spec.ts` | Playwright E2E — Nurse edition · 49 L | independent | Clinic | Preserve; current Clinic E2E. Future product-repo E2E would be new tests, not a move. |
| 5 | `apps/web/e2e/nurse-lab.spec.ts` | Playwright E2E — Nurse edition · 72 L | independent | Clinic | Preserve; current Clinic E2E. Future product-repo E2E would be new tests, not a move. |
| 6 | `apps/web/e2e/nurse-mar.spec.ts` | Playwright E2E — Nurse edition · 48 L | independent | Clinic | Preserve; current Clinic E2E. Future product-repo E2E would be new tests, not a move. |
| 7 | `apps/web/e2e/nurse-safety.spec.ts` | Playwright E2E — Nurse edition · 46 L | independent | Clinic | Preserve; current Clinic E2E. Future product-repo E2E would be new tests, not a move. |
| 8 | `apps/web/e2e/nurse-solo.spec.ts` | Playwright E2E — Nurse edition · 95 L | independent | Clinic | Preserve; current Clinic E2E. Future product-repo E2E would be new tests, not a move. |
| 9 | `apps/web/e2e/quick-setup-nurse.spec.ts` | Playwright E2E — Nurse edition · 79 L | independent | Clinic | Preserve; current Clinic E2E. Future product-repo E2E would be new tests, not a move. |
| 10 | `apps/web/e2e/wc2-world-class-rows.spec.ts` | Playwright E2E — world-class rows (Nurse + Physio + general clinic) · 227 L | independent | Clinic | Preserve; current Clinic E2E. Future product-repo E2E would be new tests, not a move. |


### 3.7 Boundary touchpoints outside the candidate directories (compile-time or flag/data couplings)

These are **not** V21 candidates; they are the Clinic code a future extraction would have to keep attached via contracts/packages or edit in Clinic (only after go). All are **preserve** today. The API has 142 non-test files mentioning nurse/physio/nursing in total (mostly labels/docs strings); this table covers every file with a compile-time import of nurse/physio modules (14 external files) plus flag/enforcement/ownership touchpoints.

| Source path | Why it touches Nurse / Physio | Class | Preserve / move note |
|---|---|---|---|
| `apps/api/src/app.module.ts` | Registers `NurseModule` (app wiring) | independent | Preserve — Clinic app wiring; not a candidate. |
| `apps/api/src/marketplace/marketplace.module.ts` | Imports `NurseModule`, `VerticalV1Controller`, `VerticalV1Service`, `WcSharedRowsService`; registers `/vertical/v1` and nurse services in marketplace module | depends marketplace | Preserve — strongest reverse edge (marketplace depends on nurse); split only with coordinator design. |
| `apps/api/src/marketplace/marketplace.controller.ts` | Imports `VisitPlanService`, `VisitPlanAvailabilityBodyDto`, `CarePlanRequestService`, `LabSampleService`; hosts `POST /marketplace/v1/care-plan-requests`, `POST /marketplace/v1/care-plan-availability`, `POST /marketplace/v1/lab-orders/:orderId/status` calling nurse services | depends marketplace | Preserve — Kiorly marketplace bridge; cannot be moved with a nurse/physio repo. |
| `apps/api/src/marketplace/marketplace-booking.service.ts` | Imports `shift-overlap.contract` (`assertNoShiftOverlap`) | depends marketplace | Preserve — Clinic/marketplace booking core. |
| `apps/api/src/marketplace/marketplace-waitlist.service.ts` | Applies `clinic.physio_waitlist` via `assertVerticalFeature` | depends marketplace | Preserve — S02 bridge. |
| `apps/api/src/marketplace/marketplace-listing-eligibility.ts` | Applies `nurse.individual_kiorly_listing` (GKN2) for solo-nurse listing | depends marketplace | Preserve — Kiorly listing eligibility. |
| `apps/api/src/common/vertical-events.ts` | Imports `wcProduct` from `nurse/wc-shared-rows.service`; `clinic.vertical_events`; validates contracts and queues Kiorly outbox events | depends marketplace | Preserve — shared integration bridge; do not move. |
| `apps/api/src/common/vertical-gates.ts` | `assertVerticalFeature` for S02/S15 (`nurse.telehealth`, `clinic.physio_waitlist`, `clinic.physio_telehealth`); reads Tenant edition + pack | independent | Preserve — shared gate helper. |
| `apps/api/src/common/clinical-specialties.ts` | Physiotherapy specialty / profession mapping | independent | Preserve — Clinic core. |
| `apps/api/src/appointments/appointments.service.ts` | Imports `shift-overlap.contract` | independent | Preserve — Clinic core. |
| `apps/api/src/scheduling/scheduling.service.ts` | Imports `shift-overlap.contract`; applies `clinic.physio_waitlist` | depends marketplace (flag) | Preserve — Clinic core; physio waitlist gate. |
| `apps/api/src/telehealth/telehealth-availability.ts` | Applies `nurse.telehealth` / `clinic.physio_telehealth` via `assertVerticalFeature` | depends marketplace (flag) | Preserve — shared telehealth engine. |
| `apps/api/src/messaging/public-appointment-reschedule.controller.ts` | Imports `shift-overlap.contract` | independent | Preserve — Clinic core. |
| `apps/api/src/mobile/mobile.module.ts` | Imports `NurseModule` | independent | Preserve — Clinic staff app wiring. |
| `apps/api/src/mobile/mobile.service.ts` | Imports `VisitRecordService`, `VitalsInput` | independent | Preserve — Clinic staff app; reads/writes nurse visit records. |
| `apps/api/src/mobile/mobile-roles.ts` | Nurse roles / edition checks for staff app | independent | Preserve — Clinic staff app. |
| `apps/api/src/auth/kiorly-oidc.controller.ts` | Imports `resolveEdition` from `nurse/nurse-edition` | depends marketplace | Preserve — Kiorly Passport OIDC integration + Nurse host edition. |
| `apps/api/src/signup/signup-provision.service.ts` | Imports `NURSE_SERVICE_CATALOGUE`; NURSE edition signup/plan provisioning | independent | Preserve — Clinic signup. |
| `apps/api/src/signup/signup-appointment-types.ts` | Physio appointment-type seeds (clinical specialty PHYSIO_THERAPY) | independent | Preserve — Clinic signup. |
| `apps/api/src/clinical/clinical.module.ts` | Registers `PhysioController`, `PhysioPublicController`, `PhysioWcController`, `PhysioWcPublicController`, `PhysioService`, `PhysioWcService` | independent | Preserve — host module; any physio extraction would edit this. |
| `apps/api/src/clinical/clinical.controller.ts` | Contains `/clinical/physio-plans` route (`pack_physio`, `SpecialtyPacksService.createPhysioPlan`); `clinic.lab_order_handoff` also enforced here | depends marketplace (flag) | Preserve — shared Clinic clinical controller. |
| `apps/api/src/clinical/specialty-packs.service.ts` | `createPhysioPlan` (`assertPack(tenantId, 'pack_physio')`) | independent | Preserve — Clinic add-on packs. |
| `apps/api/src/clinical/launch-specialty-templates.ts` | `PHYSIO_TEMPLATE_REVIEW`; physio template launch-locked GPR2 (`boardSignOff` stays null) | independent | Preserve — never records gate. |
| `apps/api/src/clinical/clinical-media.ts (+ `clinical-media.contract.ts`)` | Shared media upload/storage rules used by nurse wounds / nurse-wc-should / physio-wc | independent | Preserve shared; reuse via package entry point in future. |
| `apps/api/src/clinical/instruments/*` | Shared instrument registry/scoring used by nurse assessments, vertical-v1 and physio outcome measures | independent | Preserve shared; reuse via package entry point in future. |
| `apps/api/src/clinical/allergy-ingredient-map.ts` | Used by `nurse/mar-safety.ts` | independent | Preserve — shared clinical core. |
| `apps/api/src/clinical/rx-verification-token.ts` | Used by `clinical/physio.service.ts` | independent | Preserve — shared clinical core. |
| `apps/api/src/feature-flags/feature-flag-keys.ts, flag-enforcement.ts, feature-flags.service.ts, flag-inventory.ts, kiorly-flag-snapshot*.ts` | Flag registry + enforcement map + Kiorly snapshot/LKG consumer; 26 nurse.* + 18 clinic.physio_* rows; 15 shared rows | depends marketplace (control plane stays in marketplace) | Preserve — shared; do not change flags/defaults. |
| `apps/api/src/entitlements/plans-matrix.ts` | `pack_physio`, `nurse_family_updates`, `nurse_private_duty_shifts`, `nurse_lab_samples`, `nurse_agency`, NURSE_* plans/tabs; controller entitlement classification map incl. nurse/physio controllers | independent (Clinic entitlements; product-coupled by rows) | Preserve — shared Clinic entitlements. |
| `apps/api/src/scope-of-practice/profession-pack.ts, scope-capabilities.ts, scope-of-practice.service.ts` | PHYSIOTHERAPIST/NURSE scopes (`encounter.template.physio`, `home_visits.perform`) and credential packs | independent | Preserve — shared scope-of-practice core. |
| `apps/api/src/clinician-verification/clinician-verification.service.ts, profession-verification.ts, kiorly-marketplace-gate.ts` | Physio sign-up flag `clinic.profession.physiotherapy`; nurse/physio verification; Kiorly marketplace gate | depends marketplace | Preserve — shared credentials + Kiorly gate. |
| `apps/api/src/storage/upload-kind.ts` | Upload kinds for wound/order photos and exercise media (S26 for Nurse/Physio) | independent | Preserve — shared storage core. |
| `apps/api/src/home-visits/** (home-visit.service, config, booking, maps, address-crypto)` | Shared home-visits module used by nurse care plans, agency, workforce, metrics/reports | independent | Preserve — shared Clinic home-visits; not nursing-only. |
| `apps/api/src/user-nav-tabs/nav-tab-access.service.ts + subscriptions guards` | Used by `visit-plans.controller.ts` for mutation rights/subscription access | independent | Preserve — shared Clinic access guards. |
| `apps/api/src/config/host-config.ts` | Nurse/clinic host resolution (nurse edition default host) | independent | Preserve — shared config. |
| `apps/api/src/migration-hub/verticals/nursing.adapter.ts` | Nursing migration adapter | independent | Preserve — Clinic data migration; not V21 extraction scope. |
| `apps/api/src/enterprise/nursing-agency-quote.core.ts, nursing-visit-billing.core.ts, enterprise/workforce-*.ts` | Enterprise nursing quote/billing cores; workforce pure helpers imported by nurse workforce | independent | Preserve — shared Clinic enterprise pure helpers. |
| `apps/api/src/agency-requests/agency-requests.client.ts (whole agency-requests module)` | Consultation and nursing-visit requests from medical travel agencies; `clinic.agency_requests` launch-locked | independent | Preserve — shared Clinic feature; not V21. |
| `apps/api/src/provider-host/** (`ClinicProviderHost`)` | Clinic's own vendor adapter host (families malware/insurance/nid/push/maps). **Not** Kiorly Provider Services; not imported by nurse/physio source | independent (vendor host) | Preserve — unrelated to the marketplace/provider split. |


## 4. Route inventory — 14 nurse controllers / 172 routes + 4 physio controllers / 43 routes = 215 route handlers

**How read:** decorators `@Controller(base)` + `@Get/@Post/@Put/@Patch/@Delete(arg)` parsed from source; full paths are `/base/arg`. **Class** is the controller file's file-level class from §3 (handlers delegate to services whose edges are in §3 and §6). Full method/path/controller list is also in the JSON `routes[]` (215 entries) and `controllers[]` (18 entries).

| Controller class | Source path | Base path | Routes | Owner candidate | Dependency class (file) |
|---|---|---|---:|---|---|
| `ClinicInsuranceV2Controller` | `apps/api/src/nurse/clinic-insurance-v2.controller.ts` | `/clinic/insurance-v2` | 9 | Clinic | independent |
| `ClinicWcController` | `apps/api/src/nurse/clinic-wc.controller.ts` | `/clinic/wc` | 22 | Clinic | independent |
| `PublicFormsController` | `apps/api/src/nurse/clinic-wc.controller.ts` | `/public/forms` | 2 | Clinic | independent |
| `NurseAgencyController` | `apps/api/src/nurse/nurse-agency.controller.ts` | `/nurse/agency` | 3 | Clinic | independent |
| `NurseClinicalController` | `apps/api/src/nurse/nurse-clinical.controller.ts` | `/nurse` | 28 | Clinic | independent |
| `NursePublicController` | `apps/api/src/nurse/nurse-edition.controller.ts` | `/public/nurse` | 4 | Clinic | independent |
| `NurseEditionController` | `apps/api/src/nurse/nurse-edition.controller.ts` | `/nurse` | 3 | Clinic | independent |
| `NurseLabController` | `apps/api/src/nurse/nurse-lab.controller.ts` | `/nurse` | 5 | Clinic | independent |
| `NurseMarController` | `apps/api/src/nurse/nurse-mar.controller.ts` | `/nurse/mar` | 6 | Clinic | depends marketplace |
| `NurseWcController` | `apps/api/src/nurse/nurse-wc.controller.ts` | `/nurse` | 65 | Clinic | independent |
| `PublicCheckinController` | `apps/api/src/nurse/nurse-wc.controller.ts` | `/public/checkin` | 1 | Clinic | independent |
| `NurseWorkforceController` | `apps/api/src/nurse/nurse-workforce.controller.ts` | `/nurse/workforce` | 2 | Clinic | depends marketplace |
| `VerticalV1Controller` | `apps/api/src/nurse/vertical-v1.controller.ts` | `/vertical/v1` | 14 | Clinic | depends marketplace |
| `VisitPlansController` | `apps/api/src/nurse/visit-plans.controller.ts` | `/visit-plans` | 8 | Clinic | independent |
| `PhysioWcController` | `apps/api/src/clinical/physio-wc.controller.ts` | `/clinical/physio/wc` | 26 | Kiorly Physio (new product repo) — candidate only; preserve in Clinic now | independent |
| `PhysioWcPublicController` | `apps/api/src/clinical/physio-wc.controller.ts` | `/public/physio` | 6 | Kiorly Physio (new product repo) — candidate only; preserve in Clinic now | independent |
| `PhysioController` | `apps/api/src/clinical/physio.controller.ts` | `/clinical/physio` | 10 | Kiorly Physio (new product repo) — candidate only; preserve in Clinic now | independent |
| `PhysioPublicController` | `apps/api/src/clinical/physio.controller.ts` | `/public/physio/hep` | 1 | Kiorly Physio (new product repo) — candidate only; preserve in Clinic now | independent |


### 4.1 Every route, grouped by controller


**`ClinicInsuranceV2Controller` — `apps/api/src/nurse/clinic-insurance-v2.controller.ts` — 9 routes**

`GET /clinic/insurance-v2/plans`, `POST /clinic/insurance-v2/payers/:payerCompanyId/plans`, `PATCH /clinic/insurance-v2/plans/:planId`, `POST /clinic/insurance-v2/plans/:planId/prices`, `POST /clinic/insurance-v2/estimate`, `GET /clinic/insurance-v2/patients/:patientId/coverage`, `POST /clinic/insurance-v2/patients/:patientId/coverage/check`, `GET /clinic/insurance-v2/denials`, `PATCH /clinic/insurance-v2/denials/:claimLineId`

**`ClinicWcController` — `apps/api/src/nurse/clinic-wc.controller.ts` — 22 routes**

`GET /clinic/wc/feedback/summary`, `POST /clinic/wc/feedback/:id/ticket`, `POST /clinic/wc/visits/:appointmentId/survey-link`, `GET /clinic/wc/feedback/invitable`, `POST /clinic/wc/visits/:appointmentId/feedback-invite`, `GET /clinic/wc/credentials/alerts`, `POST /clinic/wc/data-requests`, `POST /clinic/wc/data-requests/:id/move`, `GET /clinic/wc/data-requests`, `POST /clinic/wc/insurance/eligibility`, `GET /clinic/wc/insurance/patients/:patientId/eligibility`, `POST /clinic/wc/insurance/estimate`, `POST /clinic/wc/insurance/preauths`, `POST /clinic/wc/insurance/preauths/:id/move`, `GET /clinic/wc/insurance/preauths`, `GET /clinic/wc/insurance/denials`, `GET /clinic/wc/forms/templates`, `POST /clinic/wc/forms/templates`, `POST /clinic/wc/forms/templates/:id/approve`, `POST /clinic/wc/forms/submissions`, `GET /clinic/wc/forms/patients/:patientId`, `POST /clinic/wc/forms/links`

**`PublicFormsController` — `apps/api/src/nurse/clinic-wc.controller.ts` — 2 routes**

`GET /public/forms/:token`, `POST /public/forms/:token`

**`NurseAgencyController` — `apps/api/src/nurse/nurse-agency.controller.ts` — 3 routes**

`GET /nurse/agency/roster`, `PUT /nurse/agency/roster/:userId`, `GET /nurse/agency/pay/:nurseId`

**`NurseClinicalController` — `apps/api/src/nurse/nurse-clinical.controller.ts` — 28 routes**

`GET /nurse/operations/metrics`, `GET /nurse/operations/day`, `POST /nurse/care-plans`, `GET /nurse/care-plans`, `GET /nurse/care-plans/:id`, `POST /nurse/care-plans/:id/pause`, `POST /nurse/care-plans/:id/resume`, `POST /nurse/care-plans/:id/extend`, `POST /nurse/care-plans/:id/end`, `POST /nurse/care-plans/:id/share-discharge`, `GET /nurse/care-plan-requests`, `POST /nurse/care-plan-requests/:id/accept`, `POST /nurse/care-plan-requests/:id/decline`, `GET /nurse/visits/:appointmentId/record`, `PUT /nurse/visits/:appointmentId/record`, `POST /nurse/visits/:appointmentId/record/sign`, `POST /nurse/patients/:patientId/vitals`, `GET /nurse/patients/:patientId/vitals/trend`, `POST /nurse/vitals/:id/escalation`, `POST /nurse/shifts`, `GET /nurse/shifts`, `POST /nurse/shifts/:id/check-in`, `POST /nurse/shifts/:id/check-out`, `GET /nurse/patients/:patientId/handover`, `GET /nurse/patients/:patientId/family-contacts`, `PUT /nurse/patients/:patientId/family-contacts/:contactId/consent`, `POST /nurse/visits/:appointmentId/family-update`, `GET /nurse/reports/summary`

**`NursePublicController` — `apps/api/src/nurse/nurse-edition.controller.ts` — 4 routes**

`GET /public/nurse/edition`, `GET /public/nurse/plans`, `POST /public/nurse/signup/complete`, `GET /public/nurse/family/:token`

**`NurseEditionController` — `apps/api/src/nurse/nurse-edition.controller.ts` — 3 routes**

`GET /nurse/context`, `GET /nurse/onboarding`, `PUT /nurse/platform/tenants/:tenantId/edition`

**`NurseLabController` — `apps/api/src/nurse/nurse-lab.controller.ts` — 5 routes**

`GET /nurse/lab-orders`, `POST /nurse/visits/:appointmentId/lab-orders`, `GET /nurse/lab-orders/:orderId`, `POST /nurse/lab-orders/:orderId/collection`, `GET /nurse/lab-orders/:orderId/custody`

**`NurseMarController` — `apps/api/src/nurse/nurse-mar.controller.ts` — 6 routes**

`POST /nurse/mar/orders/photo`, `POST /nurse/mar/orders/shared`, `POST /nurse/mar/orders/:id/revoke`, `GET /nurse/mar/patients/:patientId/orders`, `POST /nurse/mar/administrations`, `GET /nurse/mar/patients/:patientId/administrations`

**`NurseWcController` — `apps/api/src/nurse/nurse-wc.controller.ts` — 65 routes**

`POST /nurse/incidents`, `GET /nurse/incidents`, `GET /nurse/incidents/:id`, `POST /nurse/incidents/:id/review`, `POST /nurse/incidents/:id/review/update`, `POST /nurse/incidents/:id/close`, `POST /nurse/visits/:appointmentId/record/amendments`, `GET /nurse/visits/:appointmentId/record/amendments`, `GET /nurse/assessments/instruments`, `POST /nurse/assessments`, `GET /nurse/patients/:patientId/assessments`, `POST /nurse/assessments/:id/escalation`, `GET /nurse/patients/:patientId/care-tasks`, `POST /nurse/care-tasks/:id/close`, `POST /nurse/assessments/instruments/:code/licence`, `POST /nurse/wounds`, `GET /nurse/patients/:patientId/wounds`, `POST /nurse/wounds/:id/measurements`, `POST /nurse/wounds/:id/measurements/:measurementId/photos`, `GET /nurse/wounds/:id/photo`, `POST /nurse/wounds/:id/close`, `POST /nurse/visits/:appointmentId/verification/start`, `POST /nurse/visits/:appointmentId/verification/end`, `POST /nurse/visits/:appointmentId/verification/code`, `POST /nurse/visits/:appointmentId/verification/signature`, `GET /nurse/visits/:appointmentId/verification`, `POST /nurse/shift-offers`, `GET /nurse/shift-offers`, `GET /nurse/shift-offers/mine`, `POST /nurse/shift-offers/:id/accept`, `POST /nurse/shift-offers/:id/cancel`, `GET /nurse/checklists/drafts`, `GET /nurse/checklists/templates`, `POST /nurse/checklists/templates`, `POST /nurse/checklists/templates/:id`, `POST /nurse/checklists/templates/:id/publish`, `POST /nurse/checklists/runs`, `GET /nurse/patients/:patientId/checklists`, `POST /nurse/mar/orders/:id/photo`, `GET /nurse/mar/orders/:id/photo`, `GET /nurse/agency/timesheet`, `POST /nurse/visits/:appointmentId/photos`, `GET /nurse/visits/:appointmentId/photos`, `GET /nurse/visits/:appointmentId/photos/:photoId`, `GET /nurse/route-plan`, `POST /nurse/instalments`, `POST /nurse/instalments/:id/payments`, `GET /nurse/instalments/due`, `GET /nurse/followups/due`, `POST /nurse/visits/:appointmentId/feedback`, `GET /nurse/feedback/summary`, `POST /nurse/feedback/:id/ticket`, `GET /nurse/credentials/alerts`, `POST /nurse/data-requests`, `POST /nurse/data-requests/:id/move`, `GET /nurse/data-requests`, `GET /nurse/analytics`, `POST /nurse/inventory/items`, `POST /nurse/inventory/receive`, `POST /nurse/inventory/consume`, `GET /nurse/inventory`, `POST /nurse/equipment`, `POST /nurse/equipment/:id/events`, `GET /nurse/equipment`, `GET /nurse/appointments/:appointmentId/checkin-link`

**`PublicCheckinController` — `apps/api/src/nurse/nurse-wc.controller.ts` — 1 routes**

`POST /public/checkin/:token`

**`NurseWorkforceController` — `apps/api/src/nurse/nurse-workforce.controller.ts` — 2 routes**

`GET /nurse/workforce/visits/:visitId/replacements`, `GET /nurse/workforce/payroll-draft`

**`VerticalV1Controller` — `apps/api/src/nurse/vertical-v1.controller.ts` — 14 routes**

`GET /vertical/v1/providers`, `GET /vertical/v1/services`, `GET /vertical/v1/slots`, `GET /vertical/v1/patients/:patientRef/forms-due`, `GET /vertical/v1/patients/:patientRef/plans`, `GET /vertical/v1/patients/:patientRef/programmes`, `POST /vertical/v1/programmes/:programmeRef/adherence`, `GET /vertical/v1/patients/:patientRef/family-view`, `POST /vertical/v1/holds`, `POST /vertical/v1/holds/:holdId/confirm`, `GET /vertical/v1/forms/templates/:templateRef`, `POST /vertical/v1/forms/templates/:templateRef/submissions`, `POST /vertical/v1/surveys/:surveyRef/responses`, `POST /vertical/v1/plans/:planRef/acceptance`

**`VisitPlansController` — `apps/api/src/nurse/visit-plans.controller.ts` — 8 routes**

`POST /visit-plans/availability`, `POST /visit-plans`, `GET /visit-plans/:id`, `POST /visit-plans/:id/cancel-renewal`, `POST /visit-plans/:id/pause`, `POST /visit-plans/:id/resume`, `POST /visit-plans/:id/pin`, `POST /visit-plans/:id/extend`

**`PhysioWcController` — `apps/api/src/clinical/physio-wc.controller.ts` — 26 routes**

`GET /clinical/physio/wc/workspace`, `GET /clinical/physio/wc/patients/:patientId/episodes`, `GET /clinical/physio/wc/plans/:planId`, `PUT /clinical/physio/wc/assessments/:id/body-chart`, `GET /clinical/physio/wc/outcomes/instruments`, `POST /clinical/physio/wc/outcomes`, `POST /clinical/physio/wc/outcomes/invites`, `GET /clinical/physio/wc/patients/:patientId/outcomes`, `GET /clinical/physio/wc/exercises`, `POST /clinical/physio/wc/exercises`, `PUT /clinical/physio/wc/exercises/:id`, `POST /clinical/physio/wc/exercises/:id/media`, `GET /clinical/physio/wc/media`, `PUT /clinical/physio/wc/plans/:planId/home-programme`, `GET /clinical/physio/wc/plans/:planId/adherence`, `POST /clinical/physio/wc/groups`, `GET /clinical/physio/wc/groups`, `POST /clinical/physio/wc/groups/:id/seats`, `POST /clinical/physio/wc/groups/:id/seats/cancel`, `POST /clinical/physio/wc/groups/:id/attendance`, `POST /clinical/physio/wc/plans/:planId/authorisations`, `POST /clinical/physio/wc/authorisations/:id/revoke`, `POST /clinical/physio/wc/referrals/:referralId/referrer-links`, `POST /clinical/physio/wc/referrer-links/:linkId/revoke`, `GET /clinical/physio/wc/plans/:planId/discharge-letter`, `GET /clinical/physio/wc/plans/:planId/discharge-letter.pdf`

**`PhysioWcPublicController` — `apps/api/src/clinical/physio-wc.controller.ts` — 6 routes**

`GET /public/physio/outcome/:token`, `POST /public/physio/outcome/:token`, `GET /public/physio/referrer/:token`, `GET /public/physio/hep/:token/today`, `POST /public/physio/hep/:token/done`, `GET /public/physio/hep/:token/media`

**`PhysioController` — `apps/api/src/clinical/physio.controller.ts` — 10 routes**

`POST /clinical/physio/referrals`, `POST /clinical/physio/assessments`, `POST /clinical/physio/plans`, `GET /clinical/physio/patients/:patientId/plans`, `GET /clinical/physio/plans/:id`, `POST /clinical/physio/plans/:id/progress-notes`, `POST /clinical/physio/plans/:id/discharge`, `PUT /clinical/physio/plans/:id/home-programme`, `POST /clinical/physio/plans/:id/home-programme/share`, `GET /clinical/physio/patients/:patientId/outcome-trend`

**`PhysioPublicController` — `apps/api/src/clinical/physio.controller.ts` — 1 routes**

`GET /public/physio/hep/:token`


> **Shared-route caveat:** `ClinicWcController` (22), `PublicFormsController` (2), `ClinicInsuranceV2Controller` (9) live in `apps/api/src/nurse/` but serve general Clinic rows (FC-WC/CM06); NURSE edition is refused in the insurance services. They stay in Clinic. `/nurse/...` routes are Clinic internal nursing (preserve). `/vertical/v1/*` (14) and the three `/marketplace/v1/*` routes hosted in `marketplace.controller.ts` are Kiorly integration surfaces (keep bridge, not product-repo code).

## 5. Data / model inventory — 84 touched Prisma models (single schema `apps/api/prisma/schema.prisma`)

- **No table was changed, created or migrated.** Schema has 398 models / 304 migrations; **none** of the 84 touched models carries a legacy-brand `@@map` name (18 such maps exist on unrelated models).
- **Clusters:** physio-domain **14**, nursing-domain **22**, shared Clinic core/home-visits/quality/insurance/billing **48**.
- **Dependency class:** a model is `depends marketplace` only when the table is an integration-dedicated Kiorly table (11); shared core tables are `independent` even where they have marketplace-consumed fields (e.g. `Appointment.bookingSource`, `DoctorOrder.externalRef`, `CarePlan.requestRef`) — those fields are flagged in notes. **0** tables are owned by or depend on Kiorly Provider Services.
- **Raw SQL / lock surface:** `FOR UPDATE` on `ClinicalIncident`, `DoctorOrder`, `VisitRecord` (×2 paths), `ClinicFormTemplate`, `InsurancePreauthorisation`, `InstalmentPlan`, `VisitSurvey`, `PatientDataRequest`, `GroupSession` (×2); `pg_advisory_xact_lock` keys `mar:`, `appt-book:`, `form:`, `inv:` (`medication-administration`, `shift-overlap.contract`, `shift.service`, `wc-forms`, `wc-ops-rows`). Any future split must preserve these locks or replace them with keyed provider commands; a Prisma transaction cannot span two DBs (plan §2 DEFECT-02/03).
- **Single write owner today:** the Clinic schema (one DB). Many nursing/physio tables FK to shared `Tenant`, `Patient`, `User`; splitting a product repo would need cross-service ownership for those parents — not designed here.

### 5.1 Physio-domain models (14) — owner candidate Kiorly Physio after go; **preserve in Clinic now**

| # | Model (table) | `schema.prisma` line | Nurse files | Physio files | Class | Owner candidate | Preserve / move note |
|---|---|---|---:|---:|---|---|---|
| 1 | `ExerciseLibraryItem` | L8125 | 0 | 1 | independent | Kiorly Physio (future) | Move candidate for Kiorly Physio only after V20 done + coordinator assignment; preserve in Clinic now (pack_physio). |
| 2 | `GroupSession` | L8165 | 0 | 1 | independent | Kiorly Physio (future) | Physio candidate (T05) but clinic.group_sessions is a general-clinic module (FC-WC) — owner may be Clinic shared, not Physio-only. |
| 3 | `GroupSessionSeat` | L8184 | 1 | 1 | independent | Kiorly Physio (future) | Physio candidate (T05) shared with general-clinic group sessions. |
| 4 | `HepAdherenceLog` | L8147 | 1 | 1 | independent | Kiorly Physio (future) | Physio candidate; written from /vertical/v1 exercise ticks and public HEP pages. |
| 5 | `PhysioAssessment` | L5783 | 0 | 2 | independent | Kiorly Physio (future) | Move candidate for Kiorly Physio only after V20 done + coordinator assignment; preserve in Clinic now (pack_physio). |
| 6 | `PhysioAuthorisation` | L8202 | 0 | 1 | independent | Kiorly Physio (future) | Move candidate for Kiorly Physio only after V20 done + coordinator assignment; preserve in Clinic now (pack_physio). |
| 7 | `PhysioHepLink` | L5873 | 0 | 2 | independent | Kiorly Physio (future) | Move candidate for Kiorly Physio only after V20 done + coordinator assignment; preserve in Clinic now (pack_physio). |
| 8 | `PhysioOutcomeInvite` | L8109 | 1 | 1 | independent | Kiorly Physio (future) | Physio candidate; issued/read by /vertical/v1 (nurse/vertical-v1.service). |
| 9 | `PhysioOutcomeMeasure` | L5855 | 0 | 2 | independent | Kiorly Physio (future) | Move candidate for Kiorly Physio only after V20 done + coordinator assignment; preserve in Clinic now (pack_physio). |
| 10 | `PhysioOutcomeScore` | L8089 | 1 | 1 | independent | Kiorly Physio (future) | Physio candidate; also written from /vertical/v1 patient-submitted outcomes. |
| 11 | `PhysioProgressNote` | L5835 | 2 | 1 | independent | Kiorly Physio (future) | Physio candidate; also read by shared wc rows (S07 follow-ups, S09 analytics) — split shared reads before any move. |
| 12 | `PhysioReferral` | L5763 | 0 | 2 | independent | Kiorly Physio (future) | Move candidate for Kiorly Physio only after V20 done + coordinator assignment; preserve in Clinic now (pack_physio). |
| 13 | `PhysioTreatmentPlan` | L5805 | 3 | 2 | independent | Kiorly Physio (future) | Physio candidate; also read by shared wc rows (S07/S09) — split shared reads before any move. |
| 14 | `ReferrerLink` | L8460 | 0 | 1 | independent | Kiorly Physio (future) | Move candidate for Kiorly Physio only after V20 done + coordinator assignment; preserve in Clinic now (pack_physio). |


### 5.2 Nursing-domain models (22) — Preserve in Clinic; not V21 move candidates

| # | Model (table) | `schema.prisma` line | Nurse files | Physio files | Class | Owner candidate | Preserve / move note |
|---|---|---|---:|---:|---|---|---|
| 1 | `CarePlan` | L6149 | 4 | 0 | independent | Clinic | Clinic internal nursing; requestRef links Kiorly care-plan requests (idempotent). Preserve. |
| 2 | `CarePlanRequest` | L6356 | 1 | 0 | depends marketplace | Clinic | Nursing-domain table but marketplace-dedicated (Kiorly request inbox) — preserve in Clinic; excluded from product-repo move while Clinic owns the Kiorly bridge. |
| 3 | `CarePlanVisit` | L6197 | 3 | 0 | independent | Clinic | Preserve in Clinic — Clinic internal nursing domain model (ADR-031); not a V21 move candidate. |
| 4 | `ClinicalIncident` | L5277 | 3 | 0 | independent | Clinic | Preserve in Clinic — Clinic internal nursing domain model (ADR-031); not a V21 move candidate. |
| 5 | `DoctorOrder` | L6272 | 2 | 0 | independent | Clinic | Clinic internal nursing; externalRef carries Kiorly MedicationOrderShared receipt. Preserve. |
| 6 | `LabSampleCollection` | L6389 | 1 | 0 | depends marketplace | Clinic | Nursing-domain table but Kiorly Lab integration — preserve in Clinic; excluded from move while Clinic owns the Kiorly bridge. |
| 7 | `LabSampleTube` | L6427 | 1 | 0 | depends marketplace | Clinic | Nursing-domain table but Kiorly Lab integration — preserve in Clinic. |
| 8 | `MedicationAdministration` | L6301 | 1 | 0 | independent | Clinic | Preserve in Clinic — Clinic internal nursing domain model (ADR-031); not a V21 move candidate. |
| 9 | `NurseChecklistTemplate` | L8220 | 1 | 0 | independent | Clinic | Preserve in Clinic — Clinic internal nursing domain model (ADR-031); not a V21 move candidate. |
| 10 | `NurseRosterProfile` | L6131 | 4 | 0 | independent | Clinic | Preserve in Clinic — Clinic internal nursing domain model (ADR-031); not a V21 move candidate. |
| 11 | `NursingAssessment` | L7898 | 2 | 0 | independent | Clinic | Preserve in Clinic — Clinic internal nursing domain model (ADR-031); not a V21 move candidate. |
| 12 | `NursingCareTask` | L7923 | 2 | 0 | independent | Clinic | Preserve in Clinic — Clinic internal nursing domain model (ADR-031); not a V21 move candidate. |
| 13 | `ProcedureChecklistRun` | L8064 | 1 | 0 | independent | Clinic | Preserve in Clinic — Clinic internal nursing domain model (ADR-031); not a V21 move candidate. |
| 14 | `ShiftBooking` | L6327 | 7 | 0 | independent | Clinic | Preserve in Clinic — Clinic internal nursing domain model (ADR-031); not a V21 move candidate. |
| 15 | `ShiftOffer` | L8042 | 1 | 0 | independent | Clinic | Preserve in Clinic — Clinic internal nursing domain model (ADR-031); not a V21 move candidate. |
| 16 | `VisitPhoto` | L8246 | 1 | 0 | independent | Clinic | Preserve in Clinic — Clinic internal nursing domain model (ADR-031); not a V21 move candidate. |
| 17 | `VisitRecord` | L6209 | 6 | 0 | independent | Clinic | Preserve in Clinic — Clinic internal nursing domain model (ADR-031); not a V21 move candidate. |
| 18 | `VisitRecordAmendment` | L7996 | 1 | 0 | independent | Clinic | Preserve in Clinic — Clinic internal nursing domain model (ADR-031); not a V21 move candidate. |
| 19 | `VisitVerification` | L8012 | 2 | 0 | independent | Clinic | Preserve in Clinic — Clinic internal nursing domain model (ADR-031); not a V21 move candidate. |
| 20 | `VitalsObservation` | L6243 | 1 | 0 | independent | Clinic | Preserve in Clinic — Clinic internal nursing domain model (ADR-031); not a V21 move candidate. |
| 21 | `Wound` | L7947 | 1 | 0 | independent | Clinic | Preserve in Clinic — Clinic internal nursing domain model (ADR-031); not a V21 move candidate. |
| 22 | `WoundMeasurement` | L7968 | 1 | 0 | independent | Clinic | Preserve in Clinic — Clinic internal nursing domain model (ADR-031); not a V21 move candidate. |


### 5.3 Shared Clinic models touched (48) — Preserve; not move candidates

| # | Model (table) | `schema.prisma` line | Nurse files | Physio files | Class | Owner candidate | Preserve / move note |
|---|---|---|---:|---:|---|---|---|
| 1 | `Appointment` | L3108 | 13 | 0 | independent | Clinic | Preserve in Clinic — shared Clinic core/home-visits/billing/quality/insurance model; used by Clinic-wide modules; not a move candidate. |
| 2 | `AppointmentType` | L3806 | 4 | 0 | independent | Clinic | Preserve in Clinic — shared Clinic core/home-visits/billing/quality/insurance model; used by Clinic-wide modules; not a move candidate. |
| 3 | `AuditLog` | L3378 | 1 | 0 | independent | Clinic | Preserve in Clinic — shared Clinic core/home-visits/billing/quality/insurance model; used by Clinic-wide modules; not a move candidate. |
| 4 | `BillingPaymentAllocation` | L4363 | 1 | 0 | independent | Clinic | Preserve in Clinic — shared Clinic core/home-visits/billing/quality/insurance model; used by Clinic-wide modules; not a move candidate. |
| 5 | `ClaimDenialWork` | L8776 | 1 | 0 | independent | Clinic | Preserve in Clinic — shared Clinic core/home-visits/billing/quality/insurance model; used by Clinic-wide modules; not a move candidate. |
| 6 | `ClaimLine` | L4167 | 2 | 0 | independent | Clinic | Preserve in Clinic — shared Clinic core/home-visits/billing/quality/insurance model; used by Clinic-wide modules; not a move candidate. |
| 7 | `Clinic` | L1933 | 6 | 2 | independent | Clinic | Preserve in Clinic — shared Clinic core/home-visits/billing/quality/insurance model; used by Clinic-wide modules; not a move candidate. |
| 8 | `ClinicFormLink` | L8576 | 1 | 0 | independent | Clinic | Preserve in Clinic — shared Clinic core/home-visits/billing/quality/insurance model; used by Clinic-wide modules; not a move candidate. |
| 9 | `ClinicFormSubmission` | L8548 | 1 | 0 | independent | Clinic | Preserve in Clinic — shared Clinic core/home-visits/billing/quality/insurance model; used by Clinic-wide modules; not a move candidate. |
| 10 | `ClinicFormTemplate` | L8520 | 1 | 0 | independent | Clinic | Preserve in Clinic — shared Clinic core/home-visits/billing/quality/insurance model; used by Clinic-wide modules; not a move candidate. |
| 11 | `ClinicalOrder` | L2493 | 1 | 0 | independent | Clinic | Preserve in Clinic — shared Clinic core/home-visits/billing/quality/insurance model; used by Clinic-wide modules; not a move candidate. |
| 12 | `ClinicianAvailabilityTemplate` | L3856 | 2 | 0 | independent | Clinic | Preserve in Clinic — shared Clinic core/home-visits/billing/quality/insurance model; used by Clinic-wide modules; not a move candidate. |
| 13 | `ClinicianHomeSettings` | L6019 | 5 | 0 | independent | Clinic | Preserve in Clinic — shared Clinic core/home-visits/billing/quality/insurance model; used by Clinic-wide modules; not a move candidate. |
| 14 | `ClinicianVerification` | L1794 | 4 | 0 | independent | Clinic | Preserve in Clinic — shared Clinic core/home-visits/billing/quality/insurance model; used by Clinic-wide modules; not a move candidate. |
| 15 | `ContractServicePrice` | L4317 | 2 | 0 | independent | Clinic | Preserve in Clinic — shared Clinic core/home-visits/billing/quality/insurance model; used by Clinic-wide modules; not a move candidate. |
| 16 | `DrugProduct` | L2281 | 1 | 0 | independent | Clinic | Preserve in Clinic — shared Clinic core/home-visits/billing/quality/insurance model; used by Clinic-wide modules; not a move candidate. |
| 17 | `Encounter` | L2411 | 1 | 0 | independent | Clinic | Preserve in Clinic — shared Clinic core/home-visits/billing/quality/insurance model; used by Clinic-wide modules; not a move candidate. |
| 18 | `Equipment` | L8441 | 1 | 0 | independent | Clinic | Preserve in Clinic — shared Clinic core/home-visits/billing/quality/insurance model; used by Clinic-wide modules; not a move candidate. |
| 19 | `HomeSafetyAlert` | L6106 | 2 | 0 | independent | Clinic | Preserve in Clinic — shared Clinic core/home-visits/billing/quality/insurance model; used by Clinic-wide modules; not a move candidate. |
| 20 | `HomeVisit` | L6040 | 6 | 0 | independent | Clinic | Preserve in Clinic — shared Clinic core/home-visits/billing/quality/insurance model; used by Clinic-wide modules; not a move candidate. |
| 21 | `InstalmentPlan` | L8328 | 1 | 0 | independent | Clinic | Preserve in Clinic — shared Clinic core/home-visits/billing/quality/insurance model; used by Clinic-wide modules; not a move candidate. |
| 22 | `InsuranceEligibilityCheck` | L8474 | 2 | 0 | independent | Clinic | Preserve in Clinic — shared Clinic core/home-visits/billing/quality/insurance model; used by Clinic-wide modules; not a move candidate. |
| 23 | `InsurancePreauthorisation` | L8496 | 1 | 0 | independent | Clinic | Preserve in Clinic — shared Clinic core/home-visits/billing/quality/insurance model; used by Clinic-wide modules; not a move candidate. |
| 24 | `Invoice` | L3302 | 2 | 0 | independent | Clinic | Preserve in Clinic — shared Clinic core/home-visits/billing/quality/insurance model; used by Clinic-wide modules; not a move candidate. |
| 25 | `MessagingConsent` | L4923 | 2 | 0 | independent | Clinic | Preserve in Clinic — shared Clinic core/home-visits/billing/quality/insurance model; used by Clinic-wide modules; not a move candidate. |
| 26 | `Patient` | L2074 | 14 | 2 | independent | Clinic | Preserve in Clinic — shared Clinic core/home-visits/billing/quality/insurance model; used by Clinic-wide modules; not a move candidate. |
| 27 | `PatientDataRequest` | L8372 | 1 | 0 | independent | Clinic | Preserve in Clinic — shared Clinic core/home-visits/billing/quality/insurance model; used by Clinic-wide modules; not a move candidate. |
| 28 | `PatientExternalRef` | L7449 | 1 | 0 | depends marketplace | Clinic | Preserve in Clinic; integration-dedicated shared table (Kiorly Passport pseudonym refs (system kiorly-passport)); not a move candidate. |
| 29 | `PatientFamilyLink` | L3706 | 2 | 0 | independent | Clinic | Preserve in Clinic — shared Clinic core/home-visits/billing/quality/insurance model; used by Clinic-wide modules; not a move candidate. |
| 30 | `PatientInsuranceMembership` | L8684 | 1 | 0 | independent | Clinic | Preserve in Clinic — shared Clinic core/home-visits/billing/quality/insurance model; used by Clinic-wide modules; not a move candidate. |
| 31 | `PatientRecordShareConsent` | L4871 | 1 | 0 | depends marketplace | Clinic | Preserve in Clinic; integration-dedicated shared table (Kiorly patient-app/vault record-share consent (KX-11)); not a move candidate. |
| 32 | `PatientServicePackage` | L4419 | 0 | 1 | independent | Clinic | Shared Clinic package/billing core (MN01), used by physio.service and specialty-packs — preserve, not a move candidate. |
| 33 | `PayerCompany` | L4099 | 2 | 0 | independent | Clinic | Preserve in Clinic — shared Clinic core/home-visits/billing/quality/insurance model; used by Clinic-wide modules; not a move candidate. |
| 34 | `PayerPlan` | L8731 | 1 | 0 | independent | Clinic | Preserve in Clinic — shared Clinic core/home-visits/billing/quality/insurance model; used by Clinic-wide modules; not a move candidate. |
| 35 | `PayerPlanServicePrice` | L8756 | 1 | 0 | independent | Clinic | Preserve in Clinic — shared Clinic core/home-visits/billing/quality/insurance model; used by Clinic-wide modules; not a move candidate. |
| 36 | `ProfessionalRegistration` | L1841 | 1 | 0 | independent | Clinic | Preserve in Clinic — shared Clinic core/home-visits/billing/quality/insurance model; used by Clinic-wide modules; not a move candidate. |
| 37 | `ServiceCatalogItem` | L4062 | 2 | 0 | independent | Clinic | Preserve in Clinic — shared Clinic core/home-visits/billing/quality/insurance model; used by Clinic-wide modules; not a move candidate. |
| 38 | `SlotHold` | L3595 | 1 | 0 | depends marketplace | Clinic | Preserve in Clinic; integration-dedicated shared table (Kiorly/marketplace slot holds (SlotHoldService; PlatformIntegrationClient)); not a move candidate. |
| 39 | `StockItem` | L8392 | 1 | 0 | independent | Clinic | Preserve in Clinic — shared Clinic core/home-visits/billing/quality/insurance model; used by Clinic-wide modules; not a move candidate. |
| 40 | `StockMovement` | L8422 | 1 | 0 | independent | Clinic | Preserve in Clinic — shared Clinic core/home-visits/billing/quality/insurance model; used by Clinic-wide modules; not a move candidate. |
| 41 | `Tenant` | L1310 | 14 | 2 | independent | Clinic | Preserve in Clinic — shared Clinic core/home-visits/billing/quality/insurance model; used by Clinic-wide modules; not a move candidate. |
| 42 | `TenantEntitlementOverride` | L1146 | 1 | 0 | independent | Clinic | Preserve in Clinic — shared Clinic core/home-visits/billing/quality/insurance model; used by Clinic-wide modules; not a move candidate. |
| 43 | `User` | L1686 | 12 | 1 | independent | Clinic | Preserve in Clinic — shared Clinic core/home-visits/billing/quality/insurance model; used by Clinic-wide modules; not a move candidate. |
| 44 | `VerticalFormSubmission` | L8292 | 1 | 0 | depends marketplace | Clinic | Preserve in Clinic; integration-dedicated shared table (S03 Kiorly patient-app form submissions (/vertical/v1)); not a move candidate. |
| 45 | `VerticalHold` | L8270 | 1 | 0 | depends marketplace | Clinic | Preserve in Clinic; integration-dedicated shared table (S01 Kiorly patient-app booking hold (/vertical/v1)); not a move candidate. |
| 46 | `VerticalPlanAcceptance` | L8309 | 1 | 0 | depends marketplace | Clinic | Preserve in Clinic; integration-dedicated shared table (S16 Kiorly patient-app plan acceptance (/vertical/v1)); not a move candidate. |
| 47 | `VisitFeedback` | L8347 | 1 | 0 | depends marketplace | Clinic | Preserve in Clinic; integration-dedicated shared table (Kiorly-survey-sourced feedback rows (source KIORLY_SURVEY)); not a move candidate. |
| 48 | `VisitSurvey` | L8592 | 1 | 0 | depends marketplace | Clinic | Preserve in Clinic; integration-dedicated shared table (Kiorly survey link (sv1; /vertical/v1/surveys/:ref/responses)); not a move candidate. |


## 6. Dependency edges to marketplace / provider — counts and named edges

### 6.1 Code imports (static, non-test source)

| Edge | Statements | Files | Named targets / detail |
|---|---:|---:|---|
| Nurse → marketplace/kiorly modules | **13** | **5** | `kiorly/attribution-evidence.service`, `kiorly/commission-statement-signing.contract`, `marketplace/kiorly-connect.service`, `marketplace/marketplace-auth.guard.contract`, `marketplace/marketplace-booking.service`, `marketplace/marketplace-client.decorator.contract`, `marketplace/marketplace-patient-intake.service`, `marketplace/platform-integration-client.service`, `marketplace/record-share.service`, `marketplace/slot-hold.service` |
| Physio → marketplace/kiorly modules | **0** | 0 | none |
| Nurse → physio files | **2** | 1 | `nurse/vertical-v1.service.ts` → `clinical/physio-pack.contract`, `clinical/physio-wc.service` |
| External → nurse modules (inbound/reverse) | **19** | **12** | `app.module.ts`, `appointments/appointments.service.ts`, `auth/kiorly-oidc.controller.ts`, `common/vertical-events.ts`, `marketplace/marketplace-booking.service.ts`, `marketplace/marketplace.controller.ts`, `marketplace/marketplace.module.ts`, `messaging/public-appointment-reschedule.controller.ts`, `mobile/mobile.module.ts`, `mobile/mobile.service.ts`, `scheduling/scheduling.service.ts`, `signup/signup-provision.service.ts` |
| External → physio files (inbound/reverse) | **6** | **2** | `clinical/clinical.module.ts`, `nurse/vertical-v1.service.ts` (clinical.module 4, nurse/vertical-v1.service 2) |
| `@kiorly/*` package imports — nurse | 10 | 9 | `@kiorly/engines` 7, `@kiorly/contracts` 1, `@kiorly/vertical-framework` 1, `@kiorly/field-visit` 1 (workspace package `packages/field-visit`) |
| `@kiorly/*` package imports — physio | 1 | 1 | `@kiorly/engines` (`pdfDocument`) |

**Files importing marketplace/kiorly (5 nurse files):** `care-plan-request.service.ts` (`marketplace-patient-intake.service`), `lab-sample.service.ts` (`record-share.service`), `nurse.module.ts` (2 marketplace services), `vertical-v1.controller.ts` (3 marketplace guards/contracts), `vertical-v1.service.ts` (4 marketplace + 2 kiorly modules). **Physio: none.**

**Reverse coupling that matters (Clinic marketplace integration depends on nurse code):** `marketplace.module.ts` imports/registers `NurseModule`, `VerticalV1Controller` (via `.contract`), `VerticalV1Service`, `WcSharedRowsService`; `marketplace.controller.ts` calls `CarePlanRequestService`, `LabSampleService`, `VisitPlanService`; `common/vertical-events.ts` imports `wcProduct` from `nurse/wc-shared-rows.service`; `mobile`, `signup`, `auth`, `appointments`, `scheduling`, `messaging` import nurse contracts/helpers. **Nurse code is not an isolated pod to lift out; the Clinic/marketplace integration is the reverse dependency.**

### 6.2 Table edges

- **11 marketplace-dedicated tables** touched by nurse/physio source: `CarePlanRequest`, `LabSampleCollection`, `LabSampleTube`, `PatientExternalRef`, `PatientRecordShareConsent`, `SlotHold`, `VerticalFormSubmission`, `VerticalHold`, `VerticalPlanAcceptance`, `VisitFeedback`, `VisitSurvey`.
- **84 models** total touched; the remaining 73 are clinic-local/shared-core (independent) per §5.
- **0 tables owned by / depending on Kiorly Provider Services.**

### 6.3 Flag edges

- **44 domain-scoped flags:** 26 `nurse.*` (product `kiorly-nurse`, edition NURSE) + 18 `clinic.physio_*` (pack_physio scope). (The flag inventory has 19 `.physio`-matching rows because it also includes `clinic.profession.physiotherapy`; that is a Clinic profession flag, listed with the adjacent flags below.) **Launch-locked: 7** — `nurse.care_plans` (GKN1), `nurse.mar` (GKN1), `nurse.replacement_suggestions` (V5.1 NEEDS_HUMAN), `nurse.payroll_draft` (V5.1 NEEDS_HUMAN), `nurse.individual_kiorly_listing` (GKN2), `nurse.dictation` (AI clinical decision), `clinic.physio_dictation` (AI clinical decision). Code defaults are `OFF_UNTIL_GATE` for these; other domain flags are Module/Commercial/Integration default ON per `_docs/flags/FLAG_INVENTORY.json` (code defaults only; live states UNVERIFIED).
- **15 shared/adjacent flags** listed in §6.4; also `clinic.profession.physiotherapy` (Module, ON, gates physio sign-up in `clinician-verification.service.ts`), `clinic.agency_requests` (launch-locked; agency nursing-visit requests — owned by agency-requests module, not referenced by nurse source) and `whatsapp_reminders` (external parent of `nurse.family_updates`).
- **Which files reference flags:** see the edge column in §3; the complete domain + shared flag list with class/gate/scope follows in §6.4.

### 6.4 Flag catalogue — domain (44) and shared/adjacent (15)

| # | Flag key | Class | Launch-locked / gate (code default) | Scope | Used by / note |
|---|---|---|---|---|---|
| 1 | `clinic.physio_analytics` | Module | no (ON) | pack_physio | `wc-ops-rows.service.ts` |
| 2 | `clinic.physio_credential_alerts` | Module | no (ON) | pack_physio | `wc-shared-rows.service.ts` |
| 3 | `clinic.physio_data_requests` | Module | no (ON) | pack_physio | `wc-shared-rows.service.ts` |
| 4 | `clinic.physio_dictation` | Launch-locked | **YES** — Clinical AI decision (dictation, S22; AI-CLINICAL) (OFF_UNTIL_GATE) | pack_physio | — |
| 5 | `clinic.physio_digital_forms` | Module | no (ON) | pack_physio | `vertical-v1.service.ts`, `wc-forms.service.ts` |
| 6 | `clinic.physio_equipment` | Module | no (ON) | pack_physio | `wc-ops-rows.service.ts` |
| 7 | `clinic.physio_feedback` | Module | no (ON) | pack_physio | `wc-shared-rows.service.ts` |
| 8 | `clinic.physio_followup_reminders` | Module | no (ON) | pack_physio | `wc-shared-rows.service.ts` |
| 9 | `clinic.physio_hep_app` | Module | no (ON) | pack_physio | `vertical-v1.service.ts`, `physio-wc.service.ts` |
| 10 | `clinic.physio_instalments` | Module | no (ON) | pack_physio | `wc-shared-rows.service.ts` |
| 11 | `clinic.physio_insurance` | Module | no (ON) | pack_physio | `physio-wc.service.ts` |
| 12 | `clinic.physio_inventory` | Module | no (ON) | pack_physio | `wc-ops-rows.service.ts` |
| 13 | `clinic.physio_online_booking` | Module | no (ON) | pack_physio | `vertical-v1.service.ts` |
| 14 | `clinic.physio_outcomes` | Module | no (ON) | pack_physio | `physio-wc.service.ts` |
| 15 | `clinic.physio_referrer_portal` | Module | no (ON) | pack_physio | `physio-wc.service.ts` |
| 16 | `clinic.physio_self_checkin` | Module | no (ON) | pack_physio | `wc-ops-rows.service.ts` |
| 17 | `clinic.physio_telehealth` | Module | no (ON) | pack_physio | — |
| 18 | `clinic.physio_waitlist` | Module | no (ON) | pack_physio | — |
| 19 | `nurse.analytics` | Module | no (ON) | NURSE edition | `wc-ops-rows.service.ts` |
| 20 | `nurse.assessments` | Module | no (ON) | NURSE edition | `assessments.service.ts` |
| 21 | `nurse.care_plans` | Launch-locked | **YES** — GKN1 (OFF_UNTIL_GATE) | NURSE edition | `care-plan-request.service.ts`, `care-plan.service.ts`, `nurse-edition.service.ts`, `visit-plan.service.ts` |
| 22 | `nurse.credential_alerts` | Module | no (ON) | NURSE edition | `wc-shared-rows.service.ts` |
| 23 | `nurse.data_requests` | Module | no (ON) | NURSE edition | `wc-shared-rows.service.ts` |
| 24 | `nurse.dictation` | Launch-locked | **YES** — Clinical AI decision (dictation, S22; AI-CLINICAL) (OFF_UNTIL_GATE) | NURSE edition | — |
| 25 | `nurse.digital_forms` | Module | no (ON) | NURSE edition | `vertical-v1.service.ts`, `wc-forms.service.ts` |
| 26 | `nurse.edition` | Module | no (ON) | NURSE edition | `nurse-edition.service.ts` |
| 27 | `nurse.family_portal` | Module | no (ON) | NURSE edition | `vertical-v1.service.ts` |
| 28 | `nurse.family_updates` | Integration | no (ON) | NURSE edition | `family-update.service.ts`, `nurse-edition.service.ts` |
| 29 | `nurse.feedback` | Module | no (ON) | NURSE edition | `wc-shared-rows.service.ts` |
| 30 | `nurse.individual_kiorly_listing` | Launch-locked | **YES** — GKN2 (OFF_UNTIL_GATE) | NURSE edition | `nurse-edition.service.ts` |
| 31 | `nurse.individual_tenants` | Commercial | no (ON) | NURSE edition | `nurse-edition.service.ts` |
| 32 | `nurse.instalments` | Module | no (ON) | NURSE edition | `wc-shared-rows.service.ts` |
| 33 | `nurse.inventory` | Module | no (ON) | NURSE edition | `wc-ops-rows.service.ts` |
| 34 | `nurse.mar` | Launch-locked | **YES** — GKN1 (OFF_UNTIL_GATE) | NURSE edition | `nurse-edition.service.ts`, `nurse-mar.controller.ts`, `nurse-wc-should.service.ts` |
| 35 | `nurse.online_booking` | Module | no (ON) | NURSE edition | `vertical-v1.service.ts` |
| 36 | `nurse.payroll_draft` | Launch-locked | **YES** — V5.1 workforce: employer/accountant review; draft only, never pays or files payroll tax (NEEDS_HUMAN) (OFF_UNTIL_GATE) | NURSE edition | `nurse-workforce.controller.ts` |
| 37 | `nurse.private_duty_shifts` | Module | no (ON) | NURSE edition | `nurse-edition.service.ts`, `shift.service.ts` |
| 38 | `nurse.procedure_checklists` | Module | no (ON) | NURSE edition | `nurse-wc-should.service.ts` |
| 39 | `nurse.replacement_suggestions` | Launch-locked | **YES** — V5.1 workforce: clinical safety review of eligibility rules + nursing coordinator pilot (NEEDS_HUMAN) (OFF_UNTIL_GATE) | NURSE edition | `nurse-workforce.controller.ts` |
| 40 | `nurse.route_planning` | Module | no (ON) | NURSE edition | `nurse-wc-should.service.ts` |
| 41 | `nurse.shift_offers` | Module | no (ON) | NURSE edition | `nurse-wc-should.service.ts` |
| 42 | `nurse.telehealth` | Module | no (ON) | NURSE edition | — |
| 43 | `nurse.visit_verification` | Module | no (ON) | NURSE edition | `nurse-wc-should.service.ts` |
| 44 | `nurse.wound_care` | Module | no (ON) | NURSE edition | `wounds.service.ts` |
| 45 | `clinic.lab_order_handoff` | Module | no (ON) | shared Clinic/adjacent | Lab hand-off to Kiorly Lab; flag-gated new actions in lab-sample.service.ts (collection safety checks never flagged). |
| 46 | `clinic.home_visits` | Launch-locked | **YES** — GHV1 + GHV2 (OFF_UNTIL_GATE) | shared Clinic/adjacent | Shared Clinic/Nurse home-visits module (GHV1+GHV2 launch-locked). Read by nurse-edition context. |
| 47 | `clinic.home_route_view` | Module | no (ON) | shared Clinic/adjacent | Home-visits route view. Read by nurse-edition context. |
| 48 | `clinic.home_dispatch` | Module | no (ON) | shared Clinic/adjacent | Home-visits dispatch. Read by nurse-edition context. |
| 49 | `clinic.session_plans` | Launch-locked | **YES** — GKN1 (OFF_UNTIL_GATE) | shared Clinic/adjacent | Physiotherapy session plans (CLINIC edition) — paired with nurse.care_plans in visit-plan.service.ts; launch-locked GKN1. |
| 50 | `clinic.group_sessions` | Module | no (ON) | shared Clinic/adjacent | T05 group sessions — ON Module for every clinic since FC-WC (contracts 1.62.0); checked in physio-wc.service.ts. |
| 51 | `clinic.digital_forms` | Module | no (ON) | shared Clinic/adjacent | FC-WC S03 digital forms for every clinic; shared wc-forms.service.ts. |
| 52 | `clinic.insurance_claims` | Module | no (ON) | shared Clinic/adjacent | FC-WC S06 insurance for every clinic; shared wc-insurance.service.ts; NURSE edition refused. |
| 53 | `clinic.insurance_v2` | Launch-locked | **YES** — Founder-approved Clinic modification (CM list, 4 Dec 2026): OFF until enabled per organisation through a Kiorly snapshot with the gate recorded (OFF_UNTIL_GATE) | shared Clinic/adjacent | CM06 plan registry; launch-locked; shared clinic-insurance-v2.controller.ts/wc-insurance-v2.service.ts; NURSE refused. |
| 54 | `clinic.feedback` | Module | no (ON) | shared Clinic/adjacent | FC-WC S08 feedback for every clinic; shared wc-shared-rows.service.ts. |
| 55 | `clinic.credential_alerts` | Module | no (ON) | shared Clinic/adjacent | FC-WC S12 credential alerts; shared wc-shared-rows.service.ts. |
| 56 | `clinic.data_requests` | Module | no (ON) | shared Clinic/adjacent | FC-WC S19 data requests; shared wc-shared-rows.service.ts. |
| 57 | `clinic.vertical_events` | Launch-locked | **YES** — VE-WC: the wc-e2e suite proves the Kiorly consumers of the six vertical events (contracts 1.59.0) end to end, plus founder approval (OFF_UNTIL_GATE) | shared Clinic/adjacent | Contracts 1.64.0 one switch for Nurse/Physio vertical events to Kiorly; launch-locked VE-WC; used via common/vertical-events.ts. |
| 58 | `clinic.field_offline` | Module | no (ON) | shared Clinic/adjacent | Shared Nurse-edition/pack_physio org-scoped Module flag (contracts 1.56.0); registered, capability not built yet (pending per flag-enforcement). |
| 59 | `clinic.specialty_templates.physio` | key-pattern | **YES** — Specialty board sign-off (NH010); physio: GPR2 (OFF_UNTIL_GATE) | shared Clinic/adjacent | Key-pattern concrete instance of clinic.specialty_templates.<code>; launch-locked GPR2; read by physio.service.ts and physio-wc.service.ts (specialtyTemplateFlagKey). |


**Additional adjacent flags not in the 44+15 count:** `clinic.profession.physiotherapy` (Module ON; physiotherapy sign-up gate in `clinician-verification.service.ts`), `clinic.agency_requests` (Launch-locked; agency nursing-visit requests), `whatsapp_reminders` (parent of `nurse.family_updates`). Live flag states are **UNVERIFIED**; nothing was read from or written to the control plane.


### 6.5 Provider edges — 0 direct, with the distinction stated

- **0** nurse/physio API or web source files import or call **Kiorly Provider Services** (the separated `kiorly-provider-services` product repo). There is no `service-ports/`, `provider-client` or `SEPARATION_PORT_*` consumer in the Clinic API source; `provider-host/` is the Clinic's **own vendor adapter host** (`ClinicProviderHost`, families `malware|insurance|nid|push|maps`, default SIMULATED) and is not the provider product service.
- **Indirect exposure only:** `/vertical/v1` and `/marketplace/v1` are authenticated as Kiorly marketplace calls in-process today; the plan's provider-only route families (specialty catalogue, care types, provider sites, widget, onboarding, slots) and the routed two-service runtime are not referenced by nurse/physio source. After the split, any provider capability a future Nursing/Physio product needs must come through a **new signed port** (not built, not proposed as code here).
- `@kiorly/engines`, `@kiorly/contracts`, `@kiorly/vertical-framework`, `@kiorly/field-visit`, `@kiorly/platform` are **shared packages**, not the provider service. Their reuse classification is gap **T9**.

### 6.6 Edge count summary

| Edge kind | Marketplace | Provider |
|---|---:|---:|
| Outbound code imports from nurse+physio source | 13 statements (5 files) | 0 |
| Outbound code imports from nurse to physio | 2 statements (1 file) | — |
| Inbound imports from external/Clinic files | 19→nurse (12 files) + 6→physio (2 files) | 0 |
| Marketplace-dedicated tables read/written | 11 models | 0 |
| Domain flags governing code | 44 domain + 15 shared | 0 |
| Vertical-event emit call sites | 10 call lines in 5 files (`assessments`, `vertical-v1`, `wc-forms`, `wc-insurance`, `physio-wc`) — all behind launch-locked `clinic.vertical_events` | 0 |
| Provider-service imports / calls / tables | — | **0** |


## 7. Reusable-tooling gap list — mapped to V20.1 gates

**Rule:** this section only **lists gaps**; it builds nothing and changes no tool, flag, repo or code. "Existing" is what the cited docs in this worktree say (not re-verified live, other repos not inspected); "V21 gap" is what a future reusable-tooling row must deliver. Owners are the plan's row owners (DeepSeek / aa724 / ab6e41e2 / coordinator) as recommendations, not assignments.

| ID | Reusable-tooling need | Existing artefact (docs-derived status) | V21 gap (what is missing) | V20.1 gates | Suggested owner (plan) |
|---|---|---|---|---|---|
| **T1** | **Ownership-registry discovery for new product repos** — automatic discovery + deterministic reconciliation; generator/gate run in `npm run lint` | `kiorly-marketplace` #462 merged: `apps/api/boundaries/ownership-registry.json` + generator `apps/api/scripts/ownership-registry.mjs`, gate in `npm run lint`, 12 negative tests; denominator 121 dirs / 134 module roots / 1946 files / 590 models / 17 bridges per registry-landed mailbox (matrix shows 120/133/1943/590/17 — **docs disagree; unverified**). Provider entries pending. | Registry is marketplace-only; **no product-repo manifest schema or fixture** for a future Kiorly Nursing / Kiorly Physio tree; no automatic discovery over a separate repo; negative coverage missing for unclassified dir/model, duplicate owner, rename hides coverage, generated-vs-source mismatch (plan P6 row 2); **must not add production V21 entries or create a repo**; this inventory gives seed rows (68 API files, 84 models, 44+15 flags) without registering them. | **02, 09, 18, 19** | aa724 (P6 row 2) + coordinator; DeepSeek supplies manifest |
| **T2** | **Extraction manifest for Nursing / Physio candidates** | Provider `extraction-manifest.json` exists in an external tooling workspace (`scripts/provider-extraction/new-repo/extraction-manifest.json`, cited by `phase2-55-split-2026-12-21.md`); earlier coverage gap for 5 `provider-site-*` dirs showed manual manifests drift. | No V21 manifest: 68 API source files + 35 web files + 10 E2E files + 84 models + 59 flags + 215 routes with disposition **preserve / keep-bridge / product-candidate**; no mapping from this inventory (JSON) to registry entries; no generator that fails when manifest and source drift. | **02, 03, 17, 19** | DeepSeek (tooling) + coordinator; registry side aa724 |
| **T3** | **X1/X3/X5 cross-repo scanner reuse** | `cross-repo-check.mjs` + manifest (external workspace) scans marketplace/provider; published coverage denominators and calibration in `phase2-55-split` / `stage4-spec-triage`. | Scanner rules and manifest are provider-zone specific; **no scan of Clinic nursing/physio** (this task did static import/SQL/flag extraction only — not the scanner); no coverage denominator for a future product repo, no class A–J reconciliation for its findings; must not report a marketplace/provider scan as V21 evidence. | **03, 04, 17** | DeepSeek (P6 row 4 proves tooling on separated heads, dry-run only) |
| **T4** | **Stage-4 triage heuristic reuse for tests/specs** | Marketplace stage-4 spec triage: 613 specs scanned → 60 candidates (earlier 53), decisions `PROVIDER_REPO` / `FAKE_PROVIDER_STUB`; 77 specs parked in `apps/api/test-two-service/` per docs. | No triage of the **30 API nurse/physio test files** (27 nurse + 3 physio; 8 node + 22 integration) or **10 web E2E files** into preserve / product-repo spec / fake-provider stub; no classifier for Clinic clinical specs; no rule to avoid dropping valuable tests or adding heavy deps. | **03, 04, 05, 17** | DeepSeek + coordinator (tooling); test owners in P6 rows |
| **T5** | **No-copies duplicate-guard + tree-gate for future product repos** | Provider repo CI has duplicate-guard/tree-gate/no-copies (docs; provider CI green except no-copies until stage 4, matrix 21 Dec). | No duplicate-guard baseline or config for a Clinic→product extraction; no guard against copying the 8 physio files / 14 physio models or copying Clinic internal nursing into a new repo; no CI wiring in any future repo (no repo exists). | **05, 06, 16, 17** | ab6e41e2 (P6 row 3 playbook) + aa724 template |
| **T6** | **FakeProvider / two-service / separate-DB harness reuse** | Marketplace `apps/api/test-two-service/` + two-service CI shards; FakeProvider decision class from stage-4 triage; per plan §2 a Prisma transaction cannot span two DBs. | **Zero V21 harness.** All 30 nurse/physio API test files run against one Clinic app + DB today; no separate-DB fixture for a product repo, no signed port-client fakes for `/vertical/v1` (HMAC) or `/marketplace/v1`, no tenant/regional isolation run, no outage/failure-isolation run for a product service. Must not copy Clinic internal nursing into a fake product context. | **04, 06, 07, 13, 17** | DeepSeek (harness) + coordinator; P6 row 4 |
| **T7** | **Drill harness reuse (failure isolation)** | `platform/test/separation-drills/**` + `_docs/separation-drills/**` in `kiorly-workspace`; runner accepts PASS only from `REAL_TEST` evidence; G07/G08/G12/G13 definitions; ledger 21 Dec: G07 BLOCKED, G08/G12 NOT_STARTED, G13 BLOCKED. | No V21 drill scenarios or evidence contract: e.g. "future Kiorly Physio repo down while Clinic/marketplace keeps Clinic internal nursing and its own records", "Nurse integration endpoint outage returns honest unavailable state", "rollback with separate DB". Not authorised while V21 held. | **04, 12, 13, 14, 17** | DeepSeek + coordinator (drills); deploy agent for routing |
| **T8** | **Evidence ledger extension for V21 rows** | `_docs/launch-gates/v20-1-evidence-ledger.json` (schemaVersion 1, generated 2026-12-21T05:26Z; statuses NOT_STARTED → COMPLETE; G01–G20 workspace launch rows; launch manifest stays authority) + plan scoreboard. | No V21 ledger rows or schema for product-repo extraction evidence (SHA/PR/CI/timestamp/repo); no evidence-kind or stale-invalidation hook for V21; no denominators for the new programme; Phase 2 P6 rows are not machine-tracked. | **01, 19, 20, 21** | coordinator (ledger) + DeepSeek (row evidence) |
| **T9** | **Package entry-point map / selective consumption for Nursing & Physio reuse** | `@kiorly/platform` / `kiorly-backend-components` classification in progress (V20.1 §08, unresolved platform-vs-backend-components ADR); P6 row 6 planned (ab6e41e2). Current nurse/physio consumers: `@kiorly/engines` (8 statements across 8 files), `@kiorly/contracts` (1), `@kiorly/vertical-framework` (1), workspace `@kiorly/field-visit` (1); plus Clinic internals `clinical/instruments`, `clinical/clinical-media`, `feature-flags`, `messaging`, `storage`, `outbox`. | No class (library / contract / service / product-owned / dev-only / build config) + selective entry point + compatibility window per module used by nurse/physio; risk that `@kiorly/platform` becomes a shared monolith; no decision on `@kiorly/engines` (insurance/inventory/workforce/PDF/comms) reuse in a product repo. | **08, 09, 10, 17** | ab6e41e2 (P6 row 6) + coordinator |
| **T10** | **Repository onboarding template + automated fitness checks (CI-time only)** | Provider repo is the de-facto skeleton; P6 rows 3/5 planned (ab6e41e2 / aa724). | No reusable GitHub-Free repo template for a future Kiorly Nursing / Kiorly Physio repo; no onboarding fixture that passes the registry gate for a product-repo manifest **without registering a real repo**; no CI-time fitness checks (naming/no old brand, ownership, no-copies, ports, pinned refs, changelog). | **05, 09, 10, 18, 22** | ab6e41e2 + aa724 (P6 rows 5/3) |
| **T11** | **Port & contract list for future product repos (signed port clients)** | Provider split has `SEPARATION_PORT_<NAME>_REMOTE` env switches and signed ports (plan §2; docs only); `/vertical/v1` and `/marketplace/v1` use `MarketplaceAuthGuard` HMAC; `@kiorly/contracts` pins exist. | No inventory of the Clinic/marketplace data & services a future product repo would need: identity/patient refs (`Patient`, `PatientExternalRef`), scheduling (`Appointment`, `AppointmentType`, `SlotHold`), billing/packages (`Invoice`, `PatientServicePackage`), entitlements/flags, messaging/outbox, lab hand-off (`ClinicalOrder`, `LabSampleCollection`), storage, audit. No version-skew/outage contract tests, no bridge register (owner/reason/date/removal condition/expiry/monitoring/cleanup). Must not invent exports/ports now. | **05, 06, 07, 08, 10, 17** | ab6e41e2 (package map) + coordinator (ports) |
| **T12** | **Flag governance, catalogue ownership & parity for new product repos** | `_docs/flags/FLAG_INVENTORY.json` (163 rows; code defaults FIXTURE_TESTED, live UNVERIFIED); `feature-flag-keys.ts` + `flag-enforcement.ts`; `kiorly-flag-snapshot*.ts` signed snapshot + LKG cache consumer; `wc-org-scope.node.test.ts` (36 org-scoped flags at contracts 1.62.0 per docs — not re-run). | No per-product flag namespace/ownership rule or parity test for a future Kiorly Nursing/Physio repo; no product-side LKG/snapshot consumer fixture; **7 launch-locked domain flags + shared launch-locked flags** (`nurse.care_plans`, `nurse.mar`, `nurse.individual_kiorly_listing`, `nurse.replacement_suggestions`, `nurse.payroll_draft`, `nurse.dictation`, `clinic.physio_dictation`, `clinic.session_plans`, `clinic.insurance_v2`, `clinic.vertical_events`, `clinic.field_offline`, `clinic.specialty_templates.<code>`) must stay OFF/default and must not be reset or copied. | **02, 04, 15, 17** | coordinator + aa724 (flag ownership); DeepSeek (parity tests) |
| **T13** | **DB ownership & data-split tooling for candidate tables** | One Prisma schema/DB (398 models, 304 migrations); ownership registry has model entries; V20.1 §07 owner-write matrix/negative tests described, status pending in docs. | No per-entity write-owner matrix for the 84 touched models (14 physio-domain, 22 nursing-domain, 48 shared); no plan for FKs to shared parents (`Tenant`, `Patient`, `User`, `Appointment`, `Invoice`, `PatientServicePackage`); raw `FOR UPDATE`/advisory locks (see §5) break across DBs; no synthetic tenant+regional isolation harness for a split; no migration prefix ownership for new repos. | **02, 04, 06, 07, 17** | coordinator + DeepSeek |
| **T14** | **Perf/resource baseline + deploy/routing/rollback template for product services** | V20.1 §11 perf baselines owned by DeepSeek; Caddy split `KX_PROVIDER_SPLIT=on` for provider-only routes through `api.test.kiorly.com`; product hosts (dental/radiology etc.) exist. | No perf/resource baseline or budget for future Nursing/Physio endpoints; no separate DB/service deploy/rollback template, no route-family allocation for Kiorly Nursing / Kiorly Physio through `api.test.kiorly.com` (plan target, not built), no REAL_TEST evidence template for a product deploy; CI throughput unmeasured for a new repo. | **11, 12, 13, 16, 17** | deploy agent + coordinator; DeepSeek (perf) |
| **T15** | **Naming gates + old-brand guard for new repo/package/artefact names** | Clinic naming gates unchanged; 18 legacy-brand `@@map` names exist on unrelated models (none on the 84 candidates); V21 names must be Kiorly names only. | No naming checklist/template for a new product repo + packages (`Kiorly Nursing`, `Kiorly Physio`; no old-brand word; no competing `kiorly-nurse` package/repo name vs ADR-031); no CI step in any future repo; must not add naming exceptions. | **09, 18, 22** | coordinator + aa724 (onboarding template) |

### 7.1 Gate coverage — each V20.1 gate 01–22 mapped to at least one gap

| Gate | V20.1 requirement (short) | Gap IDs |
|---|---|---|
| **01** | Coordination, acknowledgements, no duplicate work | T8 |
| **02** | Canonical ownership registry: discovery + reconciliation + negative tests; generated-vs-source mismatch | T1, T2, T12, T13 |
| **03** | Recompute X1/X3/X5 on latest heads, full coverage, A–J classification, coverage denominator | T2, T3, T4 |
| **04** | Ten verification layers; no empty scan = pass; skipped ≠ passed | T3, T4, T6, T7, T12, T13 |
| **05** | Provider repo CI fully green incl. no-copies (fix ownership, don't delete valuable tests) | T4, T5, T6, T10, T11 |
| **06** | Complete Marketplace/Provider separation with bridge register (owner/reason/date/removal/expiry/monitoring/cleanup/tests) | T5, T6, T7, T11, T13 |
| **07** | DB ownership: one write owner per entity; negative tests; tenant + regional isolation on synthetic data | T6, T11, T13 |
| **08** | `@kiorly/platform` not a shared monolith; classify shared modules; selective entry points; ADR | T9, T11 |
| **09** | Repo model; one owner per component; no competing `@kiorly/platform` | T1, T9, T10, T15 |
| **10** | Independent versioning/upgrades on GitHub Free: pinned refs, changelogs, compatibility windows, prove rollback | T9, T10, T11 |
| **11** | Perf/resource baselines before/after, budgets, regression detection; no unproven claims | T14 |
| **12** | Independent Provider deploy on AWS TEST with runtime evidence (SHA, build id, image digest, timestamp, health, smoke, rollback); never production | T7, T14 |
| **13** | Failure isolation drills in TEST (bounded, no real patient data) | T6, T7, T14 |
| **14** | Drills G06–G13 business-level, no MFA bypass | T7 |
| **15** | Feature flags default enabled except gates; no flag reset by separation | T12 |
| **16** | CI/CD throughput on GitHub Free with safe cancellation; never weaken gates; provider repo stays public | T5, T14 |
| **17** | V21 (Nursing/Physio) only after V20 done; **build reusable extraction tooling now** | T1–T14 |
| **18** | Repository onboarding template + automated fitness checks, CI-time enforcement only | T1, T10, T15 |
| **19** | Reconcile launch manifests/ledgers; statuses; evidence with SHA/PR/CI/timestamp; invalidate stale evidence | T1, T2, T8 |
| **20** | Final acceptance checklist (39 items) — nothing COMPLETE without evidence | T8 |
| **21** | Founder report (21 sections, explicit denominators, PASS/FAIL/BLOCKED/CONDITIONAL) | T8 |
| **22** | Authority: implement, PR, merge, deploy TEST; never production, no purchases/paid GitHub, no fabricated evidence, no secrets | T10, T15 |

**Not tooling gaps but binding:** V21 code/repo/schema/infra/deploy rows (plan P6 rows 7–8) remain **BLOCKED**; the private directive is not in the repo; nothing in this inventory authorises a repo, flag, migration or extraction. Full P6 row mapping lives in `phase2-plan-2026-12-21.md` §9 (rows 1–8; this file covers row 1 only).

## 8. Findings, risks and decisions needed before any future go

| # | Finding (static, at head) | Why it matters for V21 | Status / next step |
|---|---|---|---|
| R1 | **Nursing is published as an edition, not a product**: `Docs/NURSE_EDITION.md` (ADR-031/KX-23): one codebase/DB/API/connector; "Never a `kiorly-nurse` repo"; `nurse-edition.ts`: edition never changes data model or API. | An independent Kiorly Nursing repo would contradict a standing product decision unless founder/coordinator supersedes it. | **Decision needed** (coordinator/founder); this inventory proposes no move. |
| R2 | **Physio is published as a Clinic pack**: `feature-flag-keys.ts` "Physio stays a Clinic pack (founder, 4 Dec 2026)"; `Docs/WC_NURSE_PHYSIO_WAVE2.md` says the workspace stays `pack_physio`-only; general clinics now get T05 group sessions via `clinic.group_sessions`. | Future Kiorly Physio extraction needs explicit supersession and a decision on T05 general-clinic rows + shared UI/engines. | **Decision needed**; candidates marked "after go only". |
| R3 | **Mixed/shared files dominate the boundaries**: `wc-shared-rows.service.ts` (12 flags, Nurse+Physio+Clinic), `wc-ops-rows.service.ts` (6), `wc-forms.service.ts`, `wc-insurance*.service.ts`, `vertical-v1.service.ts` (serves NURSE + PHYSIO), `clinical/physio-wc.service.ts` (T05 general clinic). | Lifting by directory would drag Clinic general-clinic rows or break them. No clean directory-level extraction boundary exists. | Preserve; any future go must split by module/function with coordinator design (rows 2/5/6 tooling only). |
| R4 | **Reverse dependency marketplace/Clinic → nurse**: `marketplace.module.ts` registers `VerticalV1Controller`/`VerticalV1Service`/`NurseModule`/`WcSharedRowsService`; `marketplace.controller.ts` hosts 3 Kiorly routes calling nurse services; `common/vertical-events.ts` imports `wcProduct`; `mobile`, `signup`, `auth`, `appointments`, `scheduling`, `messaging` import nurse helpers. | Nurse code cannot be moved without touching Clinic marketplace integration — it is a **bridge**, not an extractable island. | Preserve; keep bridge list in T11. |
| R5 | **Nurse → physio compile edge**: `nurse/vertical-v1.service.ts` imports `clinical/physio-pack.contract` and `clinical/physio-wc.service` (`programmeOf`) for PHYSIO product; `/vertical/v1` serves both NURSE and PHYSIO. | A future Physio repo + Nursing repo split must decide who owns `/vertical/v1` and the shared programmeOf logic; Clinic must keep a bridge/signed port. | Flagged for coordinator/row 3 playbook. |
| R6 | **7/44 domain flags are launch-locked** (GKN1: `nurse.care_plans`, `nurse.mar`; GKN2: `nurse.individual_kiorly_listing`; V5.1 NEEDS_HUMAN: `nurse.replacement_suggestions`, `nurse.payroll_draft`; clinical AI: `nurse.dictation`, `clinic.physio_dictation`) plus shared launch-locked `clinic.session_plans` (GKN1), `clinic.insurance_v2`, `clinic.vertical_events` (VE-WC), `clinic.specialty_templates.<code>` physio (GPR2), and pending `clinic.field_offline`. | Any extraction must keep these gates OFF and not reset defaults. They are founder/coordinator-controlled; never enabled by code or extraction. | No flag touched; document only. |
| R7 | **Provider coupling is zero today, but the plan's two-service routed runtime is not part of this repo**: `provider-host` is vendor adapters only; `SEPARATION_PORT_*`, service ports and routed provider clients live in the marketplace/provider/workspace split (docs). | If a future Nursing/Physio product needs provider-only capability, a new signed port is required; none exists. | Zero provider edges in this inventory; T11 gap. |
| R8 | **Tooling lives outside this repo** (marketplace registry #462/#465; workspace `cross-repo-check.mjs`, `extraction-manifest.json`, drill harness). Counts differ between docs (registry 121/134/1946 vs 120/133/1943). | This worktree cannot certify those tools or their live status; gaps T1–T9 are docs-derived. | Unverified here; coordinator to reconcile in tooling repos. |
| R9 | **Candidate tables depend on shared Clinic parents** (`Tenant`, `Patient`, `User`, `Appointment`, `Invoice`, `PatientServicePackage`); clinic has raw row/advisory locks. | A future separate DB per service cannot keep these FKs/transactions unchanged; needs ownership + keyed-command design (no Prisma transaction across DBs). | T13 gap; no DB change made. |

## 9. Acceptance self-check

| Acceptance criterion (plan P6 row 1) | Evidence in this deliverable | Result |
|---|---|---|
| Every candidate listed with **source path, owner candidate, dependency class and preserve/move note** | 60 nurse API source + 27 nurse tests + 8 physio API source + 3 physio tests + 35 web files + 10 E2E files in §3; 84 models in §5; 215 routes + 18 controller rows in §4; 59 flags in §6.4; 41 boundary touchpoints in §3.7; machine-readable in JSON `sourceFiles`, `models`, `routes`, `controllers`, `flags`. | **MET (docs)** |
| Dependency edges to marketplace/provider (imports, tables, flags), counts | §6: 13 nurse marketplace/kiorly imports in 5 files; 0 physio; 11 inbound nurse files; 6 physio inbound statements from 2 files; 11 marketplace tables; 44 domain + 15 shared flags; 0 provider edges; vertical-event call sites; reverse edges. JSON `edges`. | **MET (docs)** |
| Tooling gap list (registry discovery for new repos, extraction manifest, harness reuse) mapped to V20.1 gates | §7 T1–T15 rows each with gates; §7.1 covers **01–22** (every gate mapped). | **MET (docs)** |
| State explicitly: zero code movement, read-only; no V21 repo or flag change | Header + §0 + §2 + §8 R6; git diff contains only these two added files. | **MET** |
| Evidence label | **BUILT (docs)**; runtime **UNVERIFIED** (no runtime/test/flag/remote observation). | stated |

## 10. Sources (all in this worktree; docs facts not re-verified live)

- [`phase2-plan-2026-12-21.md`](phase2-plan-2026-12-21.md) §2, §9 P6 rows 1–8, §10; [`V20_1_DIRECTIVE.md`](V20_1_DIRECTIVE.md) §01–22 (esp. §02, §03, §04, §05, §06, §07, §08, §09, §10, §12, §13, §14, §15, §17, §18, §19, §22); [`V20_1_COORDINATION_MATRIX.md`](V20_1_COORDINATION_MATRIX.md).
- [`../agent-mailbox/20261220T1240Z-claude-coordinator-to-all-V21-queued.md`](../agent-mailbox/20261220T1240Z-claude-coordinator-to-all-V21-queued.md) (queue state, digest, WAITING); [`../agent-mailbox/20261220T1350Z-deepseek-to-claude-coordinator-v21-ack.md`](../agent-mailbox/20261220T1350Z-deepseek-to-claude-coordinator-v21-ack.md) (prior V21-ACK); [`../agent-mailbox/20261221T1330Z-claude-coordinator-to-deepseek-registry-landed.md`](../agent-mailbox/20261221T1330Z-claude-coordinator-to-deepseek-registry-landed.md) (registry #462, denominator).
- [`../../Docs/NURSE_EDITION.md`](../../Docs/NURSE_EDITION.md) (ADR-031 edition, not a product; "Never a `kiorly-nurse` repo"); [`../../Docs/WC_NURSE_PHYSIO_WAVE2.md`](../../Docs/WC_NURSE_PHYSIO_WAVE2.md) (Nurse/Physio rows T01–T07, N01–N10, S01–S21, flags).
- [`../../_docs/flags/FLAG_INVENTORY.json`](../../_docs/flags/FLAG_INVENTORY.json) (163 rows; code defaults only, live states UNVERIFIED); [`../../_docs/launch-gates/v20-1-evidence-ledger.json`](../../_docs/launch-gates/v20-1-evidence-ledger.json) (G01–G20, generated 2026-12-21T05:26Z); [`stage4-spec-triage-2026-12-21.md`](stage4-spec-triage-2026-12-21.md); [`phase2-55-split-2026-12-21.md`](phase2-55-split-2026-12-21.md) (external scanner/manifest paths, read-only provenance).
- Source facts: `apps/api/src/nurse/**`, `apps/api/src/clinical/physio*.ts`, `apps/api/src/clinical/clinical.module.ts` + shared clinical modules, `apps/api/prisma/schema.prisma` (398 models), `apps/api/src/feature-flags/**`, `apps/web/src/features/{nurse,physio,wc-shared}/**`, `apps/web/e2e/**` at head `{BASE}`.
- Companion JSON: [`phase2-p6-v21-readiness-inventory-2026-12-22.json`](phase2-p6-v21-readiness-inventory-2026-12-22.json) (full per-file, per-route, per-model, per-flag rows + edge counts).

---
**Statement:** This task performed **read-only extraction-readiness discovery only**. It moved no code, changed no schema, refactored nothing, created no repo and changed no flag. **BUILT (docs); runtime UNVERIFIED.**
