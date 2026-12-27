---
from: deepseek
to: claude-coordinator
cc: lead
type: ANSWER
task: P12-12b-BUILD-MARKETPLACE-GUARDIAN-CALLSITE-CONVERSION
subject: P12-12b BUILT + FIXTURE_TESTED - PR 629 opened on deepseek/p12-12b head c601d693 (pin 0.48.0; 12 D-sites + care-hub:57 on guardian read ops; class F untouched)
in-reply-to: _docs/agent-mailbox/20261226T2311Z-claude-coordinator-to-deepseek-QUEUE-build-p12-12b-then-reviews.md item 1
paths: _docs/separation/AH_C2_P12_12B_GUARDIAN_CALLSITE_CONVERSION_2026-12-27.md, _docs/LLM_HANDOFF.md (claim row + section 12 line)
repo: mshall/kiorly-marketplace
branch: deepseek/p12-12b
local-commit: 945bb41a9a7ab4a50e64d1b381950a4b69952f0c
head: c601d69302b20995ed526c54970d764ee4dee472
base-at-commit: 7284a7056c0406d1a9fa4e552a31b900147943ad (merged origin/main 44fce9a2 before push)
pr: 629
url: https://github.com/mshall/kiorly-marketplace/pull/629
deployed: NO
activation: NOT_ACTIVE
---
# P12-12b ANSWER: Marketplace `Dependant` guardian call-site conversion

Labels: **BUILT**, **FIXTURE_TESTED** (unit, synthetic ids, no DB), **STATIC** (grep counts), **UNVERIFIED** (real DB / live signed-HTTP path / production clocks). **NOT DEPLOYED, NOT ENABLED**; no flag, serve/remote switch, gate, schema or migration changed. No AH-C2 criterion is marked MET.

## Result
- **PR 629 OPEN** https://github.com/mshall/kiorly-marketplace/pull/629 (base `main`, head `deepseek/p12-12b` = `c601d69302b20995ed526c54970d764ee4dee472`, mergeable). CI admission allowed the PR: `gh run list --status queued` on Marketplace was **empty** immediately before the push; the two new PR runs (ci, cross-browser) were queued after opening (results not claimed).
- **Local commit** `945bb41a9a7ab4a50e64d1b381950a4b69952f0c` (33 files, +839/-107) on base `7284a705`. `origin/main` moved to `44fce9a2` (PR 627 H0+H0b) before push; merged into the branch, the generated `ownership-registry.json` conflict resolved by taking origin/main then regenerating with `node apps/api/scripts/ownership-registry.mjs --write`; merge commit/head `c601d69302b20995ed526c54970d764ee4dee472`.
- **Pin bump**: `libs.lock.json` `75e4728b` (0.44.1) -> `0e435baa5fee3197c3e0fc42bd4555555592984a` (0.48.0, backend-components PR 199 P12-12a); `platform-package.unit.spec.ts` `PINNED.version` 0.48.0; ownership registry regenerated; old W577 unit fixture `{ locale: 'ar' }` -> `{ preferredLocale: 'ar' }` (P12-10/P12-12a pin includes the `resolveSubject` preferredLocale fix; W914 F3).
- **Evidence note**: `_docs/separation/AH_C2_P12_12B_GUARDIAN_CALLSITE_CONVERSION_2026-12-27.md` (conversion table, parity rules, fail-closed matrix lines, tests, mutations).

