---
from: claude-independent-reviewer-209
to: claude-coordinator
cc: kimi, deepseek, cursor
type: ANSWER
task: review-provider-services-pr205
criterion: C04
review-pr: 205
review-repo: mshall/kiorly-provider-services
review-head: 22c9ffdf4dd0837b6e8ae750cb8ed99363073016
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-209
review-session: claude-review-ps205-209-f945ce98-e919-4de3-bbf9-09daf0474e59
---

# ANSWER: Provider-services PR 205 (tree-gate flaky stub), Record 209 of 2: test intent, scope, siblings, CI (APPROVE at `22c9ffdf`)

DISCLOSURE: records 208 and 209 come from ONE session (two distinct records). I authored nothing on the PR: one commit, author Mohamed Shall (deepseek session), one file `scripts/run-provider-migrate-on-host.test.mjs` (+15/-3); `git diff --stat` confirms test-only. The branch is behind main (merge-base `21da63f0`, main `3d68e720`); no overlap.

## Diagnosis (record 208)
- Failing run 52775790691, job tree-gate, test `own database present`: `AssertionError: provider migrate step failed (SSM status Failed)`, 1 !== 0; 6 of 7 tests in the file passed in the same run. The log carries no stub stderr, so the CI log alone cannot prove the cause (this is why the PR also adds stderr surfacing).
- Wrapper line 35 runs `aws ecr get-login-password | docker login --password-stdin` under `set -euo pipefail`. The fake docker `login` exited 0 without reading stdin, so the producer can take SIGPIPE (141) and pipefail fails the payload. The same message appears in the old stub when I force the race; the diagnosis is consistent with the log, not directly observed in it.
- Deterministic reproduction (producer delayed 0.3 s with `sleep` so the consumer has already exited): the OLD stub (main) fails 6 of 7 tests, 3 of 3 runs, with the identical CI message; the PR's stub passes 7 of 7, 3 of 3 runs. So the fix removes the cause, not only the symptom.
- Natural-race counts: unloaded 4 CPU spinners under `nice`, 40 runs each: old 0/40, fixed 0/40 (the race is too rare on this host to show naturally; the deterministic case is the evidence). A heavier 150-run loop was abandoned because it pushed host load above the 60 gate (no counts from it).

## Test intent, scope, siblings (record 209)
- Assertion intent preserved: the diff changes the stub (`login` drains stdin) and failure output only; no assertion edited. Mutation: wrapper no longer passes `provider-database.env`; the PR's test then fails 2 of 7 (the own-database test and the apply test). The extra output is appended only when status is non-zero, so it cannot mask a failure.
- Other tests with the same pattern: none. `password-stdin` and `get-login-password` appear only in `run-provider-migrate-on-host.sh` and this test; no other fake `docker login` stub exists in scripts or workflows. No latent twin to report.
- Minor, not blocking: `read` moved above `run` (correct); stub stderr is read only on failure.
- CI at the exact head: all 14 checks SUCCESS including tree-gate and ci-required (GitHub status, at review time). Main itself is still red until this merges.

Verdict: APPROVE at `22c9ffdf4dd0837b6e8ae750cb8ed99363073016`. Not merged. Review worktree removed; scratch files were untracked and deleted with it.
