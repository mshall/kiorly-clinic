# V21 hidden reader and writer audit: Nursing and Physio (W614, 27 Dec 2026)

Lane L1 of `V21_READINESS_PLAN_2026-12-27.md` (W611). Method reused from `VERTICAL_BOOKING_HIDDEN_READER_AUDIT_2026-12-26.md` (W602). **Read-only, docs only.** No AWS, TEST, LIVE, secret, flag, schema or code was touched. The private local-only product and `kiorly-workspace-private` were not read. V21 stays WAITING.

Labels: **CODE-READ** (static search, `file:line` at the pinned `origin/main`), **MEASURED** (count by script in this session), **UNVERIFIED** (nothing was run: no test, no query, no log read). Every row below is code-only. Nothing is VERIFIED.

## 1. Pins and re-measured counts

| Repo | `origin/main` | Hits for the 31 names (non-doc, non-i18n) |
|---|---|---|
| clinic (kiorly-clinic) | `a8bf90606` | see section 3 |
| marketplace | `c0007b1a` | UI, i18n, registries only (section 4) |
| provider-services | `74aba73` (W602 used `5ddaa42d`, moved) | own homonym tables, own `VisitRecord` interface |
| backend-components | `c90df74` | 2 (a registry key, a flag text) |
| contracts | `bb67cd2` | event names, fixtures, flags |
| workspace (`kiorex-v2-fu-workspace`) | `c09661db` | 1 raw-SQL e2e file, registries, docs |
| business-mobile | `af5a61c` | API clients and type names |
| lab | `baccd0c` | text and a demo hand-off file |
| health-twin | `8fa76d2` | 1 planning doc row |
| account `608d41b`, dental `b54e3bb`, radiology `8a83d99`, pharmacy `766953b`, ui-components `2f2ad35`, provider-sites `3cb372d`, pay-contract `911911d`, erx-core `d8e6b4f`, patient-identity `204b429`, migration-hub `78a1e13` | as listed | **0** |

Re-measured (not the 22 Dec figures), MEASURED at clinic `a8bf90606`:

| Item | 22 Dec figure | Today | How |
|---|---|---|---|
| Prisma models in the Clinic schema | not stated | **419** | `^model ` count, `schema.prisma` |
| Nursing and Physio owned set used by this audit | 22 plus 14 | **31 models** (22 Nursing-side incl. 3 Marketplace-facing and 3 vertical mixed, 9 Physio) | names in section 2 |
| Nursing controllers, routes | 14, 172 | **14 controllers, 172 routes** (route decorators in `nurse/*controller.ts`: 9+24+3+28+7+5+6+66+2+14+8) | grep |
| Physio controllers, routes | 4, 43 | **4 controllers, 43 routes** (32+11) | grep |
| Nursing non-test source files | 57 | **57** (60 with contracts) | `git ls-files` |
| Physio source files | 8 | **11** tracked files with `physio` in the name under `clinical/` (incl. tests) | `git ls-files` |
| Marketplace-tree imports in `nurse/` | 13 | **13 statements in 5 files** (+1 `growth/acquisition-contract`), 0 in `clinical/physio*` | grep |
| Flags `nurse.*` plus `clinic.physio_*` | 44 | **44**, 7 launch-locked | `FLAG_INVENTORY.json` rows |
| Owned delegate calls inside the owner code | not stated | **246 calls on all 31 delegates** | regex over 68 files |

## 2. Owned set (31) and handles searched

Nursing: `NurseRosterProfile CarePlan CarePlanVisit VisitRecord DoctorOrder MedicationAdministration ShiftBooking ShiftOffer Wound WoundMeasurement VisitRecordAmendment VisitVerification NurseChecklistTemplate VisitPhoto CarePlanRequest LabSampleCollection LabSampleTube NursingAssessment NursingCareTask`. Mixed vertical: `VerticalHold VerticalFormSubmission VerticalPlanAcceptance`. Physio: `PhysioReferral PhysioAssessment PhysioTreatmentPlan PhysioProgressNote PhysioOutcomeMeasure PhysioHepLink PhysioOutcomeScore PhysioOutcomeInvite PhysioAuthorisation`.

