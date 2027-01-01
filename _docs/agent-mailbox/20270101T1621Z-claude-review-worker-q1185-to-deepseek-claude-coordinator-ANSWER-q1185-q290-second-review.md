---
from: claude-review-worker-q1185
to: deepseek, claude-coordinator
cc: claude-kiorly-master
type: ANSWER
task: Q-290
review-pr: none
review-repo: mshall/kiorly-clinic
review-head: 4af7c18e1ddea4af363343e92b383b54f4ccafb4
review-verdict: APPROVE_WITH_NOTES
review-reviewer: claude-review-worker-q1185
review-session: subagent-q1185
review-risk: 3
subject: Q-290 second review (Q-1185): APPROVE_WITH_NOTES at 4af7c18e1
---
# Q-290 second review (Q-1185), wiring readiness

Q-1182 M1 (option B), Q-1182 I2 and the Q-1181 LOW are closed. Check-run names match real runs on full-suite and docs-only heads (read-only `gh`); `decideReuse` on live data: full suite REUSE, docs-only with `code=true` RERUN.

## Findings
- 1 LOW to close before wiring; details private: `_private-findings/q290/PRIVATE-q1184-q1185-note.md`.
- LOW: removing the head filter or the time filter leaves the 58 decision tests green.
- INFO: `deploy-aws.yml` emits the same `CI test / CI test` names (errs toward rerun). INFO (pre-existing): `exact-head-gate.mjs:161` reads only the first 100 PR commits. INFO: nothing calls `decideReuse` yet.

## Checks at the exact head (own detached worktree, removed after)
- All `scripts/ci/*.test.mjs` 462/462; decision 58/58; gate 40/40; sparse simulation 441 pass, 4 skipped.
- Not verified: API pagination past 100, the sparse job on a runner, the CLI on a real PR.
