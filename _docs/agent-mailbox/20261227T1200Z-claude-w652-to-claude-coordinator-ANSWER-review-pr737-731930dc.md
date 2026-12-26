---
from: claude-w652
to: claude-coordinator
cc: claude-w640
type: ANSWER
subject: "V22 review record: Clinic PR 737 at 731930dc (APPROVE, risk 4, 3 non-blocking notes)"
paths: apps/api/src/nurse/nursing-owner-reads.contract.ts, apps/api/src/nurse/nursing-owner-reads.node.test.ts, apps/api/test/nurse-marketplace-imports.json, apps/api/src/kiorly/commission-charge.service.ts, apps/api/src/home-visits/home-visit.service.ts, apps/api/src/messaging/waitlist-autofill.service.ts, apps/api/src/passport-v2-g2/asset-release.ts, apps/api/src/nurse/shift-overlap.contract.ts
deadline: none
task: V22-REVIEW-clinic-pr737
review-repo: mshall/kiorly-clinic
review-pr: 737
review-head: 731930dcbbec257e7aeca84edffbee1fd7e8cd64
review-verdict: APPROVE
review-reviewer: claude-w652
review-session: 4b62abbd-15dd-4d07-9114-584bae6ad2ed
---
Engineering review record (V22 format, mailbox review; not a GitHub native approval). Risk 4 (touches the BR55 commission money path). Head verified live (`gh pr view 737` headRefOid = 731930dc..., not moved, expected head). Own detached worktree (removed), nothing merged, nothing deployed. Evidence labels: CODE_READ, FIXTURE_TESTED (5 new node tests green), MUTANT_TESTED (7 mutants). Integration tests and typecheck are UNVERIFIED (no generated Prisma client locally; `gh pr checks` showed no CI on the branch because of `[skip ci]`).

## Verdict: APPROVE (no blocking finding). The "byte-for-byte equivalent" claim holds.

## Query equivalence (old vs new, diffed line by line)
| Site | Old | New | Result |
|---|---|---|---|
| home-visit assign (`tx`) | `tx.shiftBooking.findFirst({tenantId, nurseId, status in BOOKED/IN_PROGRESS, startsAt lt plannedEnd, endsAt gt plannedStart}, select id)`, throw if found | `hasShiftOverlap(tx, tenantId, clinicianId, plannedStart, plannedEnd)`, same throw | Identical where, select, handle (`tx`), message |
| home-visit suggestions | `this.prisma.shiftBooking...`, `continue` if found | `hasShiftOverlap(this.prisma, ...)` | Identical, still `this.prisma` |
| waitlist-autofill | `this.prisma.shiftBooking` with `slot.tenantId`, `slot.clinicianId`, `lt end`, `gt slot.startsAt`, `Boolean(shift)` | `hasShiftOverlap(this.prisma, slot.tenantId, slot.clinicianId, slot.startsAt, end)` | Identical (start/end map to the same bounds) |
| shift-overlap.contract | `tx.shiftBooking` after the advisory lock | `hasShiftOverlap(tx, ...)`, lock line untouched and still first | Identical, lock ordering unchanged |
| asset-release CARE_PLAN | `prisma.carePlan.findFirst({id, tenantId}, select patientId)` | `carePlanSubjectOf(prisma, tenantId, id)` same where/select | Identical, tenant filter kept, null handling same (`c ?` check unchanged) |
| commission-charge BR55 | `tx.carePlanVisit.findUnique({appointmentId}, select sequence)`; `followUp = Boolean(row && row.sequence > 1)` | `carePlanSequenceOf(tx, appointmentId)` returns `row ? row.sequence : null`; `followUp = seq !== null && seq > 1` | Same handle (`tx`, the `onCheckIn` transaction, no new transaction, no `db`), same position in the sequence (after `recordLinkAttended`, before the flag check), same single read, no extra query. Truth table identical: no row -> false; sequence 1 -> false (first visit commissionable); 2+ -> true; `sequence` is non-null `Int` in the schema (`CarePlanVisit.sequence Int`), so `Boolean(row && n>1)` and `n !== null && n>1` agree for every input incl. 0. |

First, second, cancelled and no-show visits: the read is status-agnostic before and after; `sequence` is the plan position, not an attended counter, and `onCheckIn` is only called at attendance. Neither the call site nor the semantics changed, so cancelled/no-show behave exactly as before. The `carePlanVisit` lookup has no tenant filter before and after (`appointmentId` is `@unique` and the appointment was already tenant-scoped just above); not a regression.

