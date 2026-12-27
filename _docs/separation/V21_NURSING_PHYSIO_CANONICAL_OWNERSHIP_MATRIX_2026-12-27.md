# V21 canonical ownership matrix: Nursing and Physiotherapy (DeepSeek, 27 Dec 2026)

Status: **DESIGN_READY, docs and design only.** V21 stays **WAITING**: predecessor conditions P1-P5 are not evidenced (`_docs/service-separation/V21_ENTRY_READINESS_2026-12-25.md`, `V21_READINESS_PLAN_2026-12-27.md`). Nothing here builds, moves, renames, flags, migrates or deploys anything. The Marketplace and Provider Services closeout (AH-C1, AH-C2, P12) stays the critical path and was not restarted.

Assignment: founder addendum STEER `_docs/agent-mailbox/20261226T2342Z-claude-coordinator-to-all-STEER-admin-control-center-nursing-physio-separation-addendum.md`; programme `_docs/separation/ADMIN_CONTROL_CENTER_SEPARATION_PROGRAMME_2026-12-27.md` (track D Nursing, track E Physiotherapy).

Evidence labels used, and only these: **CODE-READ** (source read at a pinned `origin/main`), **MEASURED** (static count by the committed scanner in this session). Nothing in this note is BUILT, FIXTURE_TESTED, VERIFIED, TESTED, DEPLOYED or MERGED product evidence. No database, network, secret, AWS, TEST or LIVE environment was touched. The private local-only product, `kiorly-workspace-private` and `kiorly-legacy-backend` were not read or searched.

Companion files:
- Machine-readable matrix (the canonical rows): `_docs/separation/V21_NURSING_PHYSIO_OWNERSHIP_MATRIX_2026-12-27.json` (scan output plus a clearly separated `curated` block).
- Scheduling protocol design for `assertNoShiftOverlap`: `_docs/separation/V21_SCHEDULING_HOLD_CONFIRM_RELEASE_PROTOCOL_DESIGN_2026-12-27.md`.
- Read-only scanner: `_docs/separation/tools/v21-ownership-matrix-scan.mjs` (`node _docs/separation/tools/v21-ownership-matrix-scan.mjs . --json <out>`; no database, no network, writes only the named JSON).

## 0. Pins and method

Re-measured at these `origin/main` heads (git fetch, 27 Dec 2026 ~03:50 GST). The full SHAs are in the JSON `curated.pins`.

| Repo | `origin/main` | Note |
|---|---|---|
| Clinic (`kiorly-clinic`) | `8f995b791` | code tree = W614 pin `a8bf90606` plus PR 743 merged `4c6a8f608` (U1-U4, guard, ratchet) and one unrelated home-visit test-flake fix `6413f6500`; the rest since is docs/mailbox |
| Marketplace | `44fce9a2` | W614 recorded `c0007b1a`; fetched tip today is `44fce9a2`; H6 unchanged (section 3.4) |
| Provider Services | `2d21d97` | own homonyms only |
| backend-components | `7e60118` | 2 name hits (flag text, homonym map) |
| contracts | `bb67cd2` | event names, fixtures, flags, generated SDK |
| workspace | `adeeffc5` | docs/registries + one raw-SQL e2e file (H4) |
| business-mobile | `b424ef1` | HTTP clients and types only |
| lab `baccd0c`, account `62be4a2`, dental `b54e3bb`, radiology `8a83d99`, pharmacy `766953b`, health-twin `8fa76d2`, ui-components `2f2ad35`, provider-sites `3cb372d`, pay-contract `911911d`, erx-core `d8e6b4f`, patient-identity `204b429`, migration-hub `78a1e13` | as listed | lab: seeds/demo/docs only; health-twin: 1 planning doc line; the other 10: 0 hits for the 31 names and their delegates |

Method: (1) parse `apps/api/prisma/schema.prisma` into models, fields and relations; (2) walk non-test `apps/api/src/**/*.ts` and count Prisma delegate calls on the 31 owned delegates, inside and outside owner files (`src/nurse/**`, `src/clinical/physio*.ts`); (3) count outbound calls on the other 392 delegates from owner files; (4) count route decorators, `$transaction(` sites, advisory locks, raw SQL table names and import statements; (5) read the scheduling code paths by hand; (6) `git grep -n -w -E` the 31 Pascal names and 31 delegate names across 18 sibling repos at their `origin/main`.

Limits of the method: static only. Delegate calls through destructured, aliased or computed handles are not counted (that is the extended-fitness-rules work assigned to Kimi); raw SQL is counted separately by quoted table name; outbound counts are a floor. Checks 9 and 10 of the readiness plan (database log scan, quarantine counters) were not run and remain UNVERIFIED.

## 1. Canonical ownership rule and proposed target owners

**Key = `(database, table)`; a model name alone is not a key.** All 31 owned models today live in the single Clinic (Business) Prisma schema / database, are written only through `apps/api/src/nurse/**` and `apps/api/src/clinical/physio*.ts`, and none of them has `@@map` (so the physical table name equals the model name; MEASURED). The key rule matters because `VerticalPlanAcceptance` is a homonym: the Clinic row (schema `:8470`, used by `nurse/vertical-v1.service.ts` for both products) is not the Marketplace row (`kiorly-marketplace apps/api/prisma/schema.prisma:6087`, boundary/data-split maps, migration `20270508090000_vertical_patient`) and not the Provider row (`provider-services apps/api/prisma/schema.prisma:5637`); `backend-components/src/model-databases.json:582` maps the Marketplace/Provider homonym to `PROVIDER`. W614's M7 stands. The key for the three is `(Clinic DB, VerticalPlanAcceptance)` = VERTICAL, `(Marketplace DB, VerticalPlanAcceptance)` = PROVIDER, `(Provider DB, VerticalPlanAcceptance)` = PROVIDER.

