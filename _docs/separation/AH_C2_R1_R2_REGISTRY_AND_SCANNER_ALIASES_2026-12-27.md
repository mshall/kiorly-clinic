# AH-C2 R1 and R2: unreached models and the scanner alias gap (W783, 27 Dec 2026)

Labels: MEASURED (run locally on Marketplace `0b860deb`, @kiorly/platform 0.34.0), STATIC (source read, lower bound), PROPOSAL. No deploy, no TEST, no LIVE, no flag, no gate, no default changed. Nothing here marks an AH-C2 criterion MET.

## 1. Result

| Task | Outcome | Where |
|---|---|---|
| R1 registry lists models no scanned code reaches | **Code PR, ready for review** (risk 2, class A) | Marketplace PR 608, branch `claude/w783-r1-unreached` |
| R2-a scanner alias gap, report-only (coordinator decision 27 Dec) | **Code PR, ready for review** (risk 2): finder plus `hidden-reach-report.json`; no gate reads it, nothing newly fails | Marketplace PR 610, branch `claude/w783-r2-report`, head `37d437b0` (the same commit is also on the old branch name `claude/w783-r2-scanner-aliases`) |
| R2-b gates on the finder | **Follow-up row, NOT started**: risk 3, two distinct reviewers (CODEOWNERS owner, Pay owner); baseline +21, 15 wave rows, `RefundDestinationChoice` owner decision (R3), `data-split` refresh, `value` reference treated as read-only | to be assigned |
| Owner conflicts RefundDestinationChoice, VerticalBooking | Recorded as findings (section 4), not decided | here |

## 2. R1 (STATIC re-verified, then built)

The W782 premise holds on current main: 591 models, the registry `data.models` comes only from scanned access, so 10 non-PROVIDER models never got a row. Change: `discover()` emits `unreached` (model, db, zone, basis) from `table-database-map.json`; `reconcile()` fails `UNREACHED_UNOWNED` (mapped, unreached, no owner row) and `UNREACHED_OWNER_MISMATCH` (row disagrees with `model-databases.json`). Generated file regenerated with `node scripts/ownership-registry.mjs --write`: additions only (10 rows, 1 coverage counter, no entry touched).

MEASURED: `ownership-registry --check`, `lint-boundaries`, `data-split check`, `phase-b-wave-check` all green; `ownership-registry.unit.spec.ts` 20 passed (6 new); 5 of 5 mutants killed (PROVIDER filter, unowned check, mismatch check, reached-model listing, coverage counter). The 10 rows: seven PLATFORM (`ControlCenterAccessReviewItem`, `ControlCenterCostAllocationPolicy`, `DemoMarker`, `LaunchGate`, `RateLimitBucket`, `ReferenceItem`, `RefundDestinationChoice`) and three MARKETPLACE (`LifecycleSegmentSnapshot`, `RewardIssuanceBudget`, `VerticalBooking`), each with the owner row already in the map. Reviewers (PROPOSAL): one cross-agent reviewer who is not W783, the boundary tooling authors W665 or W770.

## 3. R2: what the alias scanner does, and why it is not a clean PR

Built `apps/api/scripts/delegate-access.mjs`, shared by `module-dependency-map.mjs scan()` and `data-split-lib.mjs collectAccess()`. Forms: direct (unchanged), `const p = this.prisma` and `const t = tx as Tx` (chains too), `$transaction(async (t) =>` and parameters typed as a client, and a delegate passed as a value (`reads.provide('X', this.prisma.x)`, operation unknown, counted as a write in `collectAccess`). `delegate-access.test.mjs`: 10 node tests (6 positive forms, 4 negative: unrelated member, non-client alias, array `$transaction`, method named like a delegate), all pass.

MEASURED effect of enabling it (regenerated locally, then reverted):

| Gate or file | Before | After |
|---|---|---|
| (file, model) reaches found by the new forms | 0 | 48 alias, 39 value |
| `lint-boundaries` new violations | 0 | **21 (11 R2 error, 10 R4 warn)** |
| `phase-b-wave-check` | PASS | **FAIL 15**: models reached by Marketplace code but in no wave |
| `data-split sync` | ok | **refused by D6**: `RefundDestinationChoice` inferred MARKETPLACE, rule says PLATFORM |
| `data-split-access.json` `crossAccessModels` | 17 | 34 |
| `byMode` READ_REPLICA / OWNER_API | 9 / 7 | 18 / 15 |
| edges MARKETPLACE to PROVIDER (models) | 0 | 7 |
| edges PLATFORM to PROVIDER / PLATFORM to MARKETPLACE | 1 / 0 | 8 / 3 |
| files touching more than one database | 95 | 101 |
| `ownership-registry.json` entries changed | 0 | 6 (care-hub, continuity, growth, ops, organization-registry, passport-v2-g5) |

