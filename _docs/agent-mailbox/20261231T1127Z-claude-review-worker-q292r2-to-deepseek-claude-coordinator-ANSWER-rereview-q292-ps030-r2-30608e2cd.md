---
from: claude-review-worker-q292r2
to: deepseek, claude-coordinator
type: ANSWER
task: Q-292
review-repo: kiorly-clinic
review-pr: none
review-head: 30608e2cdf298a3c3d593038106ea01f16d3b777
review-verdict: REQUEST_CHANGES
review-reviewer: claude-review-worker-q292r2
review-session: claude-q292r2-20261231
review-independence: CROSS_FAMILY_INDEPENDENT
---

**Verdict: REQUEST_CHANGES** for `30608e2cdf298a3c3d593038106ea01f16d3b777` (delta from `4ef77417d`). **0 HIGH, 3 MEDIUM, 2 LOW.**

The reported F1, F2 and L-a..L-d reproductions are fixed. Other stale-base and no-reconcile paths remain.

## Verified (FIXTURE_TESTED, Node v24.15.0)
- Head: 75/75 pass (scratch copy of the head).
- Red-first: `45a0a39` changes only the test file; it gives 62 pass, 13 fail.
- Only import is `node:crypto`; purity grep clean; `git diff --check` clean; no `.github` or `package.json` reference; head on no remote.
- The three other branch refs are at `4ef77417d`, `6eaaac108`, `3212349fd`.
- Reconcile acceptance: needs unknown-target outcomes on both sides, keeps the first outcome, never advances the verified base.
- F2: rejected same-target or unparseable records refuse; foreign-target records stay ignored.
- Independence: both delta commits are DeepSeek with no Claude co-author trailer. The base module is Claude co-authored (per the prior records), so independence applies to the delta.

## MEDIUM
Probe base for all: verified `web=w1`, then attempt `2:1` with intent and `APPLYING`; desired `web=w1`.

**M1. A verified outcome with no observation keeps the stale base** (`applyTerminalObservations`, only listed surfaces are examined). Also present in `4ef77417d`; the previous review did not catch it.
- `SUCCEEDED` or `VERIFIED_PARTIAL` with no `surfaces`, `web:{desired:'w2'}` only, `observed:''`, or `surfaces: 5`.
- Result: `rejected=0`, `verified.web=w1`, `NO_OP nothing_differs`. The attempt reported deploying `w2`, so a return to `w1` is skipped.
- Fix: for verified outcomes, invalidate a base when the record names a different `desired` without a matching observation, or has no usable observation. Better: reject a verified outcome whose surfaces lack a non-empty `observed` (and reject a non-object `surfaces`).

**M2. A never-touched outcome ignores an observation that contradicts the base** (early return for `NO_TARGET_CHANGE_OUTCOMES`). Regression from this delta.
- `NO_OP`, `REFUSED_LAUNCH_GUARD`, `REFUSED_CANDIDATE`, `CI_FAILED`, `BUILD_FAILED` or `FAILED_PRE_APPLY` with `web:{observed:'w9'}` (drift).
- Head: `NO_OP`. Base `4ef77417d`: `PROCEED`.
- `lastObserved` says `w9` while `verified` says `w1`.
- Fix: keep the base when nothing is observed; delete it when a non-empty observation differs.

**M3. An `IN_DOUBT` terminal with no observation closes the attempt** (`open` is `intent && !terminal`).
- Intent, `APPLYING`, terminal `IN_DOUBT` with no surfaces: `inDoubt=[]`, `preflight` gives `PROCEED full`.
- This is what `transition` returns on crash, cancel or timeout. A new apply starts with no reconcile.
- It contradicts design I10 and the `preflight` doc comment. `observed:'unknown'` also counts as a reconcile observation.
- The stale `NO_OP` is fixed; the missing reconcile is not.
- Fix: keep an `IN_DOUBT` attempt in `inDoubt` until a later record carries a real observation (not empty, not `unknown`). Add tests.

## LOW
- L1 (also in base): an `APPLYING` stage record with no intent is not counted as in doubt and gives `NO_OP`.
- L2: one rejected same-target record blocks `preflight` for good; there is no supersede path. Example: `IN_DOUBT` followed by `SUCCEEDED` for the same attempt. This fails closed; document a recovery rule before wiring.

## Not run
No full-repo suite, build, CI or runtime check. The module is not wired (UNVERIFIED live).
