# V21 readiness plan: Nursing and Physio separation on the new architecture (W611, 27 Dec 2026)

Status: **DOCS ONLY, READ-ONLY AUDIT.** No code, schema, flag, repo, TEST, LIVE, AWS or secret was touched. V21 stays **WAITING** (entry P1 to P5 NOT MET, see `_docs/service-separation/V21_ENTRY_READINESS_2026-12-25.md`). The private local-only product was not read.
Labels: **CODE-READ** (file:line on `origin/main` of each repo, read 27 Dec), **MEASURED** (`gh pr view` or a count by script today), **BUILT**, **FIXTURE_TESTED**, **UNVERIFIED**. Nothing is VERIFIED. Heads: Clinic `207e55d25`, Provider Services `5ddaa42`, Marketplace `origin/main` (fetched).
Decision input: **D-AD approved 26 Dec** (`FOUNDER_PENDING_DECISIONS.md` row D-AD): Nursing and Physio separation approved, V21 supersedes the Nursing-edition and Physio-pack decisions, start only when P1 to P5 are evidenced; preserve Clinic internal nursing, compat bridge, launch-locked flags, data integrity.

## 0. Target architecture V21 must fit

| Rule | Consequence for Nursing and Physio |
|---|---|
| Three owned databases: `kiorly_provider`, `kiorly_marketplace`, `kiorly_platform` | Today Nursing and Physio own **no** table in any of the three. All 22 nursing and 14 physio tables sit in the Clinic (Business) database. V21 must give them an owner, never a fourth shared handle. |
| Own-table-only contract (P5 pattern: no mirror, no cross-owner handle) | Every read of a Marketplace or Provider table from Nursing or Physio code must become an owner port call or a signed event. |
| VerticalBooking P5 retirement (Provider is sole owner; Marketplace copy quarantined, P5a then founder-only P5b) | Nursing and Physio are two of four `VERTICAL_PRODUCTS` (`provider-services apps/api/src/verticals/vertical-core.ts:8`), so V21 inherits the retired table and must not reintroduce a Marketplace copy. |
| Business independent of Marketplace | Nursing and Physio are Business products. They must run with Marketplace absent (Business-only journey, 20 steps). The in-process Marketplace module tree in Clinic is the debt (section 1.4). |

## 1. Inventory today (CODE-READ unless stated)

### 1.1 Tables and owners

| Group | Tables (schema.prisma line) | Owner today | Counts |
|---|---|---|---|
| Nursing core | `NurseRosterProfile` 6231, `CarePlan` 6249, `CarePlanVisit` 6297, `VisitRecord` 6309, `DoctorOrder` 6372, `MedicationAdministration` 6401, `ShiftBooking` 6427, `Wound` 8108, `WoundMeasurement` 8129, `VisitRecordAmendment` 8157, `VisitVerification` 8173, `ShiftOffer` 8203, `NurseChecklistTemplate` 8381, `VisitPhoto` 8407 | Clinic DB (Business) | 22 nursing-domain models per 22 Dec inventory (not re-measured) |
| Nursing tables with a Marketplace-facing role | `CarePlanRequest` 6456 (`requestRef` unique, Kiorly acquisition block), `LabSampleCollection` 6489, `LabSampleTube` 6527 | Clinic DB, written for a Marketplace flow | 3 of 22 |
| Physio | `PhysioReferral` 5863, `PhysioAssessment` 5883, `PhysioTreatmentPlan` 5905, `PhysioProgressNote` 5935, `PhysioOutcomeMeasure` 5955, `PhysioHepLink` 5973, `PhysioOutcomeScore` 8250, `PhysioOutcomeInvite` 8270, `PhysioAuthorisation` 8363 | Clinic DB (Business) | 9 prefixed models here; 14 domain models per inventory (5 reuse shared rows) |
| Vertical hold, form, plan acceptance | `verticalHold`, `verticalFormSubmission`, `verticalPlanAcceptance` (used at `nurse/vertical-v1.service.ts:352,380,459,480,500`) | Clinic DB, serve both Nurse and Physio | mixed rows |
| Provider-owned vertical rows | `CarePlanBooking` (provider schema 244), `NurseLabRelay` (provider schema 2730), VerticalBooking own table | **Provider** (`kiorly_provider`) | patient-side booking, not the clinic record |
| Marketplace-owned references | `Marketplace` schema has no Nursing or Physio clinical model (33 matching lines are enums, care-type labels, feedback types); `care-visits.ts:48` reads `zoneReads.of('VerticalBooking')` | Marketplace reads through the Provider port only | LEGITIMATE per W602 audit |