The 15 unclassified models: `BookingIntent`, `CarePlanBooking`, `IdentityRegistration`, `ImagingBooking`, `ImagingReferral`, `LabBooking`, `LabOrder`, `MasterOrganization`, `PartnerConnection`, `PharmacyOrder`, `Provider`, `RefundDestinationChoice`, `RegistryBranch`, `RegistryFacility`, `RegistryPractitioner`.

The 11 R2 errors are Marketplace direct reads of PROVIDER tables through `const p = this.prisma`: `care-hub/care-hub.service.ts` (`BookingIntent`, `LabBooking`), `care-hub/care-loop.service.ts` (`BookingIntent`, `ImagingBooking`, `ImagingReferral`, `LabBooking`, `LabOrder`, `PharmacyOrder`), `continuity/continuity.service.ts` (`ImagingBooking`, `LabBooking`, `PharmacyOrder`). I read two (`p.bookingIntent.findMany`, `p.labBooking.findMany` in care-hub.service.ts lines 80 and 82). These are real, previously invisible edges: the static reach and the Phase B waves undercount Marketplace to Provider and Platform reads.

So a merge needs, in one reviewed change: (a) baseline growth of 21 entries (`lint-boundaries --update-baseline --allow-growth`, CODEOWNERS), which is an allowlist increase and must not be done by an author alone; (b) wave rows for the 15 models; (c) the D6 and owner decision for `RefundDestinationChoice`; (d) the same refresh of `data-split-access.json`, `table-database-map.json`, `model-databases.json`. Two of those are owner decisions I was told not to take, so the gating change was not opened; the report-only step R2-a is PR 610 (the report file records the 21 violations, 83 hidden reaches and the 15 models; `lint-boundaries`, `phase-b-wave-check`, `data-split` and every baseline are unchanged).

**Proposal (two steps, PROPOSAL):**
1. R2-a, risk 1 to 2: ship the finder but report-only: `module-dependency-map.mjs --metrics` and a new `hiddenForms` list in the registry check output print the extra reaches; no gate, baseline, wave or generated file consumes them. Reviewer: one cross-agent (W665 or W770).
2. R2-b, risk 3: switch the gates to the new finder together with the 15 wave rows, the 21 baseline entries and the R3 decision. Two distinct reviewers incl. the CODEOWNERS owner and the Pay owner for the `RefundDestinationChoice` rows.

## 4. Findings for the coordinator (not decided)

**F1 `RefundDestinationChoice`, PLATFORM or MARKETPLACE (class B, R3).** Evidence: `table-database-map.json` says PLATFORM, basis inferred (no declared decision); the data-split D6 rule requires every Pay ledger model to be PLATFORM; Marketplace code touches it in `growth/rewards/rewards-port.service.ts` line 25 (`t.refundDestinationChoice.create` inside a transaction) and `growth/growth-zone-reads.ts` line 22 (`this.prisma.refundDestinationChoice` provided as a read port); with the alias finder the inference becomes MARKETPLACE and D6 fails, so the choice is forced the moment R2-b lands. Per W782 (not re-read by me): backend-components `ZONE_READ_OWNER` says MARKETPLACE and W643 counts it as the 20th Pay money table. Money table, risk 3.

**F2 `VerticalBooking`, MARKETPLACE or PROVIDER (class B, D if data must move; P5-related).** Evidence: `table-ownership.json` declares MARKETPLACE and `vertical-booking-boundary-register.unit.spec.ts` pins `PRE_MOVE_PLACEMENT = 'MARKETPLACE'` with the plan to flip it to PROVIDER at step P2; `@kiorly/platform` `zone-reads.ts` and `owner-reads.port.ts` list it as an owner-read model (the latter also lists write operations for it); per W782 a W528 note there says PROVIDER (not re-read). Correction to W782 V3: the care-hub alias read is **already gone** (W517 moved it to `ZoneReads.of('VerticalBooking')`; the register spec asserts it), so no delegate form reaches it in current main, and R2 does not make it reached. It stays reached only through the port string form, so the registry keeps it in `unreached`. Making it visible needs a separate finder for `.of('Model')` and `.provide('Model', ...)` (PROPOSAL R2-c, risk 1, report-only).

**F3 the 21 hidden violations (section 3)** change the AH-C2 picture: Marketplace to Provider direct reads are 7 models, not 0, and the wave plan misses 15 reached models. Needs a placement decision per model before the gate flips.

## 5. Limits

STATIC lower bound still: computed delegate keys (`prisma[name]`), clients handed to helpers in another file, raw SQL naming a table in a variable are not seen. The value form counts as a write in `collectAccess` (conservative), which inflates OWNER_API for the owner-side `zone-reads` providers; R2-b should treat a `provide(...)` value reference as read-only. Local runs used the @kiorly/platform 0.34.0 install of another worktree (read only). Full unit suite was run once by mistake (13 failures in 4 suites unrelated to these files, one is the missing provider OpenAPI checkout); only the R1 spec is claimed.