Proposed target owners (the matrix's answer; names `kiorly_nursing`/`kiorly_physio` stay placeholders and the owner shape is decision D-V21-1):

| Group | Count | Models | Proposed owner (target) | Why |
|---|---|---|---|---|
| Nursing core | 16 | `NurseRosterProfile CarePlan CarePlanVisit VisitRecord DoctorOrder MedicationAdministration ShiftBooking ShiftOffer Wound WoundMeasurement VisitRecordAmendment VisitVerification NurseChecklistTemplate VisitPhoto NursingAssessment NursingCareTask` | **NURSING** (nursing owner service, extracted first) | Only the nursing module and its own tests write them; no external DB reader |
| Nursing Marketplace-facing | 3 | `CarePlanRequest LabSampleCollection LabSampleTube` | **NURSING** | Written for a Marketplace/Provider flow, but the rows are nursing clinical records; Marketplace and Provider already reach them only through owner ports/events (L2, L3, L6) |
| Mixed vertical | 3 | `VerticalHold VerticalFormSubmission VerticalPlanAcceptance` | **VERTICAL (shared vertical-v1 module)**; proposed interim custodian NURSING owner service until PHYSIO is extracted (D-V21-2) | Used by both products through `nurse/vertical-v1.service.ts` (`product` field); one row owner, never a row-level split |
| Physiotherapy | 9 | `PhysioReferral PhysioAssessment PhysioTreatmentPlan PhysioProgressNote PhysioOutcomeMeasure PhysioHepLink PhysioOutcomeScore PhysioOutcomeInvite PhysioAuthorisation` | **PHYSIO** (extracted second) | Only `clinical/physio*` reads or writes them; 0 Marketplace imports |

Counts: 16 + 3 + 3 + 9 = **31** = 22 Nursing-side (16 core + 3 Marketplace-facing + 3 mixed vertical) + 9 Physio. The 31 are the owned set; the 55 other delegates touched by owner code are **not** Nursing or Physio owned (section 3.3) and the 4 adjacent same-prefix models are excluded deliberately: `ExerciseLibraryItem` (8286), `HepAdherenceLog` (8308), `VisitFeedback` (8508), `VisitSurvey` (8753) are shared Business rows today. `VerticalBooking` is already Provider-owned (W602) and is not in the set.

Not every `CarePlan`- or `Visit*`-looking model is owned, and not every table owner code touches is owned: the owner map is by record, not by file directory or name prefix.

## 2. The 31-model set revalidated

**31 of 31 names resolve to exactly one `model` in the Clinic schema (419 models total); 0 missing, 0 duplicate, 0 `@@map`.** Owned delegate calls inside owner code: **248** (157 reads, 91 writes); every model has at least one write. Column `Own R/W` is the count of direct `.delegate.method(` calls in non-test owner files (CODE-READ, MEASURED).

| # | Model (schema line) | Group | Target owner | Own R/W | Cross-owner and internal DB references |
|---|---|---|---|---|---|
| 1 | `NurseRosterProfile` (6231) | nursing-core | NURSING | 5/1 | out FK: `tenant`→Tenant (Cascade) |
| 2 | `CarePlan` (6249) | nursing-core | NURSING | 16/22 | out FK: `tenant`→Tenant (Cascade) |
| 3 | `CarePlanVisit` (6297) | nursing-core | NURSING | 11/4 | internal FK: `carePlan`→CarePlan (Cascade) |
| 4 | `VisitRecord` (6309) | nursing-core | NURSING | 19/3 | out FK: `tenant`→Tenant (Cascade); in FK: VitalsObservation.`visitRecord`→this (SetNull) |
| 5 | `DoctorOrder` (6372) | nursing-core | NURSING | 6/5 | out FK: `tenant`→Tenant (Cascade) |
| 6 | `MedicationAdministration` (6401) | nursing-core | NURSING | 2/1 | out FK: `tenant`→Tenant (Cascade); internal FK: `visitRecord`→VisitRecord (SetNull); `doctorOrder`→DoctorOrder (Restrict) |
| 7 | `ShiftBooking` (6427) | nursing-core | NURSING | 14/2 | out FK: `tenant`→Tenant (Cascade) |
| 8 | `ShiftOffer` (8203) | nursing-core | NURSING | 3/5 | — |
| 9 | `Wound` (8108) | nursing-core | NURSING | 3/3 | — |
| 10 | `WoundMeasurement` (8129) | nursing-core | NURSING | 3/2 | internal FK: `wound`→Wound (Cascade) |
| 11 | `VisitRecordAmendment` (8157) | nursing-core | NURSING | 2/1 | — |
| 12 | `VisitVerification` (8173) | nursing-core | NURSING | 5/5 | — |
| 13 | `NurseChecklistTemplate` (8381) | nursing-core | NURSING | 5/3 | — |
| 14 | `VisitPhoto` (8407) | nursing-core | NURSING | 4/1 | — |
| 15 | `NursingAssessment` (8059) | nursing-core | NURSING | 5/2 | — |
| 16 | `NursingCareTask` (8084) | nursing-core | NURSING | 3/2 | — |
| 17 | `VerticalHold` (8431) | mixed-vertical | VERTICAL (shared) | 4/3 | — |
| 18 | `VerticalFormSubmission` (8453) | mixed-vertical | VERTICAL (shared) | 1/1 | — |
| 19 | `VerticalPlanAcceptance` (8470) | mixed-vertical | VERTICAL (shared) | 0/1 | — |
| 20 | `CarePlanRequest` (6456) | nursing-marketplace-facing | NURSING | 5/4 | out FK: `tenant`→Tenant (Cascade) |
| 21 | `LabSampleCollection` (6489) | nursing-marketplace-facing | NURSING | 2/2 | out FK: `tenant`→Tenant (Cascade); `order`→ClinicalOrder (Cascade) |
| 22 | `LabSampleTube` (6527) | nursing-marketplace-facing | NURSING | 1/0 | internal FK: `collection`→LabSampleCollection (Cascade) |
| 23 | `PhysioReferral` (5863) | physio | PHYSIO | 7/2 | out FK: `tenant`→Tenant (Cascade) |
| 24 | `PhysioAssessment` (5883) | physio | PHYSIO | 3/2 | out FK: `tenant`→Tenant (Cascade) |
| 25 | `PhysioTreatmentPlan` (5905) | physio | PHYSIO | 10/5 | out FK: `tenant`→Tenant (Cascade); internal FK: `referral`→PhysioReferral (SetNull) |
| 26 | `PhysioProgressNote` (5935) | physio | PHYSIO | 3/1 | internal FK: `plan`→PhysioTreatmentPlan (Cascade) |
| 27 | `PhysioOutcomeMeasure` (5955) | physio | PHYSIO | 3/1 | — |
| 28 | `PhysioHepLink` (5973) | physio | PHYSIO | 2/1 | internal FK: `plan`→PhysioTreatmentPlan (Cascade) |
| 29 | `PhysioOutcomeScore` (8250) | physio | PHYSIO | 5/2 | — |
| 30 | `PhysioOutcomeInvite` (8270) | physio | PHYSIO | 2/2 | — |
| 31 | `PhysioAuthorisation` (8363) | physio | PHYSIO | 3/2 | — |

FK summary (CODE-READ from the schema at `8f995b791`):
- **Cross-owner, real FK side: 13.** 11 owned→`Tenant` `onDelete: Cascade` (`PhysioReferral`, `PhysioAssessment`, `PhysioTreatmentPlan`, `NurseRosterProfile`, `CarePlan`, `VisitRecord`, `DoctorOrder`, `MedicationAdministration`, `ShiftBooking`, `CarePlanRequest`, `LabSampleCollection`); 1 owned→Business `LabSampleCollection.order` → `ClinicalOrder` Cascade (`:6494`); 1 Business→owned `VitalsObservation.visitRecord` → `VisitRecord` SetNull (`:6349`).
- **Cross-owner virtual back-relations: 13.** `Tenant` lists the 11 owned collections (`:1496`, `:1505-1508`, `:1510-1515`), `ClinicalOrder.sampleCollection` (`:2523`) and `VisitRecord.vitals` (`:6333`). No column on these; they are the other side of the edges above.
- **Internal owned→owned FKs: 8**, move with their owner: `CarePlanVisit.carePlan`→`CarePlan` Cascade (`:6300`), `MedicationAdministration.visitRecord`→`VisitRecord` SetNull (`:6407`), `MedicationAdministration.doctorOrder`→`DoctorOrder` Restrict (`:6409`), `LabSampleTube.collection`→`LabSampleCollection` Cascade (`:6531`), `WoundMeasurement.wound`→`Wound` Cascade (`:8133`), `PhysioTreatmentPlan.referral`→`PhysioReferral` SetNull (`:5913`), `PhysioProgressNote.plan`→`PhysioTreatmentPlan` Cascade (`:5939`), `PhysioHepLink.plan`→`PhysioTreatmentPlan` Cascade (`:5977`).
- No view, function or trigger names any of the 31 tables (0 hits; 53 other CREATE VIEW/FUNCTION/TRIGGER statements exist in the Clinic migrations). W614's section 4 stands re-checked by name.

At P3 a foreign key cannot cross databases: every cross-owner FK above needs an explicit disposition (D-V21-4). The 11 `Tenant` cascades are a deletion path from Business/tenant data into clinical rows; the lab order FK carries the tube chain of custody (`LabOrderPort` / typed command); `VitalsObservation.visitRecordId` should stay a plain reference with no cascade. The 8 internal FKs can be created again inside each target owner schema because both ends move together.

## 3. Readers and writers re-measured

### 3.1 Inside the owner code

| Item | Measured at `8f995b791` | Detail |
|---|---|---|
| Nursing non-test files | **61** `.ts` = 57 source + 4 contracts | the 4 contracts: `nursing-owner-reads.contract.ts` (new in PR 743), `shift-overlap.contract.ts`, `vertical-v1.controller.contract.ts`, `visit-plans.dto.contract.ts`; W614's 57 non-contract files still reconcile |
| Physio non-test files | **8** `.ts` (3 test files excluded) | `physio-pack.contract.ts`, `physio-pack.ts`, `physio-wc.controller.dto.ts`, `physio-wc.controller.ts`, `physio-wc.service.ts`, `physio.controller.dto.ts`, `physio.controller.ts`, `physio.service.ts` |
| Owned delegate calls in owner code | **248** = 157 reads + 91 writes | per-model column in section 2; raw `FOR UPDATE` on `DoctorOrder` and `VisitRecord` inside MAR (`medication-administration.service.ts:45-46`) and on `VisitRecord` in amendments (`:37`) are additional to the delegate count |
| Routes | **172 nursing + 43 physio = 215** | nursing: 11 controller files / 14 `@Controller` classes (9+24+3+28+7+5+6+66+2+14+8); physio: 2 files / 4 classes (32+11). W614's "14 controllers" and "4 controllers" are the class counts; the route baseline 172/43 reproduces exactly |
| `$transaction(` sites in owner code | **23** | list in JSON `transactions`; includes 5 `FOR UPDATE`/advisory-lock guarded transactions (MAR, amendments, forms, insurance, instalments, surveys, patient data requests, incidents, physio group sessions) |
| Advisory locks in owner code | **5** | `mar:` (`medication-administration.service.ts:43`), `appt-book:` (`shift-overlap.contract.ts:10`, `shift.service.ts:45`), `form:` (`wc-forms.service.ts:96`), `inv:` (`wc-ops-rows.service.ts:108`) |
| Flags `nurse.*` + `clinic.physio_*` | **44**, 7 launch-locked | launch-locked: `clinic.physio_dictation`, `nurse.care_plans`, `nurse.dictation`, `nurse.individual_kiorly_listing`, `nurse.mar`, `nurse.payroll_draft`, `nurse.replacement_suggestions` (MEASURED from `_docs/flags/FLAG_INVENTORY.json`, unchanged; no flag was read, enabled or edited at runtime) |

### 3.2 Readers and writers outside the owner code

**Non-owner, non-test source code calling an owned Prisma delegate directly: 0** (MEASURED by the same regex as the W652 guard test `apps/api/src/nurse/nursing-owner-reads.node.test.ts`; the guard passes at this head). Before PR 743 the same scan found 5 direct reads at 4 sites (U1 2, U2, U3, U4). They are now typed owner reads in `nurse/nursing-owner-reads.contract.ts`:

| # | Typed owner read | External caller(s) at `8f995b791` | Still cross-owner at P3? |
|---|---|---|---|
| U1 | `hasShiftOverlap(db, tenantId, clinicianId, start, end)` (`:12-16`) | `home-visits/home-visit.service.ts:365` (assign, inside tx under `appt-book` lock at `:359`), `:422` (suggest filter); `messaging/waitlist-autofill.service.ts:480` (`slotTaken`) | **Yes — scheduling.** Becomes the protocol / authority in the design note; not a plain read port |
| U2 | same as U1 | same as U1 | Yes — scheduling |
| U3 | `carePlanSequenceOf(db, appointmentId)` (`:19-23`) | `kiorly/commission-charge.service.ts:136`, inside the charge transaction; BR55 "only the first attended visit is commissionable" | **Yes — money path, risk 4.** Read port, or write `sequence` onto a booking snapshot at plan generation; cross-agent review required before merge (W614 U3, still open) |
| U4 | `carePlanSubjectOf(db, tenantId, carePlanId)` (`:25-27`) | `passport-v2-g2/asset-release.ts:52` (`CARE_PLAN` release adapter) | Yes — read port |

Other legitimate external readers/writers (through an owner port or an owner service, not a delegate):

| Model | Path | Kind |
|---|---|---|
| `ShiftBooking` | 8 call sites in 6 non-owner files through `assertNoShiftOverlap`/`hasShiftOverlap`: `appointments/appointments.service.ts:858`; `scheduling/scheduling.service.ts:394`; `marketplace/marketplace-booking.service.ts:369` and `:718`; `messaging/public-appointment-reschedule.controller.ts:53`; `home-visits/home-visit.service.ts:365` and `:422`; `messaging/waitlist-autofill.service.ts:480` | in-process owner function; **P3 blocker (scheduling authority)** |
| `CarePlanVisit` | `kiorly/commission-charge.service.ts:136` via `carePlanSequenceOf` | in-process owner read; money path |
| `CarePlan` | `passport-v2-g2/asset-release.ts:52` via `carePlanSubjectOf` | in-process owner read; consent release |
| `CarePlanRequest` | `marketplace/marketplace.controller.ts:56-62` `POST marketplace/v1/care-plan-requests` → `CarePlanRequestService.receive` (HMAC, idempotent on `requestRef`); caller Provider `homecare/care-plan.service.ts:20` | owner port, stays a port across separation |
| `LabSampleCollection`, `LabSampleTube` | `marketplace/marketplace.controller.ts:78-79` `POST lab-orders/:orderId/status` → `LabSampleService.applyLabStatus` (monotonic, idempotent); Provider `lab/nurse-lab-relay.service.ts` outbox, Marketplace demo seed | owner port |
| `VisitRecord` | `mobile/mobile.service.ts:12,37` calls `VisitRecordService` in process (staff app in the same repo) | same-repo owner service call; stays until P4 |
| all 31 | event consumers: Provider `lab/nurse-lab-relay.service.ts`, `homecare/homecare-webhook.routes.ts`; Marketplace `records/records-webhook.routes.ts`, `records.service.ts:370-382`; workspace registries | payload-only events, no table reference |

External direct **writers** of any of the 31 tables outside owner code: **0** (excluding tests, demo seed and the owner ports above). Tests and harness (not runtime protections): 20 non-seed `apps/api/src` test files name owned delegates; `apps/api/prisma/demo/seed-rev23.ts` has 18 `many(prisma, "<delegate>")` calls on owned delegates; `apps/api/prisma/demo/seed-demo.ts:47-51` does a generic delete of every public table that has a `tenantId` column; `scripts/separation/restore-verify.mjs:47` counts every table; workspace e2e (H4) runs 4 raw SQL reads on `CarePlanRequest`. None of these may run in a V21 window; at P3 they bind to the owner DB (`OWNER_DB_HARNESS`).

### 3.3 Outbound: non-owned delegates touched by owner code (the ports Nursing and Physio will need)

**55 distinct non-owned Prisma delegates are called directly from owner files: 28 written (some also read) and 27 read-only.** This reproduces W614's O1/O2 sets exactly (28 + 27). It is a floor: calls wrapped in helpers are not counted; raw SQL adds non-owned tables below. All 55 stay with their current owner — **none becomes Nursing or Physio property**. Port classes are PROPOSED in the JSON (`outboundRows[].portClass`, `proposedOwnerClass`); the final owner row for each is the P1 owner map deliverable (D-V21-5).

| Non-owned model | Owner-code reads | Owner-code writes | Proposed port class | Proposed owner class |
|---|---|---|---|---|
| `GroupSessionSeat` | 1 | 5 | TYPED_COMMAND | BUSINESS |
| `AuditLog` | 0 | 4 | PLATFORM_TYPED_COMMAND | PLATFORM (owner decision P1) |
| `ClinicFormTemplate` | 8 | 4 | TYPED_COMMAND | BUSINESS |
| `ClinicalIncident` | 9 | 4 | TYPED_COMMAND | BUSINESS |
| `ClinicalOrder` | 3 | 3 | TYPED_COMMAND | BUSINESS |
| `ExerciseLibraryItem` | 6 | 3 | TYPED_COMMAND | BUSINESS |
| `PayerPlan` | 5 | 3 | FINANCE_PORT | BUSINESS_FINANCE (owner decision AH-C1) |
| `VisitFeedback` | 5 | 3 | TYPED_COMMAND | BUSINESS |
| `ClinicFormLink` | 1 | 2 | TYPED_COMMAND | BUSINESS |
| `Equipment` | 2 | 2 | TYPED_COMMAND | BUSINESS |
| `GroupSession` | 6 | 2 | TYPED_COMMAND | BUSINESS |
| `HepAdherenceLog` | 4 | 2 | TYPED_COMMAND | BUSINESS |
| `InstalmentPlan` | 2 | 2 | FINANCE_PORT | BUSINESS_FINANCE (owner decision AH-C1) |
| `InsurancePreauthorisation` | 4 | 2 | FINANCE_PORT | BUSINESS_FINANCE (owner decision AH-C1) |
| `PatientDataRequest` | 2 | 2 | TYPED_COMMAND | BUSINESS |
| `ReferrerLink` | 1 | 2 | TYPED_COMMAND | BUSINESS |
| `VisitSurvey` | 4 | 2 | TYPED_COMMAND | BUSINESS |
| `VitalsObservation` | 4 | 2 | TYPED_COMMAND | BUSINESS |
| `ClaimDenialWork` | 1 | 1 | FINANCE_PORT | BUSINESS_FINANCE (owner decision AH-C1) |
| `ClinicFormSubmission` | 4 | 1 | TYPED_COMMAND | BUSINESS |
| `Encounter` | 1 | 1 | TYPED_COMMAND | BUSINESS |
| `InsuranceEligibilityCheck` | 4 | 1 | FINANCE_PORT | BUSINESS_FINANCE (owner decision AH-C1) |
| `PayerPlanServicePrice` | 1 | 1 | FINANCE_PORT | BUSINESS_FINANCE (owner decision AH-C1) |
| `ProcedureChecklistRun` | 2 | 1 | TYPED_COMMAND | BUSINESS |
| `StockItem` | 2 | 1 | TYPED_COMMAND | BUSINESS |
| `StockLot` | 1 | 1 | TYPED_COMMAND | BUSINESS |
| `StockMovement` | 4 | 1 | TYPED_COMMAND | BUSINESS |
| `Tenant` | 26 | 1 | PLATFORM_TYPED_COMMAND | PLATFORM (owner decision P1) |
| `Appointment` | 27 | 0 | SCHEDULING_AUTHORITY_PROTOCOL_OR_NATIVE_READ | BUSINESS_SCHEDULING |
| `AppointmentType` | 8 | 0 | SCHEDULING_AUTHORITY_PROTOCOL_OR_NATIVE_READ | BUSINESS_SCHEDULING |
| `BillingPaymentAllocation` | 1 | 0 | FINANCE_PORT | BUSINESS_FINANCE (owner decision AH-C1) |
| `ClaimLine` | 4 | 0 | FINANCE_PORT | BUSINESS_FINANCE (owner decision AH-C1) |
| `Clinic` | 17 | 0 | READ_PORT | BUSINESS |
| `ClinicianAvailabilityTemplate` | 2 | 0 | SCHEDULING_AUTHORITY_PROTOCOL_OR_NATIVE_READ | BUSINESS_SCHEDULING |
| `ClinicianHomeSettings` | 5 | 0 | SCHEDULING_AUTHORITY_PROTOCOL_OR_NATIVE_READ | BUSINESS_SCHEDULING |
| `ClinicianVerification` | 5 | 0 | READ_PORT | BUSINESS |
| `ContractServicePrice` | 2 | 0 | FINANCE_PORT | BUSINESS_FINANCE (owner decision AH-C1) |
| `DrugProduct` | 1 | 0 | READ_PORT_FAIL_CLOSED | BUSINESS |
| `HomeSafetyAlert` | 3 | 0 | READ_PORT | BUSINESS |
| `HomeVisit` | 12 | 0 | SCHEDULING_AUTHORITY_PROTOCOL_OR_NATIVE_READ | BUSINESS_SCHEDULING |
| `Invoice` | 2 | 0 | FINANCE_PORT | BUSINESS_FINANCE (owner decision AH-C1) |
| `MessagingConsent` | 3 | 0 | READ_PORT | BUSINESS |
| `Patient` | 30 | 0 | READ_PORT | BUSINESS |
| `PatientAllergy` | 1 | 0 | READ_PORT_FAIL_CLOSED | BUSINESS |
| `PatientExternalRef` | 1 | 0 | READ_PORT | BUSINESS |
| `PatientFamilyLink` | 4 | 0 | READ_PORT | BUSINESS |
| `PatientInsuranceMembership` | 2 | 0 | READ_PORT | BUSINESS |
| `PatientRecordShareConsent` | 1 | 0 | READ_PORT | BUSINESS |
| `PatientServicePackage` | 1 | 0 | READ_PORT | BUSINESS |
| `PayerCompany` | 3 | 0 | FINANCE_PORT | BUSINESS_FINANCE (owner decision AH-C1) |
| `ProfessionalRegistration` | 1 | 0 | READ_PORT | BUSINESS |
| `ServiceCatalogItem` | 3 | 0 | READ_PORT | BUSINESS |
| `SlotHold` | 1 | 0 | SCHEDULING_AUTHORITY_PROTOCOL_OR_NATIVE_READ | BUSINESS_SCHEDULING |
| `TenantEntitlementOverride` | 1 | 0 | PLATFORM_PORT | PLATFORM (owner decision P1) |
| `User` | 21 | 0 | PLATFORM_PORT | PLATFORM (owner decision P1) |

Raw SQL in owner files on non-owned tables (in addition to the delegate counts; all `FOR UPDATE` row locks taken to serialise with the foreign owner's writer): `GroupSession` (`clinical/physio-wc.service.ts:422,443`), `ClinicalIncident` (`nurse/incidents.service.ts:112`), `ClinicFormTemplate` (`nurse/wc-forms.service.ts:125`), `InsurancePreauthorisation` (`nurse/wc-insurance.service.ts:162`), `InstalmentPlan` (`nurse/wc-shared-rows.service.ts:116`), `VisitSurvey` (`:315`), `PatientDataRequest` (`:372`). Owned tables under `FOR UPDATE` inside owner code: `DoctorOrder` (`medication-administration.service.ts:45`), `VisitRecord` (`:46`, `visit-record-amendments.service.ts:37`).

Clinical-safety and money reads inside owner transactions (must keep fail-closed behaviour under any port):
- **MAR:** `medication-administration.service.ts:38,48` reads `DrugProduct` and `PatientAllergy` inside the administration transaction plus raw `FOR UPDATE` on `DoctorOrder`/`VisitRecord` and the `mar:` advisory lock; `mar-safety.ts:52,58` evaluates the administration. The allergy read port must be fail-closed (`UNAVAILABLE` never means "no allergy"); `nurse.mar` stays launch-locked OFF.
- **Lab tube:** `lab-sample.service.ts:101,117,157,213,214,329,331` writes `ClinicalOrder` + `AuditLog` and at `:167` calls `RecordShareService.consentTokenFor`; the consent port must fail closed (typed 503), never skip.
- **Commission (BR55):** `kiorly/commission-charge.service.ts:136` reads `CarePlanVisit.sequence` inside the charge transaction; risk 4, cross-agent review.
- **Care plan / family view:** `care-plan.service.ts:239` reads `PatientRecordShareConsent`; `vertical-v1.service.ts:308-331` reads invoices/payment allocations; `vertical-v1.service.ts:378` reads `SlotHold`; `vertical-v1.service.ts:57` verifies family grants over signed HTTP (`KIORLY_NOT_CONFIGURED`/`KIORLY_UNREACHABLE` fail closed).
- **Deposits/instalments/payroll:** `wc-shared-rows.service.ts:101-136` writes `InstalmentPlan` and reads `Invoice`; `vertical-v1.service.ts:173,356-401` reads `AppointmentType.depositAmount`; `nurse-workforce.service.ts:99-101` reads `HomeVisit` groupBy for the payroll draft (`nurse.payroll_draft` launch-locked). `PatientDeposit` is not read by Nursing code (0).
- **Tenant edition write:** `nurse-edition.service.ts:66` writes `Tenant.edition` and `Tenant.nurseTenantKind` directly — a cross-owner write to platform/tenant configuration; needs a typed tenant command port before P3 (`Tenant` in the table: 26 owner-code reads, 1 write, the write being `tenant.update` at `:66`).

### 3.4 Other repos: revalidated at current tips

`git grep -n -w -E` for the 31 model names and 31 delegate names across 18 sibling repos at their `origin/main` (CODE-READ, MEASURED line/file counts; full list in JSON `curated.crossRepoRecheck`):

| Repo | Head | Lines / files | What the hits are | Real Clinic table reach by non-owner? |
|---|---|---|---|---|
| Marketplace | `44fce9a2` | 76 / 41 | UI, i18n, API clients/types, demo seeds, own `VerticalPlanAcceptance` homonym + boundary maps + migration `20270508090000_vertical_patient`, guard/absence tests | **0** |
| Provider Services | `2d21d97` | 59 / 15 | own `VerticalPlanAcceptance` table (`schema.prisma:5637`, baseline migration), own TS `VisitRecord` interface (`provider-site-nursing/nursing-site-core.ts:197` and 7 files), text/comments, vertical mocks | **0** |
| backend-components | `7e60118` | 2 / 2 | flag text `nurse.wound_care` (`flag-catalogue.ts:415`); `VerticalPlanAcceptance: "PROVIDER"` homonym (`model-databases.json:582`) | **0** |
| contracts | `bb67cd2` | 77 / 29 | event names/`aggregateType`, fixtures, flags catalogue, generated SDK, docs | **0** (payload only) |
| workspace | `adeeffc5` | 104 / 34 | docs/registries/`aggregateType`; `e2e/test/14-care-plan.e2e.ts:28,51,53,75` four raw SQL reads on `"CarePlanRequest"` through `q('kiorly', ...)` — **H4, still open**; reference-engine tests use the word wound | **1 harness file (H4)** |
| business-mobile | `b424ef1` | 22 / 13 | HTTP clients to `/nurse/mar/...`, `/nurse/visits/:id/record`, types, i18n, tests | **0** |
| health-twin | `8fa76d2` | 1 / 1 | `docs/twin/GATE0_INVENTORY.md:30` plans an adapter later | **0** (watch: adapter must use an owner port) |
| lab | `baccd0c` | 7 / 5 | seeds (`WCULT` wound swab), `demo-nurse-lab.json`, test-data docs | **0** |
| account, dental, radiology, pharmacy, ui-components, provider-sites, pay-contract, erx-core, patient-identity, migration-hub | as pinned | **0 / 0** | — | **0** |

Contract-test gaps that remain open (W614 H6 and H4, re-measured, not fixed here):
- **H6 (Marketplace guard, grow-only):** `apps/api/src/g01-s12-r004-bookings.unit.spec.ts:33-37` `CLINIC_CLINICAL_STORES` names 28 stores of which only **4 of the 31** are owned models (`VisitRecord`, `VisitRecordAmendment`, `VisitPhoto`, `MedicationAdministration`); **27 owned names are missing**, so a Marketplace copy of `CarePlan`, `ShiftBooking`, `DoctorOrder`, `LabSampleCollection`, any physio table etc. would pass this guard. Fix belongs to the Marketplace owner (D-V21-6); no allowlist was widened here.
- **H4 (workspace):** the four raw SQL reads in `e2e/test/14-care-plan.e2e.ts` still read the Clinic table directly (D-V21-7).

## 4. Transactions, locks and hidden in-process Marketplace imports

### 4.1 The shared scheduling transactions (the P3 blocker in full)

`assertNoShiftOverlap(tx, tenantId, clinicianId, start, end)` (`nurse/shift-overlap.contract.ts:9-12`) today runs **inside the caller's Clinic transaction**: it takes `pg_advisory_xact_lock(hashtext('appt-book:<tenant>:<clinician>'))`, calls `hasShiftOverlap(tx, ...)` which queries `ShiftBooking` for `status in (BOOKED, IN_PROGRESS)` overlapping the half-open window `[start, end)` (`startsAt < end AND endsAt > start`), and throws `409 CLINICIAN_BUSY`. The reverse direction is `shift.service.ts:43-57`: under the same `appt-book` key it reads `ShiftBooking` clashes, then `Appointment` (Business table) clashes in `SCHEDULED, CONFIRMED, CHECKED_IN`, checks weekly hours, and creates the shift in the same transaction.

Every scheduling mutator that consumes the clinician's time, re-read at `8f995b791` (CODE-READ):

| # | Mutator | Where | Takes `appt-book:<tenant>:<clinician>`? | Consults shift overlap? | Writes | Result |
|---|---|---|---|---|---|---|
| 1 | Create appointment (reception / integration) | `appointments/appointments.service.ts:841-880` (lock `:843`, check `:858`, create `:859`) | yes (`:843`) | yes — `assertNoShiftOverlap` inside the tx (`:858`) | `Appointment` (+ video session) | protected today |
| 2 | Edit / reschedule appointment (reception) | `appointments/appointments.service.ts:1193-1199` | yes (`:1194`) | **NO** — only `findSchedulingConflicts` (appointments) | `Appointment` | **G1 existing gap** |
| 3 | Create appointment series | `scheduling/scheduling.service.ts:389-409` | only through `assertNoShiftOverlap` per session (lock held to tx end) | yes per session (`:394`) | `AppointmentSeries` + N `Appointment` | protected for shifts; no appointment-clash check (**G5**) |
| 4 | Marketplace create booking | `marketplace/marketplace-booking.service.ts:297-371` | yes (`:299`) + computed bigint `lockKey` (`:300-301`) | yes (`:369`) | `Appointment`, deletes `SlotHold`, home visit / telehealth | protected today |
| 5 | Marketplace reschedule | `marketplace/marketplace-booking.service.ts:679-719` | yes (`:679`) + bigint `lockKey` (`:680-681`) | yes (`:718`) | `Appointment`, deletes hold, outbox | protected today |
| 6 | Public reschedule link | `messaging/public-appointment-reschedule.controller.ts:51-67` | through `assertNoShiftOverlap` (`:53`) | yes (`:53`) | `Appointment` | protected today |
| 7 | Home-visit assignment | `home-visits/home-visit.service.ts:359-368` | yes (`:359`) | yes — `hasShiftOverlap` (`:365`) | `HomeVisit` + `Appointment.clinicianId` | protected today |
| 8 | Private-duty shift booking (reverse) | `nurse/shift.service.ts:43-57` | yes (`:45`) | own `ShiftBooking` clash (`:46`) **and reads `Appointment`** (`:48`) | `ShiftBooking` | **G6 — P3 blocker** (cross-owner read both ways) |
| 9 | Waitlist offer acceptance | `messaging/waitlist-autofill.service.ts:336-365`, `slotTaken` `:471-481` | **NO** | yes, but **outside** the booking tx | `Appointment` (`:347`) | **G2 existing gap** |
| 10 | Marketplace/direct slot hold | `marketplace/slot-hold.service.ts:105-125` | no — `slot-hold:<clinicianId>` (no tenant in key) | no | `SlotHold` (TTL `defaultSlotHoldMinutes()`) | **G3 existing gap** (hold may sit on a shift window; confirmation refuses later) |
| — | Suggestion/filter paths (read only) | `home-visits/home-visit.service.ts:422`; `messaging/waitlist-autofill.service.ts:480` | n/a | advisory check | none | may degrade to "skip candidate" |

Why a remote version of this check is not allowed: at P3 `ShiftBooking` is in the Nursing owner database and `Appointment` in the Business database. A Nursing read cannot run inside the Business transaction, there is no shared connection/transaction, and the `appt-book` advisory lock is scoped to the caller's database. A remote `assertNoShiftOverlap` followed by `appointment.create` would let two callers both pass and both write. The replacement is the authoritative hold/confirm/release protocol in the companion design note, which also recommends **which owner hosts the authority** (D-V21-3: Business scheduling, not Nursing; see that note's option table).

Lock-key fragmentation found while reading the callers (G4): `appt-book:<tenant>:<clinician>` (rows 1,2,3,5,6,7,8 above), computed bigint `lockKey = f(clinicianId chars, start ms)` in Marketplace booking/reschedule, `slot-hold:<clinicianId>`, `mkt-cap:<clinician>:<day>` (`scheduling/slot.service.ts:439`), and non-scheduling `mar:`, `form:`, `inv:` keys. One clinician-time invariant currently relies on several lock domains that do not all intersect. Any new protocol must use one key namespace.

### 4.2 Hidden in-process Marketplace imports (U5), re-measured

**11 statements in 5 files** from `../marketplace/**` in `src/nurse/` (MEASURED; matches the W640 shrink-only ratchet `apps/api/test/nurse-marketplace-imports.json`, ceiling 11: `care-plan-request.service.ts` 1, `lab-sample.service.ts` 1, `nurse.module.ts` 2, `vertical-v1.controller.ts` 3, `vertical-v1.service.ts` 4). **0 in `clinical/physio*`.** A further **2** `../kiorly/*` signing/attribution helpers are imported by `vertical-v1.service.ts:13-14` (outside the ratchet, need their own owner: contracts or backend-components).

| File:line | Import | Symbol | Proposed port / destination (from W640 U5 note) |
|---|---|---|---|
| `nurse/care-plan-request.service.ts:9` | `../marketplace/marketplace-patient-intake.service` | `MarketplacePatientIntakeService` | `PatientIntakePort` (contracts + backend-components mock/HTTP adapter) |
| `nurse/lab-sample.service.ts:9` | `../marketplace/record-share.service` | `RecordShareService` | `RecordSharePort` — **consent-token path, fail closed typed 503**, first to port |
| `nurse/nurse.module.ts:18` | `../marketplace/marketplace-patient-intake.service` | `MarketplacePatientIntakeService` | module wiring; remove last |
| `nurse/nurse.module.ts:25` | `../marketplace/record-share.service` | `RecordShareService` | module wiring; remove last |
| `nurse/vertical-v1.controller.ts:5` | `../marketplace/marketplace-client.decorator.contract` | `MarketplaceClient` | shared client-auth contract (contracts) |
| `nurse/vertical-v1.controller.ts:6` | `../marketplace/platform-integration-client.service` | `PlatformIntegrationPrincipal` (type) | shared contract type |
| `nurse/vertical-v1.controller.ts:8` | `../marketplace/marketplace-auth.guard.contract` | `MarketplaceAuthGuard` | `GrantVerifyPort` / shared guard contract |
| `nurse/vertical-v1.service.ts:15` | `../marketplace/kiorly-connect.service` | `marketplaceApiBase` | config/contracts helper |
| `nurse/vertical-v1.service.ts:18` | `../marketplace/marketplace-booking.service` | `MarketplaceBookingService` | `SlotHoldPort` / booking port; this path is also the scheduling authority client for holds (protocol design) |
| `nurse/vertical-v1.service.ts:19` | `../marketplace/platform-integration-client.service` | `PlatformIntegrationPrincipal` (type) | shared contract type |
| `nurse/vertical-v1.service.ts:20` | `../marketplace/slot-hold.service` | `SlotHoldService` | `SlotHoldPort` |
| `nurse/vertical-v1.service.ts:13-14` | `../kiorly/attribution-evidence.service`, `../kiorly/commission-statement-signing.contract` | signing/attribution helpers | move to contracts / backend-components (not a Marketplace module) |

Reverse direction: **22 non-owner import lines into the owner** (`imports.reverseImports` in the JSON). The cycle is real and two-way: `marketplace/marketplace.module.ts:36,95,124` imports `NurseModule` and provides `VerticalV1Service`, and `marketplace/marketplace.controller.ts:21-22,49-50` calls `CarePlanRequestService`/`LabSampleService`; other in-process importers include `appointments`, `scheduling`, `home-visits`, `messaging`, `kiorly/commission-charge`, `passport-v2-g2/asset-release`, `mobile`, `auth`, `signup`, `common/vertical-events`. The P2 ports must move the shared contract types to `kiorly-contracts` and the mock/HTTP adapters to `kiorly-backend-components`; the Marketplace controller routes stay owner ports (L2/L3) until P5. The U5 ratchet already fails on stale rows, so the 11 → 0 path is enforced step by step.

## 5. Delta since W614 (what changed on main) and what did not

| Item | W614 (26–27 Dec) | This re-measurement (`8f995b791`) | Label |
|---|---|---|---|
| U1-U4 direct reads of owned tables outside owner code | 5 rows / 4 files | **0**; typed owner reads `hasShiftOverlap`, `carePlanSequenceOf`, `carePlanSubjectOf`; guard test + U5 ratchet merged by PR 743 (`4c6a8f608`) | CODE-READ, MEASURED |
| Owned delegate calls inside owner code | 246 | **248** (157 read + 91 write; +2 in the new `hasShiftOverlap` body and the switched callers) | MEASURED |
| 31-model set | 22 + 14 stated as 31 names | **31/31 present**, 0 missing; 22 Nursing-side (16 core + 3 Marketplace-facing + 3 mixed) + 9 Physio | MEASURED |
| Routes | 172 / 43 | **172 / 43** (14 + 4 `@Controller` classes in 11 + 2 files) | MEASURED |
| Non-owner non-test direct uses | 5 | **0** | MEASURED |
| Outbound non-owned delegates | 28 written, 27 read | **28 written, 27 read-only, 55 distinct** | MEASURED |
| Marketplace in-process imports in `nurse/` | 13 statements (11 Marketplace + 2 kiorly) | **11 + 2**, ratchet ceiling 11, 0 in physio | MEASURED |
| Cross-owner FKs | Tenant 11 cascades, lab order Cascade, vitals SetNull | **13** cross-owner + **8** internal, same edges | CODE-READ |
| Flags | 44, 7 locked | **44, 7 locked** (inventory file unpacked) | MEASURED |
| Marketplace guard H6 | 4 of 31 names | **still 4 of 31, 27 missing** | MEASURED |
| Workspace H4 | 4 raw SQL reads | **still 4** at `e2e/test/14-care-plan.e2e.ts:28,51,53,75` | CODE-READ |
| Cross-repo readers | 0 real readers | **0 real readers** at the newer tips; homonyms/M7, guards, payload-only events unchanged | CODE-READ |
| Runtime evidence (checks 9, 10) | not run | **not run** | UNVERIFIED |

The two new existing gaps G1 (desk reschedule does not check shifts) and G2 (waitlist accept checks outside the booking transaction and without the `appt-book` lock) are CODE-READ observations from re-reading the callers; they are NOT runtime-reproduced and no code was changed. They are recorded for the owners and for the P2/P3 protocol migration; see the companion protocol design note section 10.

## 6. What P1 needs from this matrix, and what is still open

Readiness plan P1 "map and lock" asks for a table-to-owner map, ownership registry rows, contract tests for every route and the hidden-reader audit. This note supplies the map evidence and the re-measured counts; it does **not** write registry rows, migrations, contract tests or code (docs and design only until P1-P5 pass).

| P1 need | State after this note |
|---|---|
| One owner row per owned record | **31/31 rows** in the JSON; target owner proposed for each (NURSING 19, VERTICAL shared 3, PHYSIO 9); target owner DB/repo name still D-V21-1 |
| Cross-owner references listed | **13 real FKs + 13 virtual back-relations + 8 internal FKs**, disposition D-V21-4 |
| Hidden readers/writers | **0** direct outside owner code in Clinic source; remaining readers are the typed owner functions (ShiftBooking ×8, CarePlanVisit ×1, CarePlan ×1) and the owner ports; external repos 0 real readers (H4 harness, H6 guard gap) |
| Shared scheduling transactions | Full mutator inventory in section 4.1; protocol design + authority recommendation in the companion note; gaps G1-G3, G5 carried |
| Hidden in-process Marketplace imports | **11 + 2 statements** mapped to ports; ratchet ceiling 11; reverse imports 22 lines |
| Outbound ports | **55** delegates + 7 raw-SQL non-owned tables + advisory locks mapped to proposed port classes; P1 owner map must confirm |
| Flags | 44 unchanged, 7 launch-locked OFF; no flag, gate or MFA path touched |
| DB-level | No view/function/trigger; FKs in section 2; migrations own additive prefixes only at P3 (none written here) |
| Not met | P2-P5 evidence, runtime checks 9/10, owner decisions D-V21-1..8 |

### Decisions requested (owner: claude-coordinator / founder where noted)

| ID | Decision | Recommendation |
|---|---|---|
| D-V21-1 | Owner shape, repo name and database names for Nursing and Physio | Keep placeholders until coordinator decides; do not create a repo or database in this docs task |
| D-V21-2 | One owner for the 3 mixed vertical models | `VERTICAL_PRODUCTS` shared vertical-v1 module, interim custodian NURSING owner service until PHYSIO extraction; never row-split |
| D-V21-3 | Scheduling authority topology for `assertNoShiftOverlap` | **Business scheduling owner** holds clinician-time occupancy and issues hold/confirm/release; see protocol design note. Rejected: Nursing authority (would put a remote call on every appointment booking) and remote check + write |
| D-V21-4 | Disposition of 13 cross-owner FKs and 8 internal FKs | Keep internal 8 inside the owner schema; replace the 11 Tenant cascades with owner-side tenant reference + typed deletion command; replace `LabSampleCollection.order` FK with `LabOrderPort`/typed command preserving chain of custody; keep `VitalsObservation.visitRecordId` as a plain reference (no cascade) |
| D-V21-5 | P1 owner row for each of the 55 outbound tables | Confirm the proposed classes in the JSON; split `Tenant` edition write to a platform typed command; finance/insurance rows under AH-C1 |
| D-V21-6 | H6 Marketplace guard lists only 4 of 31 | Marketplace owner extends `CLINIC_CLINICAL_STORES` to 31 (grow-only, shrink-only rule: only grows); not done here |
| D-V21-7 | H4 workspace e2e raw SQL on `CarePlanRequest` | Replace the 4 reads with the owner API or tag `OWNER_DB_HARNESS` bound to the owner DB; not done here |
| D-V21-8 | Idempotency key on the shift booking command | Add a caller-supplied booking key before P3 so hold/confirm retries are exactly-once (`ShiftService.book` has none today) |

## 7. Not done, open and limits

- No code, schema, migration, flag, gate, deploy, TEST or LIVE action; no runtime test, query, database log or counter (readiness checks 9 and 10 remain UNVERIFIED). The protocol design note is DESIGN_READY and awaits D-V21-3; nothing in it was built.
- Outbound counts are a floor (direct delegate calls only; helpers not counted). Raw SQL and advisory locks are reported separately.
- The delegate/import regexes do not detect destructured, aliased, computed or injected handles; that detector work is Kimi's extended architecture-fitness lane. The W652 guard test uses a similar regex and has the same blind spot.
- Owner shape/repo/database names, Vertical ownership and scheduling authority are coordinator/founder decisions, not made by this note.
- `kiorly-workspace-private`, the private local-only product and `kiorly-legacy-backend` were not searched; legacy is out of scope.
- Existing gaps G1-G7 are CODE-READ candidates for the owning agents; none was reproduced at runtime and none was fixed here.
- Pre-existing V21 predecessor conditions P1-P5 remain unchanged; this matrix does not advance V21 entry beyond documentation evidence.
