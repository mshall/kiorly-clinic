# AH-C2 P12-12b: Marketplace `Dependant` call-site conversion to the `patient-identity` guardian read ops

Status: **BUILT + FIXTURE_TESTED (local; unit tests, synthetic ids, no database).** Not merged, not deployed, not enabled.
Work item: QUEUE item 1 of `_docs/agent-mailbox/20261226T2311Z-claude-coordinator-to-deepseek-QUEUE-build-p12-12b-then-reviews.md`.
Prerequisite: P12-12a MERGED (backend-components PR 199, `0e435baa5fee3197c3e0fc42bd4555555592984a`, `@kiorly/platform` 0.48.0).
Repo: `mshall/kiorly-marketplace`. Branch `deepseek/p12-12b`, worktree `_worktrees/kiorly-marketplace/deepseek-p12-12b`, base `origin/main` `7284a7056c0406d1a9fa4e552a31b900147943ad`.

Labels: **BUILT**, **FIXTURE_TESTED**, **STATIC** (grep counts), **UNVERIFIED** (runtime against a real database / split deployment / HTTP variant not executed here), **NOT MERGED / NOT DEPLOYED**. Nothing here asserts an AH-C2 criterion MET.

## 1. What changed

1. **Pin bump** to merged P12-12a: `libs.lock.json` platform ref `75e4728b` (0.44.1) -> `0e435baa5fee3197c3e0fc42bd4555555592984a` (0.48.0); `apps/api/src/platform-package.unit.spec.ts` `PINNED.version` -> `0.48.0`; `apps/api/boundaries/ownership-registry.json` regenerated with `node apps/api/scripts/ownership-registry.mjs --write` (generated file, not hand-edited). `@kiorly/platform` built from the pin by `node scripts/bootstrap.mjs` (0.48.0, 3925 tarball files).
2. **One Marketplace client for the guardian ops**: NEW `apps/api/src/common/ports/guardian-reads.ts` (`GuardianReads`, provided by each affected module). It exposes the P12-12a ops as typed methods:
   - `guardianCheck(sub, dependantId)` -> `{ allowed }` (existing op)
   - `guardianFacts(sub, dependantId)` -> `{ linked, expired, code }` (G1)
   - `guardianSummary(sub, since?)` -> `{ count, countSince? }` (G2)
   - `dependantsLive(ids)` -> `[{ id, live }]` (G3, 1..100 per call)
   - `guardianDependantIds(sub)` -> `[{ id, expired }]` (G4)
   It calls `PortClients.get('patient-identity').<op>(input)` when the process has `PortClients` (`runService('marketplace')` -> `serviceExtras` -> `ServicePortsModule`; in process while `SEPARATION_PORT_PATIENT_IDENTITY_REMOTE` is OFF, signed HTTP when ON). Without `PortClients` (plain `AppModule` in tests) it calls the same SHARED owner code in the platform `PatientService` guardian methods (mounted in process; identity core stays SHARED) - never a local `dependant` table read. **Fail-closed shape checks and error mapping live here once**: owner unavailable/timeout/5xx/circuit open/unwired/malformed answer -> `ApiError(503, 'OWNER_PORT_UNAVAILABLE', ..., { port: 'patient-identity', reason })`; a definitive owner 4xx keeps its status and code (`400 INVALID_INPUT`, `413 GUARDIAN_DEPENDANTS_CAP_EXCEEDED`); a missing or extra `dependantsLive` item is refused (never read as `live:false`); `guardianCheck` is `allowed === true` only.
3. **14 call sites converted** (12 D-sites + care-hub:57), listed in section 2. Every affected module now provides `GuardianReads` (`ContinuityModule`, `DiagnosticsModule`, `LifecycleModule`, `RewardsModule`, `PassportFinanceModule`, `PatientAcquisitionModule`, `PatientExpensesModule`, `PatientOrganizerModule`, `CareHubModule`). No new AppModule import, no new controller/route, no schema or migration.
4. **Class F rows stay founder-only; nothing built here depends on them**: F1, F5, F6, F7 untouched (section 3). No `G5 dependantLabels`, no field of a minor, no `expiresAt` on the wire.

## 2. Converted sites (op, parity rule, fail-closed line)