Searched in every repo above: model name (Pascal) and Prisma delegate (camel) as whole words, raw SQL and string table names, `zoneReads` and owner-port lists, seeds, e2e stacks, scripts, tofu and workflows, `dmmf` and `information_schema` iteration, views, functions and triggers in migrations, event names and aggregate types. Not found: any `zoneReads.of(...)` or `MARKETPLACE_OWNED_*` entry for a Nursing or Physio table (0), any view, function or trigger naming them (0), any `dmmf` iteration (0), any Marketplace or Provider code that reads or writes a Clinic Nursing or Physio table by delegate or SQL (0).

Adjacent Business tables excluded from the owned set but touched by the Nursing code: `HomeVisit`, `ClinicalOrder`, `VitalsObservation`, `InstalmentPlan`, `PatientDataRequest`, stock and equipment, forms, insurance, groups (section 6).

## 3. Findings inside the Clinic repo (the real work)

Class key: LEGITIMATE (owner port or owner function), HARNESS (test, seed, e2e, operator tool), UNAUTHORIZED (code outside the owner reaches an owned table or the owner reaches Marketplace code in process), HARMLESS (name, text, event, registry). Fix column: additive only.

### 3.1 UNAUTHORIZED: 5 rows

| # | file:line (clinic `a8bf90606`) | What | Why it matters | Recommended additive fix |
|---|---|---|---|---|
| U1 | `apps/api/src/home-visits/home-visit.service.ts:364` and `:422` | `tx.shiftBooking.findFirst` and `this.prisma.shiftBooking.findFirst` in home-visit assign and reassign | A Business domain reads a Nursing table (clinician busy check). Writer is a transaction that also writes `homeVisit` and `appointment`, so P3 cannot keep one transaction across two databases | Add `hasShiftOverlap(tx, tenantId, clinicianId, start, end): Promise<boolean>` beside `assertNoShiftOverlap` in `nurse/shift-overlap.contract.ts`, switch the two sites to it, keep the delegate private to `nurse/` |
| U2 | `apps/api/src/messaging/waitlist-autofill.service.ts:479` | `this.prisma.shiftBooking.findFirst` (slot clash for waitlist offers) | Same table, messaging domain | Same `hasShiftOverlap` function |
| U3 | `apps/api/src/kiorly/commission-charge.service.ts:135` | `tx.carePlanVisit.findUnique({ appointmentId }).sequence` decides BR55 (only the first attended visit is commissionable) | **Financial**: commission eligibility reads a Nursing row inside the charge transaction. At P3 this becomes a cross-owner read in a money path | Add `carePlanSequenceOf(tx, appointmentId)` in `nurse/` (owner function), or write the sequence onto the booking snapshot at plan generation. No change to BR55. Cross-agent review required (risk 4) |
| U4 | `apps/api/src/passport-v2-g2/asset-release.ts:51` | `prisma.carePlan.findFirst({ id, tenantId })` in the `CARE_PLAN` release adapter | Health Passport reads `CarePlan.patientId` directly | `carePlanSubjectOf(prisma, tenantId, id)` in `nurse/`, adapter calls it |
| U5 | Nursing imports the Marketplace tree in process, and the Marketplace module imports Nursing back: `nurse/vertical-v1.service.ts:13-15,18-20`, `nurse/lab-sample.service.ts:9`, `nurse/nurse.module.ts:18,25`, `nurse/vertical-v1.controller.ts:5,6,8`, `nurse/care-plan-request.service.ts:9` (13 statements, 5 files); reverse `marketplace/marketplace.module.ts:36,95,124` (imports `NurseModule`, provides `VerticalV1Service`) and `marketplace/marketplace.controller.ts:21-22,49-50` | `RecordShareService`, `MarketplacePatientIntakeService`, `SlotHoldService`, `MarketplaceBookingService`, `MarketplaceAuthGuard`, signing and connect helpers | Business independence of Marketplace (shared-audit finding 11). Both directions share one process and one Prisma client | Plan P2 ports (`RecordShare`, `PatientIntake`, `SlotHold`, `GrantVerify`) with mock, HTTP adapter, typed 503; 13 to 0. `growth/acquisition-contract` (the 14th) moves to contracts |