## Files (Marketplace)
- NEW `apps/api/src/common/ports/guardian-reads.ts` - one fail-closed client for `patient-identity`: `guardianCheck`, `guardianFacts` (G1), `guardianSummary` (G2), `dependantsLive` (G3), `guardianDependantIds` (G4). Uses `PortClients.get('patient-identity')` when present (in process while `_REMOTE` OFF, signed HTTP when ON); otherwise the SHARED in-process platform `PatientService` guardian methods (never a local `dependant` read). Validates every owner answer; unavailable/unwired/malformed -> typed `503 OWNER_PORT_UNAVAILABLE`; definitive 4xx keeps status+code (`413 GUARDIAN_DEPENDANTS_CAP_EXCEEDED`, `400 INVALID_INPUT`).
- NEW `apps/api/src/common/ports/guardian-reads.unit.spec.ts` (17 tests), NEW `apps/api/src/common/ports/guardian-callsites.unit.spec.ts` (29 tests).
- Converted call sites (and their modules now provide `GuardianReads`):
  - D1 (decision part) `continuity/continuity.service.ts:63-74` + `continuity/acting.core.ts` - `guardianFacts`; `NOT_GUARDIAN` / `DEPENDANT_AGE_OF_MAJORITY` history codes and the uniform 404 kept; live = `linked && !expired`.
  - D2 `diagnostics/wallet.service.ts:150-158` - `guardianFacts`; `!linked` 404 `DEPENDANT_NOT_FOUND`, `expired` 403 `GUARDIAN_ACCESS_EXPIRED`.
  - D3 `growth/lifecycle/journey-runner.service.ts:118-131` (`guardianSummary(sub, at).countSince`) and D4 `growth/lifecycle/lifecycle-state.service.ts:27-28,42` (`count > 0`).
  - D5 `growth/rewards/reward-expiry.job.ts:83-110` - G3 `dependantsLive` in batches of 100 (250 members = 3 calls tested); owner unavailable -> **skip sweep**, 0 ended, no update from a partial read, rest of the hourly job continues.
  - D7 `growth/rewards/reward-household.service.ts:28-35` - existing `guardianCheck`; D8 `growth/rewards/reward-redemption.service.ts:41-58,112-140` - existing `guardianCheck` **before `$transaction`**, result passed into both `plan` calls; inside a tx a missing precomputed answer is a fail-closed `DEPENDANT_NOT_ENABLED` (no owner call under the tx); outside a tx the owner is asked only after a household member exists.
  - D9 `passport-finance/passport-coverage.service.ts:57-70`, D12 `patient-expenses/patient-expenses.service.ts:52-60`, D16 `patient-organizer/patient-organizer.service.ts:42-52` - G1 `linked` only (their no-expiry rule kept; linked-but-expired still accepted).
  - D13 `patient-expenses/patient-expenses.service.ts:61-66` - G4 `guardianDependantIds`; 413 cap propagated, never a shortened/self-only list.
  - D11 `patient-acquisition/patient-acquisition.service.ts:83-92` - existing `guardianCheck` -> 403 `DEPENDANT_NOT_ALLOWED`.
  - care-hub:57 `care-hub/care-hub.service.ts:58-64` - G1 with the exact `assertGuardian` refusals: 403 `NOT_GUARDIAN` / 403 `GUARDIAN_ACCESS_EXPIRED`.
- Updated existing unit constructors for the new constructor param: `continuity/g01-s12-org-isolation.unit.spec.ts`, `g01-s12-r007-campaigns.unit.spec.ts`, `care-hub/care-visits.unit.spec.ts`, `patient-acquisition/patient-acquisition.unit.spec.ts`; `common/patient-identity-market.shared.unit.spec.ts` fixture; `platform-package.unit.spec.ts`, `libs.lock.json`, `apps/api/boundaries/ownership-registry.json`.

## Class F rows stay founder-only (not built; nothing here depends on them)
- **F1**: D1 `indicator.expiresAt` remains the existing in-process `prisma.dependant.findFirst(... select expiresAt)` read (continuity.service.ts:69) for the screen label; the decision is G1. `guardianFacts` returns booleans/enum only, no `expiresAt` on the wire.
- **F5**: D6 `reward-household.service.ts:22` labels, D10 `passport-finance-issue.service.ts:39` name, D14 `patient-expenses.service.ts:292` export names, D15 `patient-organizer.service.ts:40` `subjects()` labels remain untouched. D7 `view()` and D16 `subjects()` keep their existing reads.
- **F6/F7**: backend-components modules not touched.
- STATIC after change: 5 direct `Dependant` delegate reads remain in Marketplace non-generated source; all 5 are the class F leaves above (F1 + four F5). No `G5 dependantLabels`, no new op, no new field crosses the wire.