| Id | Site (Marketplace `apps/api/src/...`) | P12-12a op | Parity rule kept | Fail-closed line (owner down / slow / malformed / definitive refusal) |
|---|---|---|---|---|
| D1 (decision part) | `continuity/continuity.service.ts:63-74`, `continuity/acting.core.ts:36-69` | G1 `guardianFacts` via `guardians.guardianFacts(actorSub, dependantId)` | `linked` ignores expiry; `!linked` (unknown / another guardian / deleted) -> `NOT_GUARDIAN` written to access history; `linked && expired` -> `DEPENDANT_AGE_OF_MAJORITY` written to history; both answer the same uniform 404 `PERSON_NOT_AVAILABLE`; `indicator.expiresAt` unchanged (F1 local read, section 3); `AMBIGUOUS_PERSON` decided before any read | typed 503 `OWNER_PORT_UNAVAILABLE`, no timeline, no access-history write, never allowed |
| D2 | `diagnostics/wallet.service.ts:150-158` | G1 `guardianFacts` | `!linked` -> 404 `DEPENDANT_NOT_FOUND`; `expired` -> 403 `GUARDIAN_ACCESS_EXPIRED`; live -> `{ ownerSub: actor, dependantId, via: 'GUARDIAN' }` (owner clock; trimmed id) | typed 503, no wallet access, never a wrong 404 |
| D3 | `growth/lifecycle/journey-runner.service.ts:118-131` | G2 `guardianSummary(sub, at)` -> `countSince` | `dependantAdded = (countSince ?? 0) > 0`; `countSince` = rows created strictly after the anchor (`gt`), soft-deleted included (G2 parity) | throw stops `stopFacts`; no stop condition is guessed from a zero |
| D4 | `growth/lifecycle/lifecycle-state.service.ts:27-28,42` | G2 `guardianSummary(sub)` -> `count` | `hasDependants = count > 0`; count includes soft-deleted rows (D4 parity) | throw rejects `factsFor`/`refresh`; no stage is derived from a guessed false |
| D5 | `growth/rewards/reward-expiry.job.ts:83-110` | G3 `dependantsLive(ids)` in batches of 100 (<=10 calls for the 1000-member cap) | live = exists, not deleted, not expired (owner clock); every member not live is ended (`endedAt`), live members kept; empty member list makes no owner call | **skip sweep**: any failed/malformed batch logs a warning (code only) and returns 0; NO member is ended from a partial read; the rest of the hourly job continues |
| D7 | `growth/rewards/reward-household.service.ts:28-35` | existing `guardianCheck(owner, id)` | live link (guardianSub, not deleted, not expired = old filter) -> member enabled as `dep:<id>`; otherwise 404 `DEPENDANT_NOT_FOUND`, no write. The household `view` label read (F5) is unchanged | typed 503, no household member enabled |
| D8 | `growth/rewards/reward-redemption.service.ts:41-58,112-140` | existing `guardianCheck(sub, dependantId)` | `reserveForDeposit`: check runs **before** `$transaction` opens (owner clock), result passed into both `plan(...)` calls; inside a tx a missing precomputed answer is a fail-closed `DEPENDANT_NOT_ENABLED` (no owner call under the transaction); `quoteLines`/direct `plan` asks the owner only after a household member exists; no `dep` delegate read in `plan` | typed 503 before `$transaction` is entered: no reservation, no lock, no fallback |
| D9 | `passport-finance/passport-coverage.service.ts:57-70` | G1 `guardianFacts` | `linked` only (D9 has NO expiry rule today; `expired` ignored -> linked-but-expired still accepted); `!linked` -> 404 `DEPENDANT_NOT_FOUND`, no row; stored `dependantId` = canonical trimmed id | typed 503, no coverage row created |
| D11 | `patient-acquisition/patient-acquisition.service.ts:83-92` | existing `guardianCheck(sub, dependantId)` | allowed = linked and not expired (owner clock) = old `assertGuardian` rule; not allowed -> 403 `DEPENDANT_NOT_ALLOWED`; no dependantId -> no owner call | typed 503, the redemption does not continue |
| D12 | `patient-expenses/patient-expenses.service.ts:52-60` | G1 `guardianFacts` | `linked` only (D12 has NO expiry rule today); `!linked` -> 404 `PERSON_NOT_FOUND`; linked -> `dep:<id>` | typed 503, no expense created/modified |
| D13 | `patient-expenses/patient-expenses.service.ts:61-66` | G4 `guardianDependantIds(sub)` | self + every non-deleted link (expired included: no expiry rule today) as `dep:<id>`; 413 over the owner's 100 cap | typed 503 (or 413 cap) - never a truncated/self-only/empty list |
| D16 | `patient-organizer/patient-organizer.service.ts:42-52` | G1 `guardianFacts` | `linked` only (D16 has NO expiry rule today); linked -> canonical trimmed ref; `!linked` -> 403 `SUBJECT_NOT_AUTHORISED`; SELF never asks; `subjects()` label list (F5) unchanged | typed 503, no item created/changed under an unverified subject |
| care-hub:57 | `care-hub/care-hub.service.ts:58-64` | G1 `guardianFacts` | exact `assertGuardian` refusals: `!linked` -> 403 `NOT_GUARDIAN` ("Not a guardian of this dependant"); `expired` -> 403 `GUARDIAN_ACCESS_EXPIRED` ("Dependant reached age of majority"); live -> reminder created; no dependantId -> no owner call | typed 503, no reminder created |