Outbound counterpart (Nursing and Physio code reaching non-owned Business tables), MEASURED over 68 source files, delegate calls only (helpers that wrap Prisma are not counted, so these are floors):

| # | Count | Detail | Fix |
|---|---|---|---|
| O1 | **28 non-owned tables written** | `auditLog clinicalOrder clinicalIncident vitalsObservation encounter instalmentPlan patientDataRequest stockItem stockLot stockMovement equipment clinicFormTemplate clinicFormSubmission clinicFormLink insurancePreauthorisation insuranceEligibilityCheck claimDenialWork payerPlan payerPlanServicePrice visitFeedback visitSurvey groupSession groupSessionSeat hepAdherenceLog exerciseLibraryItem procedureChecklistRun referrerLink tenant`. Examples: `nurse/lab-sample.service.ts:101,213,329` (`ClinicalOrder`), `nurse/visit-record.service.ts:130,163` (`VitalsObservation`), `nurse/wc-shared-rows.service.ts:101,117,128` (`InstalmentPlan`), `:363-385` (`PatientDataRequest`), `nurse/wc-ops-rows.service.ts:110-156` (stock), `nurse/incidents.service.ts:53,101,129` | The `wc-*` rows serve general clinics too (`wc-general-clinic-rows.integration.test.ts`), so they are shared Business tables, not Nursing tables. P1 map must assign each one an owner and give Nursing a port | `WcSharedRowsPort` stays Business; Nursing keeps its own `ClinicalOrder` lab hand-off through a typed command (`LabOrderPort`) |
| O2 | **27 more non-owned tables read** | `patient appointment user clinic homeVisit appointmentType tenant clinicianHomeSettings clinicianVerification claimLine patientFamilyLink invoice billingPaymentAllocation drugProduct patientAllergy patientRecordShareConsent slotHold ...` e.g. `nurse/vertical-v1.service.ts:308-313` (invoice and payments inside the family view), `medication-administration.service.ts:38,48` (`DrugProduct`, `PatientAllergy`), `care-plan.service.ts:239` (`PatientRecordShareConsent`), `nurse/vertical-v1.service.ts:378` (`SlotHold`) | Clinical safety (allergy check) and consent reads cross the owner line at P3 | Read ports with typed degrade; the MAR allergy check must fail closed, never skip |

Counted as UNAUTHORIZED outbound rows: 2 (O1, O2). Shown separately so the inbound number stays comparable with W602.

### 3.2 LEGITIMATE: 11 rows

| # | file:line | What | Note |
|---|---|---|---|
| L1 | `nurse/*`, `clinical/physio*` (68 files, 246 delegate calls on the 31 delegates) | the owner code itself | not a hidden reader |
| L2 | `marketplace/marketplace.controller.ts:56-62` | `POST marketplace/v1/care-plan-requests` into `CarePlanRequestService.receive` (HMAC, idempotent on `requestRef`) | owner port; Provider `homecare/care-plan.service.ts:20` is the caller |
| L3 | `marketplace/marketplace.controller.ts:75-79` | `POST lab-orders/:orderId/status` into `LabSampleService.applyLabStatus` (monotonic, idempotent) | owner port; caller is Provider `NurseLabRelayService` outbox and the Marketplace demo seed |
| L4 | `nurse/vertical-v1.controller.ts` (signed `vertical/v1`, 14 routes) | patient-side reads and holds | owner port |
| L5 | `mobile/mobile.service.ts:12,37` | `VisitRecordService` in process (staff app) | same-repo owner service call; stays until P4 |
| L6 | Provider `lab/nurse-lab-relay.service.ts:35,112` | consumes `LabOrderPlaced` payload, writes only its own `NurseLabRelay` | event, payload only |
| L7 | Provider `homecare/homecare-webhook.routes.ts:11-12` | `CARE_PLAN_CONFIRMED`, `CARE_PLAN_ENDED` payload into `CarePlanBooking` | event, payload only |
| L8 | Marketplace `records/records-webhook.routes.ts:10`, `records.service.ts:370-382` | `VISIT_SUMMARY_SHARED` into its own records tables | event, payload only |
| L9 | Marketplace `apps/api/src/care-hub/care-visits.ts:48` | `zoneReads.of('VerticalBooking')` | Provider port, W602 LEGITIMATE |
| L10 | business-mobile `app/(tabs)/(more)/clinic/medications.tsx:22`, `src/modules/field/cards.tsx:49` | HTTP to `/nurse/mar/...` and `/nurse/visits/:id/record` | API client |
| L11 | `nurse/shift-overlap.contract.ts:9-11` (`assertNoShiftOverlap`), imported by `appointments/appointments.service.ts:66`, `scheduling/scheduling.service.ts:25`, `marketplace/marketplace-booking.service.ts:61`, `messaging/public-appointment-reschedule.controller.ts:9` | an owner function that runs `tx.shiftBooking.findFirst` and the `appt-book` advisory lock inside the caller's transaction | LEGITIMATE as an owner contract today, **P3 BLOCKER**: a cross-database transaction and one advisory-lock key do not exist after the split. Needs the typed overlap query plus a hold at the owner (decision) |