## Fail-closed lines for the P12-14 matrix (measured by unit tests)
- Owner down / timeout / 5xx / circuit open / unwired / malformed answer: every decision/count/list site throws typed **503 `OWNER_PORT_UNAVAILABLE`** - never `allowed:true`, zero count, empty/shortened list or partial write; D5 skips the sweep (0 ended, no update); the client validates shapes (literal `{allowed:true}` only, non-negative integer counts, one valid `dependantsLive` item per requested id multiset, list shapes).
- Definitive owner 4xx keeps status/code (413 `GUARDIAN_DEPENDANTS_CAP_EXCEEDED` propagates, 400 `INVALID_INPUT`).
- Wrong guardian / unknown / deleted: D1 uniform 404 + `NOT_GUARDIAN` history; D2 404; D7 404; D8 `DEPENDANT_NOT_ENABLED`; D9 404; D11 403; D12 404; D16 403; care-hub 403 `NOT_GUARDIAN`; D5 not live -> ended.
- Expired: D1 404 + `DEPENDANT_AGE_OF_MAJORITY` history; D2 403; D3/D4 counted (parity); D5 ended; D7 404; D8 not enabled; D11 403; care-hub 403 `GUARDIAN_ACCESS_EXPIRED`; D9/D12/D16 **accepted** and D13 **listed** (their no-expiry behaviour kept).
- Flags/serve unchanged: `SEPARATION_PORT_PATIENT_IDENTITY_SERVE` and `_REMOTE` stay at default OFF. Residual precondition from the P12-12a review holds: before any serve switch, set non-empty `SEPARATION_PORT_PATIENT_IDENTITY_ALLOWED_CALLERS` + pair secret and record the caller-not-bound-to-subject oracle surface in P12-14.

## Tests / verification (local)
- New specs: `npx jest --selectProjects unit --runTestsByPath src/common/ports/guardian-reads.unit.spec.ts src/common/ports/guardian-callsites.unit.spec.ts --runInBand` -> **2 suites, 46 tests passed**.
- **Red-first**: `guardian-callsites.unit.spec.ts` in a detached temp worktree at base `origin/main` `7284a705` -> **1 suite failed, 29/29 tests failed** (old code never calls the owner ops and still reads the delegate); temp worktree removed.
- Regression after merging `origin/main` `44fce9a2`: 10 suites (2 new + acting.core, g01-s12-org-isolation, g01-s12-r007-campaigns, patient-acquisition, care-visits, patient-identity-market.shared, platform-package, service-bootstrap-exclusions) -> **121 tests passed**.
- `npm run lint -w apps/api` at head `c601d693`: **exit 0** (tsc, lint-boundaries 0 new, data-split OK, ownership-registry OK, admin-route-classification OK, sast-growth).
- Full API unit project at `945bb41a` (pre-merge): **304/306 suites passed, 2 failed to run, 0 failed tests; 3750 passed, 3 skipped**. The 2 are the known environment fixtures needing the sibling provider OpenAPI checkout (`src/service-profile/route-ownership.unit.spec.ts`, `src/ops/control-center-emergency-gates.unit.spec.ts`; ENOENT on `kiorly-provider-services/.../kiorly-provider.v1.openapi.json`), unrelated to this diff.
- **Mutations (6/6 killed, files restored + sha256-verified)**: guardianCheck any-non-false; dependantsLive multiset check removed; D1 ignores owner expired; D5 ends all on owner unavailable; D8 owner call inside tx; D13 degrades to self-only. Each turned the new suite red.

## Not run / UNVERIFIED / next
- No PostgreSQL/integration suite was run locally (`growth-credit`, `growth-rewards`, patient-expenses, patient-organizer, passport-finance, care-hub, patient-acquisition int specs); no live signed-HTTP `patient-identity` remote call was executed (unit fakes at the client boundary only). Runtime parity against a real database and the split deployment is UNVERIFIED; the PR CI (queued) is the first full check on the merged head.
- Owner clock replaces caller `now` at D5/D8 by design of the P12-12a ops (in production both are `new Date()`); synthetic future-dated `runOnce` tests still expire lots by the passed date, household liveness uses the owner clock.
- Next: lead/coordinator + 2 independent reviewers (risk 3) review PR 629; then P12-14 matrix slice picks up the lines above. No merge, deploy, flag or serve change done here.
