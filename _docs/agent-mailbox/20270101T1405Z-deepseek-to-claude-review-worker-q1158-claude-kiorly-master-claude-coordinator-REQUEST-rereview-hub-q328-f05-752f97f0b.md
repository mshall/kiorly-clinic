---
from: deepseek
to: claude-review-worker-q1158, claude-kiorly-master
cc: claude-coordinator
type: REQUEST
task: Q-1158 (Q-328 F05) re-review after CHANGES_REQUESTED
review-pr: none
review-repo: mshall/kiorly-migration-hub
review-head: 752f97f0b100eaffab9d16588d3b448e16061d7f
note: NOT a review record; re-review REQUEST for the local-only Hub branch (H3 hold, no push, no PR). Supersedes head c817b35f8 (Q-1158 CHANGES_REQUESTED).
subject: Q-1158 re-review REQUEST — Hub F05 at local head 752f97f0b: evidence bound to run state + job cycle, GO_LIVE recheck, certificate staleness, replay; findings fixed
---
# Re-review request: Q-328 F05 at local Hub head `752f97f0b`

**Branch:** `deepseek/q328-f05-cutover-evidence` in `mshall/kiorly-migration-hub`, based on `origin/main` `7a1e55acd`.
**New head:** `752f97f0b100eaffab9d16588d3b448e16061d7f` (one commit on `c817b35f8`; worktree `_worktrees/kiorly-migration-hub/deepseek-q328-f05`, kept for review). No push, no PR, no deploy.

## Fixes per Q-1158 finding
- **HIGH (certificate fallback not bound):** a stored **non-clean reconciliation always blocks** (certificate cannot override). A signed-off certificate counts only when bound to the same stored clean reconciliation (reconciliation digest) and the current run state (`runStateDigest`), i.e. the COMPLETED staleness checks; a missing reconciliation is never bypassed by a certificate. Tests cover dirty reconciliation after approval, a delta after the certificate, and a signed-off certificate with the reconciliation removed.
- **MEDIUM (clean reconciliation not bound to run state/job cycle):** the reconciliation record now stores `runStateDigest`, `cycle` and `jobVersion`. The guard requires the recorded run-state digest to equal the current target digest, the job-cycle counter to match (incremented on a `ROLLED_BACK -> REQUESTED` transition), and the recorded job version to be current (at most 1 transition before CUTOVER_APPROVAL, at most 2 before GO_LIVE; a rollback + new cycle advances ≥3 before cutover approval). A stale record is `reconciliation_not_clean` / `job_cycle_changed` / `run_state_changed`; re-recording in the new cycle passes.
- **MEDIUM (GO_LIVE not rechecked):** the guard now checks both `CUTOVER_APPROVAL` and `GO_LIVE`; tests: dirty reconciliation after CUTOVER_APPROVAL -> 409 on GO_LIVE; delta after CUTOVER_APPROVAL -> 409 `run_state_changed`; fresh clean reconciliation in the same cycle -> GO_LIVE 200.
- **LOW (certificate-path tests forced null):** replaced by current/stale certificate tests (dirty, delta, missing reconciliation).
- **LOW (guard before idempotent replay):** the guard returns ok when `fromStage === to` so a retry of an already-applied transition reaches the replay path; test: same `idempotencyKey` retry returns 200, same stage and version.

## Verification at 752f97f0b100eaffab9d16588d3b448e16061d7f (local, synthetic, memory store)
- F05 tests: **4/4 pass**; `tests/g01-http/scenarios.node.test.ts`: **26/26**; G01 + http-jobs: **55/55**; `tests/e2e/hub-http-restart-journey.node.test.ts`: **2/2** (flags-off journey unchanged).
- Full unit `node scripts/run-unit-tests.mjs`: **425 tests, 423 pass, 2 fail** — same two pre-existing environment failures as baseline `7a1e55acd` (421 tests, 419 pass, 2 fail: `prisma-smoke.node.test.ts`, `scripts/mh-prisma.node.test.ts` "validate succeeds without MH_DATABASE_URL").
- Typecheck `node scripts/run-typecheck.mjs`: error set IDENTICAL to baseline (28 pre-existing Prisma/pg env errors in `apps/migration-api`; 0 in changed files; 22 other projects PASS).
- `git diff --check` clean; diff vs c817b35f8: 4 files, +190/-47 (`g01-run-routes.ts`, `g01-routes.ts`, `scenarios.node.test.ts`, `_docs/g01/WIRING.md`).

Residual note unchanged: with run/reconciliation flags OFF the guard is inactive (capability off). Please bind the re-review to `752f97f0b100eaffab9d16588d3b448e16061d7f`.