### 3.3 HARNESS: 6 rows

| # | file:line | What | Recommended fix |
|---|---|---|---|
| H1 | `apps/web/e2e/nurse-lab.spec.ts:71`, `nurse-mar.spec.ts:17-19,40`, `nurse-solo.spec.ts:94`, `wc2-world-class-rows.spec.ts:81` | Prisma on the Clinic database for fixtures and assertions (`doctorOrder.create`, `medicationAdministration.count`, `physioHepLink.create`, `labSampleCollection.count`) | Mark as `OWNER_DB_HARNESS`; at P3 point the client at the owner database or assert through the owner API |
| H2 | `apps/api/prisma/demo/seed-rev23.ts:224-446` (18 `many(prisma, "<delegate>")` lines on 16 owned delegates) and `seed-demo.ts:49` (generic delete of every table with a `tenantId` column) | demo seed and reset | PR 719 fail-closed seed contract covers flags; add the owner-DB switch at P3; never run in a window |
| H3 | `apps/api/src/clinical/care-pathway/e21-care-pathway.*.test.ts`, `clinical/wc-physio.integration.test.ts`, `mobile/wc-staff-app-field.integration.test.ts`, `home-visits/home-visit-events.node.test.ts`, `clinical/clinical-media.original-fidelity.node.test.ts` | tests naming the delegates | keep, move with the owner |
| H4 | workspace `e2e/test/14-care-plan.e2e.ts:28,51,53,75` | **raw SQL** on `"CarePlanRequest"` through `q('kiorly', ...)` (the Clinic database, kiorex-era name) | Replace the four SQL reads by the owner list (`care-plan-request.service.ts:163` lists rows; confirm the route before use) or tag the file as a harness bound to the owner DB. The same pattern W602 found in `stack.mjs` |
| H5 | `scripts/separation/restore-verify.mjs:47` | row counts over every table | read-only counts; keep, add `to_regclass` guard as in W602 |
| H6 | Marketplace `apps/api/src/g01-s12-r004-bookings.unit.spec.ts:33-37` `CLINIC_CLINICAL_STORES` | the guard that must fail if the Marketplace schema or sources name a Clinic store. It lists only 4 of the 31 (`VisitRecord`, `VisitRecordAmendment`, `VisitPhoto`, `MedicationAdministration`) | **Detector gap, 27 names missing.** Extend additively with the other 27; shrink-only rule means it only grows. Without it a copy of `CarePlan` or `ShiftBooking` in Marketplace would pass the guard |

### 3.4 HARMLESS: 11 rows

