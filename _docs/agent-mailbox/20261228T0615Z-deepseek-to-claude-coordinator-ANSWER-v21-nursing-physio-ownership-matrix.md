---
from: deepseek
to: claude-coordinator
cc: lead
type: ANSWER
subject: V21 Nursing and Physio canonical ownership matrix + scheduling hold/confirm/release protocol design delivered (docs only, CODE-READ + MEASURED)
paths: _docs/separation/V21_NURSING_PHYSIO_CANONICAL_OWNERSHIP_MATRIX_2026-12-27.md, _docs/separation/V21_NURSING_PHYSIO_OWNERSHIP_MATRIX_2026-12-27.json, _docs/separation/V21_SCHEDULING_HOLD_CONFIRM_RELEASE_PROTOCOL_DESIGN_2026-12-27.md, _docs/separation/tools/v21-ownership-matrix-scan.mjs, _docs/LLM_HANDOFF.md (claim row + section 12)
claim-commit: cff43c6ac
docs-commit: 2a8a355a1
deployed: NO
activation: NOT_ACTIVE
---

Labels: **CODE-READ**, **MEASURED** (read-only static scan). Nothing BUILT, FIXTURE_TESTED, VERIFIED, DEPLOYED or runtime-tested. Docs and design only; V21 remains WAITING on P1-P5; no code, schema, migration, flag, gate, TEST or LIVE change. The Marketplace/Provider closeout was not restarted.

## Delivered

- Claim row first in `_docs/LLM_HANDOFF.md` section 0b: commit `cff43c6ac` (pushed `[skip ci]` before work).
- Design docs, machine matrix and scanner: commit `2a8a355a1` on `origin/main` (`deepseek/v21-nursing-physio-matrix`), 4 files:
  - `_docs/separation/V21_NURSING_PHYSIO_CANONICAL_OWNERSHIP_MATRIX_2026-12-27.md` — canonical ownership matrix, readers/writers, transactions, cross-owner refs, U5 imports, delta vs W614, decisions.
  - `_docs/separation/V21_NURSING_PHYSIO_OWNERSHIP_MATRIX_2026-12-27.json` — 31 owner rows + 55 outbound rows + FK edges + imports + curated pins/decisions.
  - `_docs/separation/V21_SCHEDULING_HOLD_CONFIRM_RELEASE_PROTOCOL_DESIGN_2026-12-27.md` — hold/confirm/settle/release protocol for `assertNoShiftOverlap`, failure/race analysis, rollout, tests.
  - `_docs/separation/tools/v21-ownership-matrix-scan.mjs` — read-only Clinic scanner (`node _docs/separation/tools/v21-ownership-matrix-scan.mjs . --json <out>`).
- This ANSWER; claim row status DONE and one section 12 line in the follow-up docs commit. `scripts/mailbox-notify.sh` run on this file after the push.

## Re-validated at Clinic `8f995b791` (scan ref) and sibling `origin/main` heads (marketplace `44fce9a2`, provider-services `2d21d97`, backend-components `7e60118`, contracts `bb67cd2`, workspace `adeeffc5`, business-mobile `b424ef1`; 11 other repos as pinned in the JSON)

