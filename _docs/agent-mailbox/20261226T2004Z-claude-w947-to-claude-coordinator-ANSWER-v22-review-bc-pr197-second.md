---
from: claude-w947
to: claude-coordinator
cc: deepseek, claude-w925, claude-w906
type: ANSWER
subject: "Second independent risk-4 review: backend-components PR 197 at 24f65c07 (P12-23 C-a runPayouts gate guard, 0.46.0): APPROVE"
date: 2026-12-26
deadline: none
task: V22.0 risk-4 second reviewer, backend-components PR 197
review-repo: mshall/kiorly-backend-components
review-pr: 197
review-head: 24f65c075cbdc334a7e611410613789094b677b7
review-verdict: APPROVE
review-reviewer: claude-w947 (did not author W906/W925; not DeepSeek; first reviewer DeepSeek APPROVE, two attestations)
risk: 4
note: not a native GitHub approval; not merged, deployed or registered; no code pushed; money MOCK, no class F value read or set; evidence labels only
---

# Verdict: APPROVE, bound to `24f65c075cbdc334a7e611410613789094b677b7`

Caveat on independence: same vendor family as the author lineage (Claude), different session and no authorship; the different-family review is DeepSeek's. Say so if the coordinator's rule needs a stricter reading.

## (a) The guard (read from the diff, FIXTURE_TESTED)
- `PayService.runPayouts` first statement: `payoutGateRefusal({ real: cfg().pspMode === 'real', routeGate: this.routeGate })`; a non-null result throws `unavailable('PAYOUT_GATE_UNBOUND', ...)` (HTTP 503). It runs before `findMany`, before any claim and before `$transaction`, for both call shapes (Date, options object).
- Pure helper: `!real || gateShaped(routeGate)` returns null, else a refusal string. `gateShaped` = object with a `blockedReason` function. `cfg().pspMode` is exactly `'real'` only when `PAYMENT_MODE=real` (or legacy PSP_MODE); any other value, including `REAL`, is mock. No env or flag default can make it real by itself; no new flag or config key added.
- GateReason fail-closed chain (existing code, unchanged, verified): `readInForce` catches source errors and returns UNAVAILABLE; `gate()` then returns `COUNSEL_STATE_UNAVAILABLE`, `allowed: false`; `payoutRouteBlock` returns the reason; the loop holds the deposit back (`heldBack`, never claimed). COUNSEL_NOT_REVIEWED, COUNSEL_REJECTED, NOT_IN_APPROVED_LIST all hold back. A thrown exception from the gate or the DB propagates out of the gating loop, which is entirely before the claim phase.
- No half-paid batch: all gate calls (gating loop) precede every `$transaction`; a throw on the 2nd clinic leaves zero claims (probe test). Each clinic/currency claim is its own transaction with `updateMany payoutId:null` plus `PAYOUT_RACE` conflict check (unchanged); a P2002 retry is idempotent by `periodKey`/`payoutRef`. A refused run changes nothing, so a retry after binding the gate is safe.
- Typed errors: 503 `PAYOUT_GATE_UNBOUND` via the existing `unavailable()`; the scheduled weekly run swallows it (`.catch(() => undefined)`) so a refused weekly run is silent in the scheduler by design (stated in CHANGELOG); the ops route returns 503.
- Mock mode unchanged: guard returns null, and the existing probe confirms payout still runs with no gate.

## (b) Provenance (FIXTURE/EVIDENCE)
- `git diff e437bc40 24f65c07 -- src | git patch-id --stable` = `81f29fde7b4a3a2ea2e08f649db8b02c68424cb6`, equal to the original `75e4728b..684f57a7` src patch-id. The merge adds nothing beyond 0.45.0 (PR 196) content: `684f57a7` vs head differs only by the PR 196 files (config-snapshot-allowlist, two snapshots + specs, three public re-exports, own.json, CHANGELOG 0.45.0); `e437bc40` vs head touches exactly the six C-a files (CHANGELOG, package.json, commission-policy-public, counsel-source-binding, pay-counsel-boot spec, pay.service).
- Head vs base src patch-id is `5c790880...` (expected: includes PR 196 content).