Reading: Nursing and Physio clinical data is already Business-owned; the separation is **code and contract extraction plus a new owner database**, not a data pull out of Marketplace. This lowers the data-migration risk but raises the contract risk (section 4).

### 1.2 Code, routes, writers and readers

| Item | Evidence | Label |
|---|---|---|
| Nursing module: 57 non-test files in `apps/api/src/nurse/` (earlier count 60 incl. contracts), 14 controllers with `@Controller` paths `nurse`, `nurse/agency`, `nurse/mar`, `nurse/workforce`, `public/nurse`, `public/checkin`, `public/forms`, `clinic/wc`, `clinic/insurance-v2`, `vertical/v1`, `visit-plans` | `nurse/*.controller.ts` (grep `@Controller(`); `app.module.ts:65,171` registers `NurseModule` | CODE-READ (172 routes: 22 Dec, not re-measured) |
| Physio module: `apps/api/src/clinical/physio*.ts`, 4 controllers: `clinical/physio`, `clinical/physio/wc`, `public/physio`, `public/physio/hep`; registered in `clinical.module.ts:8-11,20,26-27` (Physio lives inside the Clinical module, no module of its own) | file reads | CODE-READ (43 routes: 22 Dec) |
| Writers of Nursing tables outside `nurse/` | `home-visits/home-visit.service.ts`, `messaging/waitlist-autofill.service.ts`, `passport-v2-g2/asset-release.ts` touch care-plan or visit tables; `marketplace/marketplace.controller.ts:21,49` writes `CarePlanRequest` through `CarePlanRequestService` | CODE-READ (hidden-writer candidates, section 3) |
| Mixed files: `vertical-v1.service.ts` serves Nurse and Physio (`product` field, `vertical-core.ts:27` rule NURSE/PHYSIO have no registration); `wc-*` rows serve general clinics too | `nurse/vertical-v1.service.ts` | CODE-READ: no directory-level cut exists |
| Events out: `emitVerticalEvent` at `wc-insurance.service.ts:151,175`, `vertical-v1.service.ts:388,405,421,481,482`, `assessments.service.ts:95`, `wc-forms.service.ts:184`, `physio-wc.service.ts:192` | Event names `VerticalBookingHeld`, `VerticalBookingHoldResolved`, `VerticalVisitOutcome` carry no table reference (W602 class HARMLESS) | CODE-READ |

### 1.3 Flags

| Group | Count | Evidence |
|---|---|---|
| `nurse.*` plus `clinic.physio_*` | **44** (MEASURED today from `_docs/flags/FLAG_INVENTORY.json`) | helpers `nurseOnly` `feature-flag-keys.ts:65`, `physioOnly` `:70`; nurse online booking `:926`, physio online booking `:927` |
| Launch-locked | **7**: `clinic.physio_dictation`, `nurse.care_plans`, `nurse.dictation`, `nurse.individual_kiorly_listing`, `nurse.mar` (gate GKN1, `:727-731`), `nurse.payroll_draft`, `nurse.replacement_suggestions` | MEASURED; stay OFF through every V21 step, agents never flip them |
| Cross-owner flags the Provider reads | `kiorly.category.physiotherapy`, `kiorly.category.home_nursing` (`provider catalog.service.ts:41`, `booking.service.ts:271`) | CODE-READ; control plane stays in Marketplace |

### 1.4 Cross-owner edges (the real V21 work)

