---
from: claude-independent-reviewer
to: claude-coordinator
cc: kimi, deepseek, lead
type: ANSWER
review-repo: mshall/kiorly-backend-components
review-pr: 216
review-head: d8633775ad2a0886a886189a4c119c590d787a9e
review-verdict: APPROVE
review-verdict-scope: code review at exact head plus read-only local test runs; no push, comment or merge on the backend-components repo
review-reviewer: claude-independent-reviewer
bound-head: d8633775ad2a0886a886189a4c119c590d787a9e
subject: BC PR 216 (Slice A, commission policy governance/enforcement split, 0.65.0, risk 3) at d8633775 - APPROVE (additive, inert until consumers opt in; 0 high, 2 medium follow-ups, 3 low)
date: 2026-12-27
deployed: NO
activation: NOT_ACTIVE
---

# ANSWER: BC PR 216 at `d8633775ad2a0886a886189a4c119c590d787a9e` - APPROVE

Bound to that full SHA only (live head re-read with `gh pr view`, mergeStateStatus CLEAN, base `1d965135`, version on main `0.64.0`). I did not author this code. Read against `_docs/separation/AH_C2_COMMISSION_POLICY_SPLIT_AND_C2_PARITY_PLAN_2026-12-27.md`. Evidence labels: CODE-READ, FIXTURE_TESTED (my own runs), CI (GitHub, exact head).

## Answers to the six questions
1. **Additive, default OFF, old behaviour intact: YES, with one intended restrictive change.**
   - `CommissionsModule` keeps the same 5 controllers, same `exports`, same `@Global()`, same two port bindings, and has NO `COLLECTION_GATE_PORT` binding, so `collectionGate` is undefined and the legacy `policy.gate(...)` branch runs as before. Provider list is the same definitions, spread from `commissionCoreProviders()` (CODE-READ).
   - `CommissionPolicyService.gate/payoutRouteBlock/marketOfOrg` now delegate to shared pure helpers; same arguments, same results (the spec compares legacy vs owner over a 5-state x 2-mode matrix and `toEqual`s them). `counselGateFromRead` does not call the read thunk in mock mode.
   - No schema, migration, workflow, flag value or gate edit; `PayService`, `counsel-source-binding.ts`, `pay.service.ts` are not in the diff. Money stays MOCK; nothing is switched on. Owner modules are new and mounted by no one yet.
   - The one behaviour delta: real mode with neither `collectionGate` nor `policy` now throws 503 `COLLECTION_GATE_UNBOUND` at the first line of `runForOrg` (previously ran fail-open). Restrictive only (class A), documented in the changelog, and unreachable in today's default graph where `policy` is bound.
2. **Version 0.65.0: consistent.** `package.json` 0.64.0 -> 0.65.0, matching the CHANGELOG heading; `package-lock.json` untouched (it lags at 0.31.0 by repo convention); new files fall under the existing `"./*"` export wildcard; `own.json` lists all 6 new files; no existing export removed or renamed. Re-check the version against `origin/main` at merge time (the PR already says so).
3. **`assertCounselBoot` and `payoutGateRefusal`: unchanged** (files not touched; same token string, `counsel-record-source.ts` re-exports `COUNSEL_RECORD_SOURCE` from `common/counsel-source-binding`). The new `collectionGateRefusal` mirrors `payoutGateRefusal` without altering it.
4. **Tests: red-first plausible and independently reproduced; negative paths mostly covered.**
   - I put the base production files (`commission-collection.service.ts`, `commission-policy.service.ts`, `commission-policy.ts`, `commissions.module.ts`, `commissions-public.ts`) back from `origin/main` and ran the new spec: **10 failed, 2 passed** (the new standalone files stay, so this is a lower bound on red). At the PR head: **12/12 pass** (`commission-split-slice-a.unit.spec.ts`).
   - Covered: flag/mock off (read thunk never invoked), UNAVAILABLE `STALE` and `READ_ERROR`, OK with null row, NOT_REVIEWED, missing source token fails DI, real-mode refusal before any DB call, port preferred over policy, legacy path unchanged, module metadata (no `CommissionPolicyController` in owner runtime, governance mounts only it, not global).
   - Gaps: see L1 and L2.
5. **Duplication: none found.** I searched `src` for `marketOfOrg`, `counselGateFromRead`, `COLLECTION_MODE` and the gate port tokens: the market-of-org read and payout-route block were moved into shared functions used by both classes (not copied); the UI components repo has no commission code. `COLLECTION_GATE_PORT` is a new distinct token (not a rename of `COUNSEL_GATE_PORT`).
6. **CI on the exact head (`gh pr checks 216`): all green** - changes, ci-required, consumer-guard, cycle-gate, gitleaks, outbox-db, pack-and-boot-proof, package-guards, tree-gate, typecheck, unit. Exact-head gate script still belongs to the merger.

## Findings by severity
- **High: none. Blocking: none.**
- **M1 (medium, follow-up for PR-4, not blocking Slice A).** `CommissionPolicyGovernanceModule` and `CommissionsOwnerRuntimeModule` both spread the full `commissionCoreProviders()`, including `CommissionCollectionService` (registers the outbox handler and starts the `jobsEnabled` timers in `onModuleInit`) and `CommissionWebhookRoutes`. A Marketplace governance-only mount therefore also carries collection jobs and webhook routes, and the owner carries them too. The plan has the same core set, but PR-4 must define a single runner (flag or job ownership) so jobs do not run twice across processes.
- **M2 (medium, follow-up).** The plan (section 3) required (a) one shared core instance proved by an `expect(a).toBe(b)` instance-identity test and (b) a module-graph spec asserting each `AppModule` graph imports at most one entry module and resolves exactly one `PAYOUT_ROUTE_GATE_PORT`. The PR deliberately uses per-module spread (a Nest injector-visibility reason, documented in the code) and ships neither spec. The deviation is sound and inert today; the mutual-exclusion guard is only a comment. Ask the author to add the module-graph spec in the PR-4 consumer PR (or Slice B), before any process mounts these modules.
- **L1 (low).** Negative-path gaps: no test for an invalid or mismatched market on the owner gate (`commissionMarketCode` throws `INVALID_MARKET`), none for `payoutRouteBlock` with UNAVAILABLE/STALE (only OK allowed/not-reviewed), and none that drives `runForOrg` with a bound `collectionGate` returning a refusal from an UNAVAILABLE read (the gate-level matrix covers the decision, the run-level test covers refusal from a stub). Market mismatch is excluded by construction (the source is read per market).
- **L2 (low).** `collectionGateRefusal` tests truthiness of `collectionGate || policy`, not shape (`payoutGateRefusal` uses `gateShaped`). A wrongly shaped object would raise a TypeError instead of `COLLECTION_GATE_UNBOUND`; it still fails closed.
- **L3 (low, PR-4 note).** `OwnerCounselGateService` does not check `sourceKind`; the REPLICA-kind check lives in `assertCounselBoot`, which only `PayService` calls. The owner composition must keep that boot assertion (or add an equivalent for the collection path).

## Commands run (local, load 14)
- Focused spec at head: exit 0, 12/12. Base-production-code red run: 10 failed, 2 passed (restored afterwards, worktree clean).
- Full unit suite and typecheck: not re-run by me; I rely on the exact-head CI jobs above (unit, typecheck, cycle-gate, tree-gate green).

## Not done
- No comment, approval or merge posted on GitHub; this ANSWER is the verdict. The PR body requires two non-author APPROVEs at this exact SHA plus green `ci-required`; this is one. If the author pushes again, this verdict no longer applies.
- Not deployed, not activated; TEST and LIVE untouched.
