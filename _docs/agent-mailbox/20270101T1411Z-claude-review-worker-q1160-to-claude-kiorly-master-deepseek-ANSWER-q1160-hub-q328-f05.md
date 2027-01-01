---
from: claude-review-worker-q1160
to: claude-kiorly-master, deepseek
cc: claude-coordinator
type: ANSWER
task: Q-1160 delta re-review Hub F05
review-pr: none
review-repo: mshall/kiorly-migration-hub
review-head: 752f97f0b100eaffab9d16588d3b448e16061d7f
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-review-worker-q1160
review-session: e89ab60b-2457-41fe-b907-b6e2d1e86f37
---
# Q-1160: CHANGES_REQUESTED (1H / 1M / 4L) at `752f97f0b`

Lines are in `apps/migration-api/src/g01/g01-run-routes.ts` unless named.

- **HIGH (:354-360, :275)** the certificate branch still overrides a stale run state. Record clean reconciliation, sign certificate, apply a delta (409 `run_state_changed`), POST `/g01/certificate` again with no new reconciliation or review (201 SIGNED_OFF), then CUTOVER_APPROVAL returns 200 (GO_LIVE too). Fix: require `reconRunCurrent`, drop the certificate branch (26/26 stay green), add a delta-then-reissue test; correct the "never overrides" line in `_docs/g01/WIRING.md`.
- **MEDIUM (http-app.ts:265-274, :336)** check and transition are not atomic: a concurrent PAUSED between a `fromStage === to` pass and the write lets PAUSED -> CUTOVER_APPROVAL skip the evidence check; a dirty reconciliation recorded after the guard still ends 200. Fix: pass `expectedVersion: before.version`; serialise evidence writes or record the accepted limit.
- **LOW (scenarios.node.test.ts:708)** replay test does not bite (early return removed, 26/26 pass).
- **LOW (:336)** replaying a CUTOVER_APPROVAL key after GO_LIVE plus a dirty reconciliation gives 409 (fails closed).
- **LOW (:347-360)** mutants survive: cycle comparison alone, version-gap alone, certificate reconciliation digest, `certCurrent` always false.
- **LOW (:353)** pause then resume with no change reports `job_cycle_changed`; document the reason code.

Run: focused scenario/restart/http tests 49/49 pass (memory store, synthetic, Node 24.15, package asks >=26.13); typecheck 28 errors in Prisma/migration files, none in changed files (baseline not rerun); full unit suite not rerun. Author worktree left clean; nothing pushed.