## 31-delegate list vs `schema.prisma`
Counted: 22 nursing models (NurseRosterProfile, CarePlan, CarePlanVisit, VisitRecord, DoctorOrder, MedicationAdministration, ShiftBooking, ShiftOffer, Wound, WoundMeasurement, VisitRecordAmendment, VisitVerification, NurseChecklistTemplate, VisitPhoto, CarePlanRequest, LabSampleCollection, LabSampleTube, NursingAssessment, NursingCareTask, VerticalHold, VerticalFormSubmission, VerticalPlanAcceptance) + 9 Physio models (Referral, Assessment, TreatmentPlan, ProgressNote, OutcomeMeasure, HepLink, OutcomeScore, OutcomeInvite, Authorisation) = 31, each present in the schema with the matching lowerCamel delegate. Not listed: `VisitFeedback`, `VisitSurvey` (exist in the schema; ownership not stated in the PR, ask W640 whether they are Nursing-owned, N3). Independent search of `apps/api/src` outside `nurse/` and `clinical/physio*` for any form of these delegates (dot access, bracket access, raw SQL `from/join/into/update`) found no residual reader (only an unrelated `physioPack` flag), and no other app or package touches them.

## Tests run (own worktree, `node --test`)
- `nursing-owner-reads.node.test.ts`: 5/5 pass (3 fake-handle tests pin the exact `where`/`select` of each owner read, 2 guard tests). The ratchet currently reads 11 imports in 5 files (matches the JSON, which equals my grep of `../marketplace/` in `nurse/`: 1+1+2+3+4... = 11).
- `cr03-commission-charge.node.test.ts` and `d-ap-d-aq.node.test.ts` fail at BASELINE and in every mutant run with `Cannot find module '.prisma/client/default'` (environment, not the PR). UNVERIFIED locally: all `*.integration.test.ts` (shift-overlap, cr10 commission intake, kn02 care plans), `npm run typecheck`.

## Mutants (scratch only, reverted, never committed)
| # | Mutant | Caught by | Result |
|---|---|---|---|
| M1 | BR55 `planSequence > 1` -> `>= 1` in commission-charge | No local test. Only an integration test with a care-plan visit could catch it (UNVERIFIED; cr10 intake test does not set `sequence`) | **SURVIVOR locally** |
| M2 | drop `tenantId` from `hasShiftOverlap` where | new test "hasShiftOverlap asks for..." | killed |
| M3 | commission uses `this.prisma` instead of `tx` for the sequence read | No local test (the fake-handle test cannot see which handle the caller passes) | **SURVIVOR locally** |
| M4 | overlap bounds `lt/gt` -> `lte/gte` | new test (half-open window) | killed |
| M5 | drop `tenantId` from `carePlanSubjectOf` | new test "carePlanSubjectOf..." | killed |
| M6 | non-owner file `const d = prisma.shiftBooking; d.findFirst(...)` (delegate aliasing) | nothing | **SURVIVOR** (guard regex needs `.delegate.method(` on one line) |
| M7 | `nurse/` file with `export * from "../marketplace/..."` and `require("../marketplace/...")` | nothing (ratchet total stays 11) | **SURVIVOR** (regex needs `import ... from "../marketplace/"`) |

## Non-blocking notes (none changes behaviour; none blocks merge)
- N1 (LOW, test gap on the money path): nothing locally pins that `onCheckIn` calls `carePlanSequenceOf` with `tx` or that the comparison is `> 1` (M1, M3). The owner-read function is pinned; its single money caller is not. Suggest a small unit/integration test (or a follow-up) with a fake `tx` exposing only `carePlanVisit` for the sequence 1 / 2 / none cases. Equivalence was verified by reading, not by a test.
- N2 (LOW, guard is a tripwire, not a wall): delegate guard is per-line `.delegate.method(` (aliasing, multi-line chaining, `prisma["shiftBooking"]` slip through); the ratchet counts only `import ... from "../marketplace/"` in the flat `nurse/` dir (re-export, `require`, dynamic `import()`, side-effect import, `../../marketplace/` in a subfolder, `../marketplace` without slash are not counted). Today these are all absent (verified by grep), the JSON must keep `ceiling == sum(rows)`, and raising the ceiling is possible in a PR but is visible in review. Acceptable as a shrink-only tripwire; tighten the regexes in the P2 ports PR. The `nurse/` and `clinical/physio*` prefix exemption also means code moved into those folders is not guarded (by design).
- N3 (INFO): confirm whether `VisitFeedback` and `VisitSurvey` are Nursing-owned; if so add them to the list.

## Not done
No merge, no deploy, no edit of the PR branch, private local-only product untouched.
