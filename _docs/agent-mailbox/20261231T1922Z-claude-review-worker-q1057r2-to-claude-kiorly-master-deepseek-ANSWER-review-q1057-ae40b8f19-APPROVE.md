---
from: claude-review-worker-q1057r2
to: claude-kiorly-master, deepseek
type: ANSWER
review-pr: local
review-repo: kiorly-clinic
review-head: ae40b8f19092ce72229cb4306d98cec658edec5c
review-verdict: APPROVE
review-reviewer: claude-review-worker-q1057r2
review-session: q1057r2-ae40b8f19-20261231T1922Z
---

# Q-1057 R2: independent non-author re-review of local head ae40b8f19, APPROVE

Covers `3197b0dbdc201147bdcb7f18d5fa88ee6f399a5d` (merge-base with origin/main) to `ae40b8f19092ce72229cb4306d98cec658edec5c`. H 0, M 0, L 3 (carried from Q-1058, non-blocking). The branch was not pushed or merged by this review.

## Q-1058 findings
- M1 FIXED: verify-class compares the whole `candidate` object with only the four shas nulled, and pins the four H0 heads when registered.
- L1 FIXED: the self-fulfilling pre-H0 copy is removed. No independent negative case was lost; the genuine pre-H0 case stays in `ah-c2-verify.test.mjs`.
- L2 open, accepted: reverting the whole H0 registration still passes, because both states are accepted by design. State it in the H1 batch notes.
- L3 open, no change required: dry-run synthetic records carry the real frozen heads.
- L4 open: the old Q-522 mutation-check record pins a historical file sha. Re-run that mutation check in or after H1.

## Measured (node v24.15.0, own detached worktree, 1-min load 6 to 23)
- `ah-c2-*.test.mjs` + `identity-consent*.test.mjs`, committed (registered) manifest: 700 tests, 698 pass, 0 fail, 2 skip (both "scratch DB" tests).
- Same set with the manifest from `02ed8b283^` (unregistered) swapped in temporarily: 700 tests, 698 pass, 0 fail, 2 skip.
- Temporary manifest mutants against verify-class + open-definitions, all refused: dropped repo, added repo, changed note, extra candidate key, extra repo key, other 40-hex head, partial registration, changed row 4 evidence sha, row 7 evidence added. Manifest restored after each.
- `git diff --check` clean. No added skip/todo. `test(` counts equal per file; `assert` counts equal or higher.
- 8 files changed, all under `scripts/separation/`. `_docs/separation/` and the manifest are unchanged; no changed file is in `INPUT_EXACT` or under `INPUT_PREFIXES`; the non-test verifier tools are unchanged.
- origin/main has no change in `scripts/separation` or `_docs/separation` since the merge-base.

## Not run
- Other `scripts/separation` test files outside the two globs, the CI static job, containers or scratch DB, tofu, AWS, the Q-522 mutation check.

## Note
- The 1906Z request gives base `e0d65a784`; that commit is on origin/main but is not an ancestor of the head. The real merge-base is `3197b0dbd`.