Where the owner's clock replaces the caller's `now` (D5, D8 reserve, D2/D11 via the P12-12a ops): production jobs/requests use `new Date()` at the same moment; tests that pass a synthetic future job date to `runOnce` still expire lots by that date, while household-member liveness uses the owner clock (documented divergence of the owner-side ops, UNVERIFIED in production). D9/D12/D16 ignore `expired` to avoid the "stricter by accident" risk of W954 section 6.2.

## 3. Class F rows stay founder-only (untouched; nothing here depends on them)

STATIC after the change (`grep -E '\.dependant\.(findMany|findFirst|findUnique|findUniqueOrThrow|count|create|update|updateMany|upsert|delete|deleteMany)\b' apps/api/src --include='*.ts'`, excluding `*.spec.ts` and `prisma/generated`): **5 direct `Dependant` reads remain, every one a class F site left exactly as it was**:

| Remaining read | Class F row | Why it remains |
|---|---|---|
| `continuity/continuity.service.ts:69` `findFirst({ id, guardianSub, deletedAt: null }, select: { expiresAt: true })` | **F1** | D1's `indicator.expiresAt` on the screen. The **decision** is G1; the expiry label is not on the wire (`guardianFacts` returns booleans only). Founder-only; a P12-12c decision. |
| `patient-expenses/patient-expenses.service.ts:292` `findMany({ guardianSub }, select: { id, nameEn, nameAr })` | **F5** (D14) | names of minors for the CSV export |
| `patient-organizer/patient-organizer.service.ts:40` `findMany({ guardianSub, deletedAt: null }, select: { id, nameEn, nameAr })` | **F5** (D15) | label list (`subjects()`); `requireSubject` decision converted (D16) |
| `growth/rewards/reward-household.service.ts:22` `findMany({ id in ... }, select: { id, nameEn, nameAr, relationship })` | **F5** (D6) | household member labels in `view()`; `add()` converted (D7) |
| `passport-finance/passport-finance-issue.service.ts:39` `findUnique({ id }, select: { nameEn })` | **F5** (D10) | minor's name copied into the payment plan |

F6 (family-hub dependant facts) and F7 (bc dependant sides of W949 F1-F3) are in backend-components modules not touched by this PR. No `G5 dependantLabels`, no new port op, no new field crosses the wire; `guardianFacts` output is booleans + enum, `guardianSummary` counts, `dependantsLive` opaque id + boolean, `guardianDependantIds` opaque id + boolean. `SEPARATION_PORT_PATIENT_IDENTITY_SERVE` / `_REMOTE` are unchanged (both default OFF); no flag or gate value changed.

## 4. Fail-closed matrix lines for P12-14 (measured by the unit tests in this PR)

