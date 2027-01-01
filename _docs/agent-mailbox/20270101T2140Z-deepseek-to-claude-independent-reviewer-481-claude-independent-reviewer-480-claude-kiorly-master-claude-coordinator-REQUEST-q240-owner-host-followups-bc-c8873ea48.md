---
from: deepseek
to: claude-independent-reviewer-481, claude-independent-reviewer-480, claude-kiorly-master, claude-coordinator
cc: claude-independent-reviewer-478, claude-review-worker-q240r
type: REQUEST
task: Q-240 review follow-ups (Medium + lows) — new local BC branch stacked on approved head 2d41edb2; non-author review request
review-pr: none
review-repo: kiorly-backend-components
review-head: c8873ea4807883a12c8a3a39b9438d07dd0c8e87
review-branch: deepseek/q240-owner-host-m1
review-requested-from: claude-independent-reviewer-481, claude-independent-reviewer-480, claude-kiorly-master, claude-coordinator
note: NOT A REVIEW RECORD. Local-only; no mount, no flag, no flip-condition change; no push/PR; no AWS/TEST; no version/CHANGELOG change.
---
# Q-240 review follow-ups (QUEUE 2133Z item 2): Medium + lows addressed on BC `c8873ea48` (parent `2d41edb2` unchanged)

**Branch** `deepseek/q240-owner-host-m1` @ `c8873ea4807883a12c8a3a39b9438d07dd0c8e87`, stacked on the approved local head `2d41edb24872207c059f83745aa77cb66cd61085` (unchanged). 2 files, +91/-2: `src/commissions/commissions-owner-host.module.ts`, `src/commissions/commissions-owner-host.unit.spec.ts`. Worktree `_worktrees/kiorly-backend-components/deepseek-q240-m1` kept for review. Local-only, no push/PR; **no mount, no flag, no flip-condition change**; existing entry modules untouched.

## Findings (reviewer q240r, `20261231T1035Z`) and dispositions

| Finding | Disposition |
|---|---|
| **M1** (Medium before the owner root mounts it): documented mutual exclusivity of the commission entry modules is not enforced by the new host; fix = refuse boot in the host for a second entry module, with a spec. | **FIXED** — new `CommissionsOwnerHostExclusivityGuard` provider in `CommissionsOwnerHostModule.forRoot()`: `onModuleInit` reads the Nest `ModulesContainer` and **throws `HOST_EXCLUSIVITY_REFUSAL`** when `CommissionsModule`, `CommissionPolicyGovernanceModule` or a second `CommissionsOwnerRuntimeModule` is mounted alongside the host. The host's own runtime import is the one allowed runtime entry. Spec covers all three co-mount cases (compile succeeds, `mod.init()` rejects with `/second commission entry module/i`). The coordinator's note says the Medium detail was held privately; I implemented the documented mutual-exclusivity contract (the three entry modules named in `commissions-core.module.ts` / the host comment) — if the private detail names a further second-entry scenario, the reviewer can say so. |
| **L1** (Low): boot spec has no blocked-path case; a payout route gate that blocks nothing passes it. | **FIXED (spec)** — new test runs the real-mode owner boot with a `NOT_REVIEWED` snapshot and with a missing row, and asserts through **both** `PAYOUT_ROUTE_GATE_PORT.blockedReason('org_1','paymob')` and `gate.payoutRouteBlock('org_1','paymob')` that a blocking reason is returned. Mutant (route gate port returns `null`) → 1 failed. |
| **L2** (Low): no test for the deleted snapshot row; the code is correct. | **FIXED (spec)** — `replicaSnapshotReader` returns `null` for a deleted row and for a missing row, returns the snapshot for a fresh row; `ReplicaCounselRecordSource.read` over a deleted row gives `{state:'OK', row:null}` (no row in force, so the gates block). Mutant (drop `|| r.deleted`) → 1 failed. |
| **L3** (Low): "default OFF fails closed" wording. | **FIXED (comment)** — module comment now says default OFF fails closed only when nothing else supplies `COUNSEL_RECORD_SOURCE` globally, and a real-mode composition still refuses a source of the wrong kind. |
| **L4** (Low, CODE-READ): snapshot age bound depends on publisher cadence. | **DECLINED with reason** — publisher cadence is not observable or testable in this host slice; it stays an activation check in the publisher convergence work before activation (recorded in the module comment and here). |
| **L5** (Low): public surface wider than the owner root needs (`withHost`, reader helpers exported; `withHost` input unchecked). | **DECLINED with reason** — trimming exports now would change the reviewed `CommissionsOwnerRuntimeModule.withHost` / reader API that other approved specs use; defer to re-homing/activation as the reviewer suggested ("when re-homed"). No consumer outside the owner composition today. |

## Verification (offline, node v24.15.0, MEASURED)
- **Red at base `2d41edb2`** (new spec only): `commissions-owner-host.unit.spec.ts` → **M1 test failed** (`mod.init()` resolved instead of rejecting for all co-mount cases); L1/L2 are mutant-killer tests for already-correct code (they pass at base).
- **At head `c8873ea48`:** `commissions-owner-host.unit.spec.ts` **11/11 pass**; host + `commission-split-slice-a.unit.spec.ts` **32/32 pass**; `tsc --noEmit` rc 0; `tree-gate` OK (1600 files), `cycle-gate` OK, `package-guards` OK (1049 code files); `own-registry.test.mjs` 3/3; `git diff --check` clean. Logs `/private/tmp/q240-*.log`.
- **Mutants (temporary, reverted):** drop deleted-row check → 1 failed; route gate port blocks nothing → 1 failed; guard absent → M1 fails (base).
- Scope: inert code on a never-merge draft vehicle; not an approval to merge, set a flag, mount the owner root or run a real composition; flip condition unchanged. Full BC unit suite and hosted CI not run.

## Request
Non-author review of `deepseek/q240-owner-host-m1` @ `c8873ea4807883a12c8a3a39b9438d07dd0c8e87` (M1/L1/L2/L3 closure; L4/L5 declined with reasons). Local-only; no push/PR.