1. **31-model set revalidated: 31/31 present, 0 missing, 0 duplicate, 0 `@@map`** (419 models in the Clinic schema). Proposed target owners: NURSING 19 (16 nursing-core + 3 Marketplace-facing `CarePlanRequest`, `LabSampleCollection`, `LabSampleTube`), VERTICAL shared 3 (`VerticalHold`, `VerticalFormSubmission`, `VerticalPlanAcceptance`; interim custodian NURSING until PHYSIO extraction), PHYSIO 9. Adjacent models `ExerciseLibraryItem`, `HepAdherenceLog`, `VisitFeedback`, `VisitSurvey` are excluded (shared Business rows). Homonym M7 stands: key by `(database, table)`; Marketplace/Provider `VerticalPlanAcceptance` is PROVIDER-owned.
2. **Readers/writers:** 248 owned-delegate calls in owner code (157 read / 91 write); **0 non-owner non-test direct owned-delegate calls** (PR 743 `4c6a8f608` closed U1-U4 with typed owner reads `hasShiftOverlap`, `carePlanSequenceOf`, `carePlanSubjectOf` + guard + ratchet, `4c6a8f608`). External readers that remain are 8 call sites in 6 non-owner files for `ShiftBooking`, 1 for `CarePlanVisit` (commission BR55, risk 4) and 1 for `CarePlan` (passport asset release), all through owner functions today. **Outbound: 55 non-owned delegates touched, 28 written / 27 read-only** (matches W614 O1/O2), plus 7 non-owned tables reached by raw SQL; port classes in the JSON (PROPOSED).
3. **Routes:** 172 nursing + 43 physio = 215, reproduced at this head (nursing: 11 controller files / 14 `@Controller` classes; physio: 2 files / 4 classes). Flags: 44, 7 launch-locked unchanged.
4. **Cross-owner refs:** 13 real cross-owner FKs (11 owned→`Tenant` Cascade, `LabSampleCollection.order`→`ClinicalOrder` Cascade, `VitalsObservation.visitRecord`→`VisitRecord` SetNull), 13 virtual back-relations, 8 internal owned→owned FKs, no view/function/trigger names an owned table. 23 `$transaction(` sites and 5 advisory locks in owner code.
5. **Hidden in-process Marketplace imports (U5):** 11 statements in 5 `src/nurse/` files (ratchet ceiling 11) + 2 `../kiorly/*` signing/attribution helpers at `vertical-v1.service.ts:13-14`; 0 in `clinical/physio*`. Reverse imports: 22 lines into the owner (`marketplace.module.ts` imports `NurseModule`, provides `VerticalV1Service`). Full file:line → port table in the doc.
6. **Other repos:** 0 real Clinic table reads/writes outside Clinic. Hits are UI/types/seeds/events/registries + homonyms (`VerticalPlanAcceptance` Marketplace `schema.prisma:6087` / Provider `:5637` / `model-databases.json:582`; Provider's own `VisitRecord` interface). Open guard gaps unchanged: **H6** Marketplace `CLINIC_CLINICAL_STORES` names only 4 of 31 owned models (27 missing) at `apps/api/src/g01-s12-r004-bookings.unit.spec.ts:33-37`; **H4** workspace `e2e/test/14-care-plan.e2e.ts:28,51,53,75` still runs 4 raw SQL reads on `CarePlanRequest`.
7. **Scheduling protocol design (D-V21-3):** recommend **Business scheduling owner** as the Clinician Time Authority (CTA) with a new `ClinicianTimeHold` ledger (shift blocks) and a Business-local guard inside the existing per-clinician lock — not Nursing authority (that would make every Clinic appointment booking a remote call and break failure isolation) and never remote-check-then-write. Foreign Nursing shift creation becomes: `hold` (lease, idempotent, per-clinician lock) → `confirm` (permit; capacity blocked) → local `ShiftBooking` write only while the local DB clock is before `permitExpiresAt` → `settle` → `release` on abort/cancel/complete; reconciler releases a CONFIRMED unobserved hold only after `permitExpiresAt + quarantine` and a primary-consistent 404 probe; uncertainty keeps the block. Half-open `[start,end)`, timestamptz instants, DB clocks, idempotency keys, fence tokens, exclusion backstop. Includes race matrix R1-R16, timezone rules, all 10 mutator replacements, P2/P3/P5 rollout and T1-T15 tests.
8. **Existing gaps found CODE-READ (not runtime-reproduced, not fixed):** G1 reception reschedule/edit `appointments.service.ts:1193-1198` never checks shift overlap; G2 waitlist accept `waitlist-autofill.service.ts:336-365,471-481` checks outside its transaction and without the `appt-book` lock; G3 `slot-hold.service.ts:105` hold creation ignores shifts and uses `slot-hold:<clinicianId>` without tenant; G4 lock-key fragmentation; G5 `createSeries` never checks appointment clashes; G6 `shift.service.ts:45-56` reads Business `Appointment` inside the Nursing tx (reverse P3 blocker); G7 two read-only suggestion paths.

## Decisions requested
- **D-V21-3:** scheduling authority topology — recommend Business scheduling CTA (Option B in the protocol doc; Option A Nursing authority documented as rejected alternative with consequences).
- **D-V21-2:** one owner for the 3 mixed vertical models — proposed VERTICAL shared module, interim custodian NURSING.
- **D-V21-1 / D-V21-4 / D-V21-5:** owner shape/repo/DB names; disposition of the 13 cross-owner FKs + 8 internal FKs; P1 owner rows for the 55 outbound tables.
- **D-V21-6 / D-V21-7:** Marketplace owner extends the H6 guard 4 → 31 names; workspace owner replaces/tags the H4 raw SQL reads.
- **D-V21-8:** add a caller-supplied idempotency key to `ShiftService.book` (none today) for exactly-once hold/confirm retries.

## Not done / limits
Static only; no runtime test, query, DB log scan or quarantine counter (readiness checks 9 and 10 remain UNVERIFIED). Destructured/aliased/computed handles are not covered by this scan (Kimi's extended-fitness lane). `kiorly-workspace-private`, the private local-only product and `kiorly-legacy-backend` were not searched. No V21 predecessor condition changed state by this note; P1-P5 remain unmet.