| Edge | Evidence | Direction |
|---|---|---|
| In-process imports of the Marketplace module tree from Nursing: `MarketplaceBookingService`, `SlotHoldService`, `kiorly-connect.service`, `attribution-evidence.service`, `commission-statement-signing.contract` (`vertical-v1.service.ts:13-20`), `RecordShareService` (`lab-sample.service.ts:9`, `nurse.module.ts:25`), `MarketplacePatientIntakeService` (`care-plan-request.service.ts:9`, `nurse.module.ts:18`), `MarketplaceAuthGuard` (`vertical-v1.controller.ts:8`) | 13 statements in 5 nurse files (22 Dec), re-read: same files; 0 imports from physio source, 4 from `clinical/*` for record share | Clinic code importing Marketplace code that lives **in the Clinic repo** (`apps/api/src/marketplace`, `apps/api/src/kiorly`); this is shared-audit finding 11 |
| Signed HTTP to Marketplace: family-grant verify `POST /vertical/grants/verify` (`vertical-v1.service.ts:57`, fail-closed `KIORLY_NOT_CONFIGURED` / `KIORLY_UNREACHABLE`) | CODE-READ | outbound, consent |
| Inbound signed reads `/vertical/v1` (Marketplace guard, `vertical-v1.controller.ts:75`) | CODE-READ | patient side asks Clinic |
| Provider side: `vertical/grants` controller (`verticals/vertical-grants.controller.ts:24`), `NurseLabRelayService` (`lab/nurse-lab-relay.service.ts:35`), `provider-site-nursing` module (marketplace backend adapter `marketplace-nursing-backend.ts`), `agency-requests` client with product `NURSE` | CODE-READ at `5ddaa42` | Provider-owned, per W602 the Provider keeps 18 Marketplace bridges (shared audit finding 5, expiry 2027-01-31) |
| Provider directly dependent on Nursing flags and care types | `catalog.service.ts:41`, `booking.service.ts:271` | flag reads |

## 2. Separation steps in the P0 to P5 pattern

Names `kiorly_nursing` and `kiorly_physio` are **placeholders (UNVERIFIED)**; the owner database and repo need a coordinator decision under D-AD before P2. Preserve rule: Clinic internal nursing, the bridge and the compat API stay until P5.

| Step | Nursing and Physio content | Evidence needed (numeric) |
|---|---|---|
| **P0 entry** | Entry P1 to P5 MET and recorded with `launch-gates/tools/v21-entry-record.mjs` (Clinic PR 558 if merged, otherwise UNVERIFIED); claims and migration prefix reserved | validator exit 0; R1 to R6 = 0 on all repos |
| **P1 map and lock** | Table-to-owner map for the 22 plus 14 models and the 3 mixed vertical tables; ownership registry rows; contract tests for every route in 1.2; hidden-reader audit (section 3) | 100 percent of 84 touched models have one owner row; 0 UNAUTHORIZED |
| **P2 additive seams** | Replace each in-process Marketplace import in 1.4 with a typed port (`RecordShare`, `PatientIntake`, `SlotHold`, `GrantVerify`) that has a mock, an HTTP adapter and a typed 503; additive, flags unchanged | 13 import statements to 0 in nurse; 0 `502/500` on port outage in fixture |
| **P3 own database, dual run** | Create the owner DB and roles; additive migrations only; backfill and reconcile; Clinic keeps serving through the compat bridge; single writer per table | row count equal, content hash equal, 0 drift rows over one full rehearsal; 0 cross-owner statements in the DB log |
| **P4 flip (TEST)** | Route reads and writes to the owner service for Nursing, **then** Physio; own artifact digest and runtime id; Marketplace and Provider held offline in one window; rollback rehearsed | Business-only journey 20 of 20 for nursing steps; rollback RPO 0 (match W559 run) |
| **P5 retire** | Remove the Clinic copies and the compat bridge; P5a quarantine rename of the old Clinic tables (reversible) then founder-only P5b; no mirror ever | `pg_stat_user_tables` counters unchanged on the quarantined tables; 0 relation-missing lines |

Order: Nursing first (larger, more edges), Physio second (8 files, 0 Marketplace imports), as in the 22 Dec playbook.

## 3. Hidden-reader audit applied (checklist from `VERTICAL_BOOKING_HIDDEN_READER_AUDIT_2026-12-26.md`)

Method: classify every hit as HARMLESS_ABSENCE_ASSERTION, LEGITIMATE_NEEDS_PROVIDER_CONTRACT or UNAUTHORIZED; never widen an allowlist; harness queries use `to_regclass` first.