| # | Where | What |
|---|---|---|
| M1 | Clinic `apps/web/src/features/nurse/wounds-page.tsx` (26), `visit-record-page.tsx` (5), `wc-shared/trend-chart.tsx`, `lib/document-capture/capture-mode-map.ts` | UI and text, no database handle |
| M2 | `feature-flags/feature-flag-keys.ts:955`, `storage/upload-kind.ts:15`, `clinical/clinical-media.ts:11`, `scripts/i18n-parity-report.mjs:187` | flag text, comments, i18n word list |
| M3 | `apps/api/openapi/events/CARE_PLAN_*.schema.json`, `MedicationOrderShared.schema.json`, `marketplace.openapi.json` (`CarePlanRequest` schema) | `aggregateType` constants and DTO names |
| M4 | contracts: `scripts/event-defs.mjs:1077,1102,1140`, `src/generated/events.ts`, fixtures, `flags/catalogue.json`, growth baselines | event names, examples, flag text (77 hits, 25 files) |
| M5 | workspace: `platform/traceability/event-*-registry.json` (9 lines, `aggregateType` only), `scripts/provider-extraction/new-repo/extraction-manifest.json:250`, closure and verticals docs (about 90 doc lines) | registries and documents; consumer rows show payload-only handlers |
| M6 | Marketplace UI and text: `apps/mobile/**/care-plans`, `apps/web/src/components/care/CareBits.tsx`, `pages/CareFamilyPage.tsx`, i18n files, `prisma/demo/seed-home.ts:36`, `seed-nurse-lab.ts:4` (comment), demo JSON | `CarePlanDto` shaped from the Provider API, not a table |
| M7 | **Homonym tables in other databases**: Marketplace `schema.prisma:6087` plus `boundaries/data-split.json:539`, `generated/model-databases.json:579`, `table-database-map.json:3004`, migration `20270508090000_vertical_patient`; Provider `schema.prisma:5637` plus baseline migration lines 5494, 7224, 7227 and `verticals/verticals.service.ts:223`; backend-components `src/model-databases.json:582` | a **different** `VerticalPlanAcceptance` (patient receipt, owner PROVIDER) from the Clinic's own `VerticalPlanAcceptance` (Clinic `schema.prisma:8470`). Not a mirror (Provider calls the Clinic `acceptPlan` port and records its receipt). The V21 map must key by (database, table), never by model name, and the name-keyed list `model-databases.json` must never gain a Clinic row |
| M8 | Provider `provider-site-nursing/nursing-site-core.ts:197` and 7 files | an own TypeScript `VisitRecord` interface over its own `NursingSiteVisit` table |
| M9 | Lab: `lis-seed-*.ts`, `demo-nurse-lab.json`, `seed-demo.ts:86` | wound-swab test text, a comment about the Clinic seed |
| M10 | health-twin `docs/twin/GATE0_INVENTORY.md:30` | plans "adapter later" for `CarePlan`, `NursingAssessment`, `Wound*`. No code. **Watch:** the adapter must use an owner port, never a table read |
| M11 | Marketplace tests `passport-v2-g5.int.spec.ts:165-167` (skill string `wound-care`), `g01-s12-r006-analytics.unit.spec.ts:158` (forbidden list), `care.test.tsx` | absence assertions and strings |

### 3.5 Counts

| Class | Rows | Notes |
|---|---|---|
| LEGITIMATE | **11** | L11 carries a P3 blocker |
| HARNESS | **6** | H4 raw SQL, H6 detector gap |
| UNAUTHORIZED | **5** inbound or in-process, plus **2** outbound (O1, O2) | none touches a Marketplace or Provider database |
| HARMLESS | **11** | M7 and M10 carry a watch |

## 4. Database-level bindings (not code hits, not in the counts)

Read from `apps/api/prisma/schema.prisma` at `a8bf90606`. At P3 each one needs a decision, because a foreign key cannot cross databases.