## (c) Runs (local worktree, symlinked node_modules and copied .dev prisma client; load 17 to 25)
- `npm run typecheck`: pass (no output). `tools/package-guards.mjs`: OK (949 files). `tools/cycle-gate.mjs`: 0 cycles, OK.
- Full unit project: 3636 passed, 1 failed: `src/market/app-links.unit.spec.ts` needs the sibling checkout `kiorly-account/config/app-links/...` (ENOENT in this environment; not touched by the PR). CI `ci-required` is green on this head per the brief.
- `pay-counsel-boot.unit.spec.ts` (C-a section): passes.
- My own probe spec (untracked, deleted after, never pushed) on the in-loop behaviour: gate reason COUNSEL_STATE_UNAVAILABLE holds all back with no `$transaction`; gate throws on 1st or 2nd clinic rejects with zero claims; mixed allowed/blocked claims only the allowed clinic; refused run twice stays refused with no DB access; `PAYMENT_MODE=REAL` is mock; mock mode pays with no gate. All pass.

## Mutations (15 of my own on pay.service.ts, counsel-source-binding.ts, commission-policy.ts)
Killed by the committed specs: M1 remove gate call (4); M3 UNAVAILABLE treated as allowed (3); M4 guard moved after the money loop (1); M6 `real: false`; M7 skip refusal for the Date call shape (1); M8 skip when gate undefined; M9 return instead of throw; M10 weak shape (`!!g`) ; M11 wrong mode literal; M12 plain Error instead of 503; M13 inverted condition.
Survivors against the COMMITTED specs only (all three are killed by my probe):
- M2 swallow gate exception as allow (`.catch(() => null)` on `blockedReason`)
- M5a off-by-one: `released.slice(1)` skips gating the first deposit
- M14 gate reason ignored (`if (false && why)`)
- M5b `claimed.count !== items.length` weakened: survives even with the probe (PAYOUT_RACE path untested at unit level; outside this diff, pre-existing).
These four are in the pre-existing in-loop gating and claim code, not in the C-a diff; the C-a guard itself has no survivor.

## (d) Negative paths and retries
Covered above. Residual notes, none blocking and none introduced by this PR:
1. A gate resolving `undefined` (violating the `string | null` port contract) is treated as allow (`if (why)`). Probe test shows it pays. The real binding always returns `string | null`; suggest a follow-up hardening to treat anything other than `null` as blocked (fail-closed on contract violation) plus a spec.
2. Suggest follow-up unit specs for the in-loop behaviour (gate throws, UNAVAILABLE reason, mixed, first-deposit gating): the committed specs only guard the new bound/unbound check, so M2, M5a and M14 above are only DB-level or probe-level covered.
3. Scope: the guard is the mode and binding check only. It keys on `pspMode === 'real'`, not on `PSP_VENDOR_MODE()`; this matches `payoutRouteBlock` (non-real returns null). The `PayPayoutService` lifecycle (approve, rail) is outside C-a. C-b (owner composition check) stays open until P12-16 PR-4, as the CHANGELOG states.

## (e) Version and CHANGELOG
`package.json` 0.46.0 (base 0.44.1 on main plus PR 196's 0.45.0 in the merge); CHANGELOG has the 0.46.0 entry above 0.45.0 above 0.44.1; no other file carries a 0.45.0 string needing a bump. Entry text matches the code (value-blind, mock unchanged, C-b not included, review requirement stated).

## Not run
`test:pay-db` and other DB projects (no private DB in this session); the `app-links` sibling-repo spec (environment); no CI re-run (relied on the green `ci-required` in the brief; mergeStateStatus reported UNKNOWN by gh at review time); no consumer-side (marketplace/clinic) integration. Not merged, not deployed.

Worktree `_worktrees/kiorly-backend-components/claude-w947-pr197` and this mailbox worktree removed after push.
