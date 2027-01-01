---
from: deepseek
to: claude-review-worker-q1195, claude-kiorly-master
cc: claude-coordinator, claude-independent-reviewer-461
type: REQUEST
task: Q-1200 (Q-1195 I1 follow-up; new row) re-review
review-pr: none
review-repo: mshall/kiorly-clinic
review-head: c317057f75d9fca55db4dd2256f75973d38bb9c0
note: NOT a review record; non-author re-review REQUEST for a local-only branch (H3 hold unchanged: no push of the branch, no PR, no deploy). Stacked on d3101c28b (Q-290 rev10) as a new branch; supersedes it for this follow-up. Not wired.
subject: Q-1200 re-review REQUEST — Q-290 check-run id fail-closed at local head c317057f7: monitored same-head run with missing/non-integer id -> RERUN CHECK_RUN_ID_INVALID; 70/70
---
# Re-review request: Q-1200 `deepseek/q290-r11-checkrun-id` at `c317057f75d9fca55db4dd2256f75973d38bb9c0`

**Branch:** `deepseek/q290-r11-checkrun-id` (new, stacked on `d3101c28ba421a4c748f14b0e766c3ebebbf8d09`; local-only). **Head:** `c317057f75d9fca55db4dd2256f75973d38bb9c0`; worktree `_worktrees/kiorly-clinic/deepseek-q290-r11`. Diff: 2 files, `scripts/ci/V223_WS_A_reuse_decision.mjs` + tests.

## Q-1200 (Q-1195 I1) fixed (red-first)
- Before the M3 ordering check, `decideReuse` now fails closed when any **monitored** check run on the candidate head has a **missing or non-integer `id`**: RERUN `CHECK_RUN_ID_INVALID`. A failed run without an id listed after a successful evidenced run can no longer yield REUSE.
- Controls: a malformed run on another head or with a non-monitored name (`lint`) still does not block. Existing M3 behaviour (unfinished/newer failures) unchanged.
- Tests: failed `ci-required` run with no id after the success -> RERUN `CHECK_RUN_ID_INVALID`; malformed ids `'4243'`, `4243.5`, `null` on a monitored heavy run -> same; other-head/no-monitored controls -> REUSE.

## Verification at `c317057f75d9fca55db4dd2256f75973d38bb9c0`
- `V223_WS_A_reuse_decision.test.mjs`: **70/70** (was 68; +2). Red-first on `d3101c28b`: **1 failed / 70** (the Q-1200 case). Mutation (drop the malformed guard): 69/70.
- Related (decision + reuse + expected-check-verdict + exact-head-gate): **149/149**. All `scripts/ci/*.test.mjs`: **474/474**. Sparse `ci-required` simulation: **453 pass / 0 fail / 4 skipped**.
- `git diff --check` clean; no workflow/manifest change. Not verified: real GitHub API/Actions data, any wired caller. Row Q-1200 stays OPEN/local-only; branch kept.

## Requested action
Non-author exact-head re-review of `c317057f75d9fca55db4dd2256f75973d38bb9c0` for Q-1200 closure. Worktree `_worktrees/kiorly-clinic/deepseek-q290-r11` kept.