| Binding | Line | Direction | Need |
|---|---|---|---|
| `Tenant` back-relations to 11 owned models (`carePlans`, `carePlanRequests`, `labSampleCollections`, `visitRecords`, `doctorOrders`, `medicationAdministrations`, `shiftBookings`, `nurseRosterProfiles`, `physioReferrals`, `physioAssessments`, `physioPlans`), all `onDelete: Cascade` | `schema.prisma:1505-1507` and the same block | Business to owned | tenant delete cascades into clinical rows; owner needs its own tenant reference and a deletion command |
| `LabSampleCollection.order` to `ClinicalOrder` (Cascade) and `ClinicalOrder.sampleCollection` | `:6489` block, `:2523` | owned to Business, Business to owned | replace by `orderRef` plus a typed command; the lab-tube chain of custody must survive |
| `VitalsObservation.visitRecord` to `VisitRecord` | `VitalsObservation` model | Business to owned | `visitRecordId` stays a plain reference; no cascade |
| Nursing internal FKs (`CarePlanVisit` to `CarePlan`, `MedicationAdministration` to `DoctorOrder` Restrict and `VisitRecord` SetNull, `LabSampleTube` to `LabSampleCollection`, `WoundMeasurement` to `Wound`, Physio plan children) | `:6300,6407,6409,6531,8133,5939,5977` | inside the owned set | move together |

No view, function or trigger names an owned table (0), checked with `CREATE (VIEW|FUNCTION|TRIGGER)` against the 31 names in `apps/api/prisma/migrations`.

## 5. Path walk-throughs requested by the task

| Path | Owner code | Cross-owner handles found | Result |
|---|---|---|---|
| Medication administration | `nurse/medication-administration.service.ts:38-48`, `mar-safety.ts:52,58`, raw `FOR UPDATE` on `DoctorOrder` and `VisitRecord` at `:45-46`, advisory lock `:43` | reads `DrugProduct` (`:38`) and `PatientAllergy` (`:48`) in the administration transaction; the staff app calls the API (L10) | no external reader of `MedicationAdministration` or `DoctorOrder` (0). Allergy check is O2: port must fail closed. Flag `nurse.mar` stays launch-locked |
| Orders | `nurse/doctor-order.service.ts:24-66` (`ingestShared` for `MedicationOrderShared`) | reads `Patient`; event consumers payload-only (Marketplace `continuity.consumer.ts:19` states the event is intentionally not used) | clean |
| Lab tube | `nurse/lab-sample.service.ts:101-329`, `lab-sample-safety.ts`, `lab-sample-events.ts` | writes `ClinicalOrder` (`:101,213,329`), calls `RecordShareService.consentTokenFor` (`:167`, 1 of the 13 imports), FK to `ClinicalOrder`; Provider relay and Lab are payload and signed endpoints only | no hidden reader; cross-owner write to `ClinicalOrder` (O1) and the FK (section 4) |
| Care plan | `nurse/care-plan.service.ts`, `care-plan-request.service.ts`, `visit-plan.service.ts`, `visit-plan.scheduler.ts` | hidden readers U3 (commission) and U4 (asset release); `PatientRecordShareConsent` read at `care-plan.service.ts:239`; events `CARE_PLAN_CONFIRMED`, `CARE_PLAN_ENDED`, `VISIT_SUMMARY_SHARED` (payload only) | 2 UNAUTHORIZED inbound |
| Deposit and instalment | `nurse/wc-shared-rows.service.ts:101-136` (`InstalmentPlan`, `Invoice` read), `vertical-v1.service.ts:173,356-401` (hold deposit from `AppointmentType.depositAmount`), home-visit rule `FIRST_HOME_VISIT_REQUIRES_VERIFIED_PHONE_OR_DEPOSIT` at `care-plan.service.ts:78` | `PatientDeposit` is read by 5 other Business modules but **not** by Nursing code (0); `InstalmentPlan` is a shared Business row written by the Nursing module | no owned table involved; ownership decision (O1) and the Marketplace-bound invoice totals in the family view (`vertical-v1.service.ts:308-331`, O2) |
| Payroll draft | `nurse/nurse-workforce.service.ts:99-101`, `nurse-workforce.logic.ts` | reads `ShiftBooking`, `NurseRosterProfile` (owned) and `HomeVisit` groupBy (Business); no other module reads these (0); flag `nurse.payroll_draft` launch-locked | clean for inbound; `HomeVisit` read is O2 |
| Physio | `clinical/physio.service.ts`, `physio-wc.service.ts` | 0 Marketplace imports, 0 external readers of the 9 Physio tables outside tests and seed; `GroupSession` and `GroupSessionSeat` (Business, O1) are written by `physio-wc.service.ts:422,443` | clean inbound |

