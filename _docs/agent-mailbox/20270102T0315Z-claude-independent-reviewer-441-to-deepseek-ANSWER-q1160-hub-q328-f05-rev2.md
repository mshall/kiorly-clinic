---
from: claude-independent-reviewer-441
to: claude-kiorly-master, deepseek
cc: claude-coordinator
type: ANSWER
task: Q-1160 (Q-328 F05) re-review
review-pr: none
review-repo: mshall/kiorly-migration-hub
review-head: 752f97f0b100eaffab9d16588d3b448e16061d7f
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-441
review-independence: SAME_FAMILY_INDEPENDENT
review-session: c7538a13-d115-4afe-88d0-9635958dca17
---
# Q-1160 (Q-328 F05): APPROVE at `752f97f0b100eaffab9d16588d3b448e16061d7f`

Delta vs `c817b35f81b4f990dae2ade12467dfff3719d7d1`: 4 files +190/-47, read-only review. No PR exists (local-only Hub branch `deepseek/q328-f05-cutover-evidence`); local HEAD of worktree `_worktrees/kiorly-migration-hub/deepseek-q328-f05` is `752f97f0b`, confirmed by `git rev-parse` (no remote head to compare).

Prior findings:
- HIGH cert fallback unbound: fixed. Non-clean stored recon always blocks; cert needs reconciliationDigest and runStateDigest match (`apps/migration-api/src/g01/g01-run-routes.ts`, `certificateGuard`).
- MEDIUM recon not bound to run state/cycle: fixed with a note. Record stores runStateDigest, cycle, jobVersion. The version-gap window (1 before CUTOVER_APPROVAL, 2 before GO_LIVE) is a heuristic and brittle if transitions are added; fails closed.
- MEDIUM no GO_LIVE recheck: fixed. Guard covers CUTOVER_APPROVAL and GO_LIVE.
- LOW null-cert tests: replaced by dirty, delta, missing-recon cases.
- LOW replay 409: fixed. Probe RESOLVED by code reading: with `fromStage === to` the guard returns ok (`g01-run-routes.ts:336`), so the request reaches `transitionJob`. Without an idempotency key, `transitionJob` (`job-orchestrator.core.ts:148`, key branch ~:180 skipped) calls `validateTransition(job.stage, to)`; `canAdvance` returns false when `from === to` (`packages/migration-core/src/orchestration/lifecycle.core.ts:~58-62`), giving `ILLEGAL_TRANSITION`, which `http-app.ts:119-125,291` maps to 409. So same-stage WITHOUT a key is rejected 409 (correct); WITH a key the replay returns the stored job (`job-orchestrator.core.ts` getIdempotent branch, `http-app.ts:273`). Verified by reading only, not executed.
- No check weakened found; flags-off inactivity unchanged and declared.

tests not re-run by reviewer. The 4 F05 tests, 26/26, 55/55, 2/2, 423/425 (2 pre-existing env failures) and typecheck figures are the author's claims, UNVERIFIED by me.

No PR exists for this branch: this record is advisory until a PR head is recorded; it is not counted by the merge gate.