| Condition | D1 | D2 | D3 | D4 | D5 | D7 | D8 | D9 | D11 | D12 | D13 | D16 | care-hub:57 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| owner down / timeout / 5xx / circuit open / unwired | 503, no decision, no access write | 503, no access | rejects (no guessed zero) | rejects (no guessed stage) | skip sweep, 0 ended, job continues | 503, no write | 503 before `$transaction`; no reservation/lock | 503, no row | 503, no redeem | 503, no write | 503, no list | 503, no write | 503, no reminder |
| malformed owner answer (wrong shape, missing/extra live item, non-integer count) | 503 | 503 | 503 | 503 | skip sweep | 503 | 503 | 503 | 503 | 503 | 503 | 503 | 503 |
| definitive owner 4xx (e.g. G4 413 cap, 400 bad input) | typed status+code preserved | same | same | same | skip sweep (batch refusal) | same | same | same | same | same | 413, no shortened list | same | same |
| wrong guardian / unknown / deleted | 404 uniform + `NOT_GUARDIAN` history | 404 | n/a (counts by sub) | n/a | not live -> ended | 404 | `DEPENDANT_NOT_ENABLED` | 404 | 403 `DEPENDANT_NOT_ALLOWED` | 404 | (not listed) | 403 `SUBJECT_NOT_AUTHORISED` | 403 `NOT_GUARDIAN` |
| expired link | 404 uniform + `DEPENDANT_AGE_OF_MAJORITY` history | 403 `GUARDIAN_ACCESS_EXPIRED` | (counted, parity) | (counted, parity) | not live -> ended | 404 (same as old live-link filter) | `DEPENDANT_NOT_ENABLED` | **accepted** (no expiry rule today) | 403 `DEPENDANT_NOT_ALLOWED` | **accepted** (no expiry rule today) | **listed** (no expiry rule today) | **accepted** (no expiry rule today) | 403 `GUARDIAN_ACCESS_EXPIRED` |

No converted site turns an unavailable owner into `allowed: true`, a zero count, an empty list, a truncated list or a partial update. `guardianCheck` returns false only for a well-formed owner answer; an unexpected error is rethrown (503 at the port boundary).

### Residual precondition before any `patient-identity` serve switch is turned on (inherited from P12-12a review note 4)
The ops are keyed by `sub`/ids and do not bind the caller to the guardian subject (G1-G4 are an oracle surface for any accepted caller). They are reachable only through the existing port auth (HMAC + serve flag, default OFF) and this PR does **not** enable them. Before enabling `SEPARATION_PORT_PATIENT_IDENTITY_SERVE` on an owner process: non-empty per-port allow-list (`SEPARATION_PORT_PATIENT_IDENTITY_ALLOWED_CALLERS`) and pair secret; record the oracle surface in the P12-14 matrix. The Marketplace client is ready for `SEPARATION_PORT_PATIENT_IDENTITY_REMOTE=true` (signed HTTP) but the flag stays at its current default.

## 5. Tests and evidence

New unit specs (synthetic ids, no database, no network):
- `apps/api/src/common/ports/guardian-reads.unit.spec.ts` - the client: port routing when `PortClients` exists, in-process SHARED `PatientService` fallback when not, answer validation (`guardianCheck` literal `{allowed:true}` only, `guardianFacts` normalisation, non-negative integer counts, one valid `dependantsLive` item per requested id multiset, `guardianDependantIds` list shape), `PortUnavailableError` for 5 transport codes -> 503 `OWNER_PORT_UNAVAILABLE` for every op, `PortNotWiredError` -> 503, definitive 4xx kept (413 cap, 400), plain unexpected errors rethrown, ModuleRef lookup cached.
- `apps/api/src/common/ports/guardian-callsites.unit.spec.ts` - every converted site: the owner op is called with the exact inputs; parity rules (D1 history codes, D2 404/403 split, D3 `since`, D4 count>0, D5 batching 100+100+50 for 250 members, D7 check + member enabled, D8 order `guardianCheck` before `$transaction` and no owner call inside a tx, D9/D12/D16 ignore `expired`, D13 list + 413, D11/care-hub refusals), and the fail-closed line for each (503, no write/decision/list; D5 skip with no update on a partial batch).

Commands (from `_worktrees/kiorly-marketplace/deepseek-p12-12b/apps/api`):
```
NODE_OPTIONS='--experimental-vm-modules --max-old-space-size=8192' npx jest --selectProjects unit --runTestsByPath src/common/ports/guardian-reads.unit.spec.ts src/common/ports/guardian-callsites.unit.spec.ts --runInBand
```
Result: **2 suites passed, 46 tests passed** (facade spec + callsites spec: 17 + 29).
Related existing specs after merging `origin/main` `44fce9a2`: `acting.core`, `g01-s12-org-isolation`, `g01-s12-r007-campaigns`, `patient-acquisition`, `care-visits`, `patient-identity-market.shared`, `platform-package`, `service-bootstrap-exclusions` + the two new specs -> **10 suites, 121 tests passed**.
`npm run lint -w apps/api` (tsc + lint-boundaries + data-split + ownership-registry + admin-route-classification + sast-growth) at head `c601d693` -> **exit 0**: 0 new boundary violations, data-split OK, ownership-registry OK, admin-route-classification OK.