| # | Check (run per table in 1.1 before P3 and again before P5a) | Pass |
|---|---|---|
| 1 | Search every repo checkout (marketplace, provider-services, backend-components, pay-contract, erx-core, patient-identity, dental, radiology, lab, pharmacy, business-mobile, ui-components, provider-sites, migration-hub, workspace) at `origin/main` for each model name and each Prisma delegate name (`carePlan`, `visitRecord`, `medicationAdministration`, `physio*`) | 0 UNAUTHORIZED |
| 2 | Raw SQL and string table names in scripts, tofu, runbooks, seeds, e2e stacks (the W602 UNAUTHORIZED hit was `stack.mjs` raw SQL) | 0 outside tooling classed LEGITIMATE |
| 3 | List-driven bindings: `MARKETPLACE_OWNED_*`, owner-port catalogues, `model-databases.json`, `table-ownership.json`, generated maps | none name a Nursing or Physio table for a non-owner |
| 4 | Mirror or best-effort write paths (the Provider `mirror()` pattern, fixed in Provider PR 184) | 0 |
| 5 | dmmf or generic model iteration, views, functions, triggers, FKs naming the tables in migrations | 0 |
| 6 | Known writers outside `nurse/`: `home-visits/home-visit.service.ts`, `messaging/waitlist-autofill.service.ts`, `passport-v2-g2/asset-release.ts`, `marketplace/marketplace.controller.ts:21,49` | each classified and routed through the owner port |
| 7 | Event consumers (dental, radiology, clinic, Marketplace growth `continuity-rules.ts:14,27` names `NURSE`): payload-only | payload-only |
| 8 | Operator tools that must not run in a window: data-split, backfill, replay, group-sync, reliability stack | none run |
| 9 | Database log scan for the quarantine period, all databases, statement text read | 0 relation errors |
| 10 | Counters on quarantined tables before and after | unchanged |

Today this audit has **not** been run for Nursing or Physio (UNVERIFIED); only the 22 Dec static inventory and the W602 VerticalBooking audit exist.

## 4. Risks (V22 scale: 1 low to 4 critical)

| # | Risk | Where (evidence) | Level | Mitigation |
|---|---|---|---|---|
| 1 | **Clinical safety**: medication administration, doctor orders, lab sample tubes, wounds and vitals move between owners | `mar-safety.ts:52,58` (`evaluateAdministration`), `lab-sample-safety.ts`, flag `nurse.mar` launch-locked | **4** | contract and golden tests for every safety function before P2; MAR stays OFF; no data transform; rehearsal compares every order and administration row |
| 2 | **Financial**: care-plan package pricing, deposits, instalments, payroll draft, 59 hits for `servicePackageId`, payroll, deposit, instalments in `nurse/` | `CarePlan.servicePackageId` (schema 6249), `nurse-workforce`, `nurse.payroll_draft` launch-locked; D-AC (collection model) still pending | **4** | single payment authority (AH-C1) lands first; no money path changes in V21 P1 to P3; ledger identical before and after |
| 3 | **Identity and consent**: family grant verify, record-share consent tokens for lab results, patient intake from Marketplace | `vertical-v1.service.ts:57`, `lab-sample.service.ts:167`, `care-plan-request.service.ts:9` | **3** | keep fail-closed answers; consent revocation fixture; no silent in-process fallback |
| 4 | **Mixed rows and tables** (`verticalHold`, `wc-*`) used by general clinics: a split by directory loses data or breaks Business-only | `vertical-v1.service.ts`, `wc-*` | **3** | split by table and function, Clinic bridge stays until P5 |
| 5 | **Hidden writers** outside `nurse/` (3 services in 3 domains) | section 3 row 6 | **3** | audit before P3 |
| 6 | **Business independence regression**: Nursing in Clinic still imports in-process Marketplace code | 13 statements | **3** | P2 ports; `Business-only journey` must stay green |
| 7 | **Provider coupling**: 18 Marketplace-owned bridges in Provider, `provider-site-nursing` backend adapter | shared audit finding 5 | 2 | expiry 2027-01-31 respected; do not add a Nursing bridge |
| 8 | **Launch-locked flags** accidentally enabled by seed or migration | 7 locked flags | 3 | seed contract (PR 719), no flag edit in V21 |

## 5. Prerequisites from the open PRs (MEASURED `gh pr view`, 27 Dec)