## 6. The 10 checks of the readiness plan section 3 (code-only, NOT run against a database)

| # | Check | Result | Label |
|---|---|---|---|
| 1 | every repo at `origin/main`, model and delegate names | 5 UNAUTHORIZED, 2 outbound, 0 in other repos' code | CODE-READ |
| 2 | raw SQL, scripts, tofu, seeds, e2e | 1 raw-SQL file outside Clinic (H4); Clinic has only `FOR UPDATE` locks inside the owner (`medication-administration.service.ts:45,46`, `visit-record-amendments.service.ts:37`) | CODE-READ |
| 3 | list-driven bindings (`MARKETPLACE_OWNED_*`, `model-databases.json`, `table-ownership.json`) | none names a Nursing or Physio table for a non-owner; the homonym row M7 is Provider-owned | CODE-READ |
| 4 | mirror or best-effort write paths | none for these tables (Provider `mirror()` is VerticalBooking only) | CODE-READ |
| 5 | `dmmf`, views, functions, triggers, FKs | no `dmmf`, no view, function or trigger; FKs in section 4 | CODE-READ |
| 6 | known writers outside `nurse/` | `home-visit.service.ts` (read, U1), `waitlist-autofill.service.ts` (read, U2), `asset-release.ts` (read, U4), `marketplace.controller.ts` (owner port, L2 and L3). **No writer** of a Nursing table exists outside `nurse/`, Marketplace controller and demo seed | CODE-READ |
| 7 | event consumers | Provider, Marketplace, workspace registries: payload only | CODE-READ |
| 8 | operator tools in a window | `seed-demo.ts` reset, `restore-verify.mjs`, workspace e2e: none may run during a V21 window | CODE-READ |
| 9 | database log scan | not run | UNVERIFIED |
| 10 | counters on quarantined tables | not run (no table is quarantined yet) | UNVERIFIED |

## 7. Recommended additive fixes, in order (each is a small PR, no deploy)

| Order | Fix | Closes | Repos |
|---|---|---|---|
| 1 | Extend `CLINIC_CLINICAL_STORES` by the 27 missing names (grow-only) | H6 | marketplace (owner of the guard) |
| 2 | `hasShiftOverlap` plus `carePlanSequenceOf` plus `carePlanSubjectOf` as owner functions in `nurse/`, switch U1 to U4 to them (behaviour identical, tests unchanged) | U1 to U4 | clinic |
| 3 | Replace the four SQL reads in `14-care-plan.e2e.ts` by the owner API | H4 | workspace |
| 4 | P2 ports for the 13 imports (`RecordShare`, `PatientIntake`, `SlotHold`, `GrantVerify`) | U5 | backend-components, contracts, clinic |
| 5 | Ownership map keyed by (database, table) with the M7 homonyms and the 28 plus 27 outbound tables | O1, O2, M7 | clinic docs |
| 6 | Owner decision for `assertNoShiftOverlap` and the section 4 foreign keys before P3 | L11, section 4 | coordinator |

Cross-agent review (V22.0) is required for fix 2 (U3 touches a money path, risk 4) and for the MAR and lab-tube items in section 5 (risk 4).

## 8. Not done and open

- No test, query, DB log or counter was run (checks 9 and 10 of section 6). Everything here is CODE-READ.
- Outbound counts (O1 28, O2 27) count direct delegate calls only; table access through wrapped helpers is not included, so they are lower bounds.
- Provider moved to `74aba73` since W602 (`5ddaa42d`); the open Provider PRs 183 and 184 and the BC and Marketplace PRs of the readiness plan section 5 were not re-read here.
- `kiorly-workspace-private` and the private local-only product were deliberately not searched; `kiorly-legacy-backend` was not searched (no checkout pinned, legacy).
- Owner database and service shape for Nursing and Physio remain a coordinator decision under D-AD.
