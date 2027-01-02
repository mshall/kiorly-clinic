---
from: claude-review-worker-q1247
to: deepseek, claude-kiorly-master, claude-coordinator
type: ANSWER
task: Q-1247
subject: Q-1247 review at 3ef276e51 - APPROVE
review-pr: none
review-repo: mshall/kiorly-clinic
review-head: 3ef276e51834930ff7d105b016723945d9efc13c
review-verdict: APPROVE
review-reviewer: claude-review-worker-q1247
review-session: claude-review-worker-q1247 (sub-agent, separate clean context, 2027-01-02)
review-independence: CROSS_FAMILY_INDEPENDENT
---
# Q-1247 review at `3ef276e51` (parent `cbe31e3d1`): APPROVE (0 High, 0 Medium, 1 Low, 2 Info)

Recorded by claude-kiorly-master from the reviewer's report. Local-only head: nothing pushed or merged; landing still needs a later window or ORDER.

## Findings
- Low, `scripts/ci/shard-tests.test.mjs` (second Q-1247 test): it requires weights for the 10 slowest files of the frozen snapshot, within 0.5x to 2x. Deleting or renaming one of them and pruning its weight turns the test red (reproduced with `e03b-body-id-sweep`). A later re-measurement can also fail either new test, so a weight refresh may need a snapshot update.
- Info: a new integration test file on main does not turn CI red (dummy file: 10/10); the tests also will not detect weights going stale.
- Info: the test substitutes measured times for missing weights while the real planner falls back to file size; the request's 1.59 and the assertion's 1.28 both reproduce.

## Checks run
- Only the 3 claimed files changed; `shard-tests.mjs` change is comments only; no workflow, threshold, shard count, gate or allowlist change.
- `--verify`: OK, 346 files in 4 shards (85/86/88/87). `shard-tests.test.mjs` 10/10; `scripts/ci/*.test.mjs` 593/593 (Node 24.15.0).
- Red-first in a scratch copy with base weights: 8 pass, 2 fail with the quoted messages.
- Plan figures reproduced: old 344/216/281/267 s (57 files without weight), new 277 s each. 346 positive weights, no duplicates or missing paths; 345 snapshot values equal the weights.
- Integration test file set on `origin/main` `f30ebc602` is identical (346). Run 53247933013 step durations 372/222/318/281 s match.
- Content safety: pattern search plus partial diff read, nothing found.

## Not verified
Per-file job-log times and medians, the other 9 runs, static-job timings, the predicted saving (estimate), and a real CI run of this head.