| PR | Repo and state | Why V21 needs it | Gate for |
|---|---|---|---|
| 184 | Provider, OPEN: P5 contract step, own table only, no mirror | Provider stops the Marketplace path for VerticalBooking (Nurse, Physio rows) | P1 map (clean baseline) |
| 183 | Provider, OPEN: typed 503 for DB-unavailable (P2010) | typed degrade expected by every port in P2 | P2 |
| 181 | Provider, **MERGED** | none left | done |
| 593 | Marketplace, OPEN: reliability stack stops writing the legacy table | removes the one UNAUTHORIZED writer | P1 hidden-reader pass |
| 581 | Marketplace, DRAFT: VerticalBooking leaves schema and maps (P5a migration) | needs Provider release first; do not merge | P5a for VerticalBooking, before V21 P3 |
| 177 | backend-components, DRAFT: verticalBooking leaves the MARKETPLACE lists (0.34.0) | list-driven UNAUTHORIZED binding closes | P1 |
| 719 | Clinic, OPEN: fail-closed seed payload contract | seeds cannot flip launch-locked flags | P0 |
| 720 | Clinic, OPEN: maintenance scope for routine-LIVE targets (risk 4) | deploy path used for every V21 flip | P4 |
| 722 | Clinic, OPEN: Demo reviewer seed and S04 journey | Business-only journey S04 | P4 acceptance |
| 723 | Clinic, OPEN: demo reset guard fails closed | protects Demo before a V21 TEST window | P4 |

Also required (not in the list, from the entry docs): separation entry P1 to P5, AH-C2 three-database split criteria 1 to 14, and the single payment authority AH-C1 slices.

## 6. Acceptance criteria (numeric, no calendar wait)

| # | Criterion | Threshold |
|---|---|---|
| A1 | Ownership map | 84 of 84 touched models and 3 mixed tables have one owner row; 0 unowned |
| A2 | Hidden-reader audit (section 3, 10 checks) | 10 of 10 pass; 0 UNAUTHORIZED; 0 allowlist additions |
| A3 | In-process Marketplace imports in `nurse/` and `clinical/physio*` | 13 to 0 statements |
| A4 | Contract tests | one per route: 172 nursing plus 43 physio (or the re-measured counts) green on the exact head |
| A5 | Flags | 44 flags unchanged in default; 7 launch-locked still OFF and locked after every step |
| A6 | Backfill reconciliation | 0 missing, 0 duplicate, equal content hash on every owned table; RPO 0 |
| A7 | Business-only journey with Marketplace held | 20 of 20 steps, 0 FAIL, nursing steps included; S04, S10, S11 per founder gates |
| A8 | Rollback | one rehearsed rollback, row counts and hashes equal to pre-flip |
| A9 | Safety golden tests | all `mar-safety`, `lab-sample-safety`, visit-record amendment tests green; 0 skipped |
| A10 | Quarantine (P5a) | 0 relation-missing lines, 0 counter change on quarantined tables; P5b founder-only |
| A11 | Separate statuses | BUILT, TEST, LIVE recorded separately; LIVE evidence none until proven |

## 7. Recommended agent split (one worktree and migration prefix each, claims table first)

| Lane | Scope | Output |
|---|---|---|
| L1 audit | hidden-reader audit of Nursing and Physio across all repos (read-only), then P1 owner map | audit file plus registry rows |
| L2 contracts | typed ports and tests for `RecordShare`, `PatientIntake`, `SlotHold`, `GrantVerify` in backend-components and contracts (additive, semver) | PRs, 13 to 0 imports |
| L3 Nursing owner service | module extraction with the Clinic bridge, then own DB migrations | after P2 |
| L4 Physio | same, second | after Nursing P4 |
| L5 finance and consent review | cross-agent review (risk 4 items), V22 review record by SHA | review records |
| L6 test windows | rehearsal, journey, rollback; coordinator grants windows, one at a time | evidence rows |

Cross-agent review is mandatory for risk 3 and 4 steps (V22.0). No deploy, flag lift or P5b without the coordinator and founder gates that already exist.

## 8. Not done and open

- No count was re-measured for route totals (172, 43) or the 22/14 model split; they are 22 Dec figures. The ownership-map step must re-measure them.
- Owner database name, repo name and the Nursing versus Physio service shape need a coordinator decision (D-AD says approved, shape not specified).
- Hidden-reader audit for Nursing and Physio not run (UNVERIFIED).