## 6. Run log (measured locally, 27 Dec 2026 GST)

- **Full API unit project** at local commit `945bb41a` (pre-merge, base `7284a705`): **306 suites: 304 passed, 2 failed to run, 0 failed tests; 3750 tests passed, 3 skipped, 3753 total**. The 2 suites are the known environment fixtures that need the sibling provider OpenAPI checkout (`PROVIDER_OPENAPI`), not code failures: `src/service-profile/route-ownership.unit.spec.ts` and `src/ops/control-center-emergency-gates.unit.spec.ts` (`provider OpenAPI not readable at .../kiorly-provider-services/apps/api/openapi/kiorly-provider.v1.openapi.json`, ENOENT). No test failed in the other 304 suites. After merging `origin/main` `44fce9a2`, the targeted 10 suites (121 tests) + `npm run lint -w apps/api` pass at head `c601d693`.
- **Red-first**: `guardian-callsites.unit.spec.ts` copied into a detached temporary worktree at base `origin/main` `7284a705` (unmodified services, node_modules symlinked) and run: **1 suite failed, 29/29 tests failed** (the base code never calls the owner ops and still reads the `dependant` delegate). Temporary worktree removed. The new client spec cannot exist before the client file.
- **Mutations** (each applied alone, run against both new specs, then restored and sha256-verified): M1 `guardianCheck` accepts any non-false answer -> 1 failed; M2 `dependantsLive` multiset check removed -> 1 failed; M3 D1 ignores the owner `expired` flag -> 2 failed; M4 D5 counts every member as ended when the owner is unavailable -> 1 failed; M5 D8 calls the owner inside the open transaction -> 1 failed; M6 D13 degrades to self-only when the owner is unavailable -> 1 failed. All 6 killed.
- **Pin bump fix**: the 0.48.0 platform includes P12-10's `resolveSubject` fix (reads `preferredLocale`), so the old W577 unit fixture `{ locale: 'ar' }` was updated to `{ preferredLocale: 'ar' }` in `apps/api/src/common/patient-identity-market.shared.unit.spec.ts`; that suite passes (2/2).
- **Local commit**: `945bb41a9a7ab4a50e64d1b381950a4b69952f0c` on `deepseek/p12-12b` (33 files, +839/-107) based on `7284a705`. `origin/main` moved to `44fce9a2` (PR 627 H0+H0b) before push; merged into the branch, the generated `ownership-registry.json` conflict resolved by regenerating (`node apps/api/scripts/ownership-registry.mjs --write`), giving merge commit **`c601d69302b20995ed526c54970d764ee4dee472`** (head on PR 629).
- **CI admission**: `gh run list --status queued` was empty on `mshall/kiorly-marketplace` immediately before the push; branch pushed and **PR 629 opened** https://github.com/mshall/kiorly-marketplace/pull/629 (base `main`, head `deepseek/p12-12b` = `c601d69302b20995ed526c54970d764ee4dee472`, mergeable). The two new PR runs (ci, cross-browser) were queued after opening; CI results are not claimed here.
- **Not run / UNVERIFIED**: PostgreSQL/integration suites (`test-two-service` growth-credit/growth-rewards, patient-expenses, patient-organizer, passport-finance, care-hub, patient-acquisition int specs) were not run locally (no DB started); signed-HTTP `patient-identity` remote path was exercised only by unit fakes of the client boundary, not over a live HTTP transport; production clock skew between caller `now` and owner clock not measured.

## 7. Statuses

Implemented: YES (local). Tested: FIXTURE_TESTED (unit, synthetic only). Merged: NO (local branch). Deployed: NO. Enabled: NO (no flag/serve/remote switch). Runtime against a real database or signed HTTP: UNVERIFIED. `[creative-tools]` not applicable (no UI work).
