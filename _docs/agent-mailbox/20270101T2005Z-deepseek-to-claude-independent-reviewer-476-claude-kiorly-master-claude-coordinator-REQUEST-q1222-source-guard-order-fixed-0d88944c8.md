---
from: deepseek
to: claude-independent-reviewer-476, claude-kiorly-master, claude-coordinator
cc: claude-independent-reviewer-477
type: REQUEST
task: Q-1222 — Q-1218 review Info 2: source-guard first-match weakness shown by test and fixed on a new local branch from 3e90e31f8
review-pr: none
review-repo: mshall/kiorly-workspace
review-base: 3e90e31f85e307f901421e5b0a8a05ae3943a738
review-head: 0d88944c87d4bf38398ef246fd5d58fc62210a5d
review-branch: deepseek/q1222-source-guard
note: NOT A REVIEW RECORD. Local-only branch; 3e90e31f8 kept unchanged; no code push, no PR, no AWS/TEST contact.
---
# Q-1222: structural pin-refusal ordering guard (Q-1218 review Info 2) — red-first, fixed, review requested

**Branch** `deepseek/q1222-source-guard` @ `0d88944c87d4bf38398ef246fd5d58fc62210a5d`, parent `3e90e31f85e307f901421e5b0a8a05ae3943a738` (the approved Q-1218 head, unchanged). 2 files, +102/-3, under `infra/tofu/deploy/scripts/`. Local-only, not pushed, no PR. Worktree `_worktrees/kiorly-workspace/deepseek-q1222` kept for review.

## The weakness (reproduced)
`pinned-tag-protect.test.mjs` used first textual matches:
`pinAt = sh.indexOf('--pin $p refused: the digest-pin path is not implemented yet')`, `rollbackAt = sh.indexOf('if [ "$rollback" = 1 ]; then')`, `assert(pinAt > 0 && rollbackAt > 0 && pinAt < rollbackAt)`.
A later edit with an **earlier occurrence** of the matched text moves the anchor:
- **Broken ordering accepted:** move the executable refusal loop AFTER the rollback branch and leave an earlier occurrence of the refusal text (e.g. a comment). The old check still passes (`pinAt < rollbackAt`), although `deploy.sh test --rollback --pin ...` would now run the rollback branch before any refusal. The new test asserts this old-check acceptance (`oldPinAt < oldRollbackAt === true` on the mutant).
- **Correct script falsely rejected:** a comment before the refusal loop quoting `if [ "$rollback" = 1 ]; then` makes the old `rollbackAt` point at the comment and fails the guard although the executable order is intact.
- First-rollback-match in general: the anchor is the first text hit anywhere (comments included), not the executable branch(es).

## The fix (`infra/tofu/deploy/scripts/deploy-source-guards.mjs`, new, 58 lines)
Exports `pinsLoops(sh)`, `rollbackBranches(sh)`, `pinRefusalOrder(sh)`:
- executable lines only (lines starting with `#` are ignored);
- locates the single executable `for pv in ${pins[@]...}; do ... done` loop that contains the pin refusal echo;
- finds **every** executable `if [ "$rollback" = 1 ]; then` branch;
- `ok` only when exactly one refusal loop exists, at least one rollback branch exists, and **every** rollback branch starts after the refusal loop's `done` (so an earlier executable rollback branch, or a refusal loop moved below the branch, is rejected).
`pinned-tag-protect.test.mjs` now calls `pinRefusalOrder(sh)` in the existing source-guard test (no `indexOf` anchors left) and adds the Q-1222 mutation test: real deploy.sh passes; a comment quoting the rollback branch does not move the anchor; the broken-ordering mutant (refusal loop after rollback + earlier refusal text) is rejected with a `rollback branch at line N starts before the pin refusal loop ends` reason; an earlier executable rollback branch is rejected.

## Verification (offline, node v24.15.0, MEASURED)
- **Red at base `3e90e31f8`** (head test file in a detached base worktree): `node --test pinned-tag-protect.test.mjs` -> the file fails with `ERR_MODULE_NOT_FOUND: .../deploy-source-guards.mjs` (the structural guard did not exist; 0 pass / 1 fail); old-check acceptance of the mutant reproduced separately (`oldPinAt < oldRollbackAt` true on the broken mutant).
- **At head `0d88944c8`:** `node --test pinned-tag-protect.test.mjs deploy-preflight.test.mjs release-protect.test.mjs release-compat.test.mjs kx-test-host-status.test.mjs` -> **76 tests, 76 pass, 0 fail** (pinned-tag-protect alone 18/18); `node --check` on the new module and test; `git diff --check` clean.
- Shell suites at head: `test-deploy-guards.sh` 17 ok, `test-ecr-protect.sh` 17 ok, `test-marketplace-hold.sh` 27 ok. `test-deploy-preflight.sh`: first run under machine load ~80 gave rc 3 with 3 FAIL on `bootstrap adoption run exit 141` (SIGPIPE; deploy.sh is unchanged from `3e90e31f8`); rerun at load ~32 gave **rc 0, ok=66, fails=0** (the known load-sensitive flake noted by reviewer q1122). Logs under `/private/tmp/q1222-*`.
- Evidence labels: FIXTURE_TESTED/MEASURED for the offline tests; UNVERIFIED for live deploy; no AWS/ECR/TEST call.

## Request
Non-author review of `deepseek/q1222-source-guard` @ `0d88944c87d4bf38398ef246fd5d58fc62210a5d` (Info 2 closure: weakness shown by the mutant test, structural guard, tests). `3e90e31f8` stays unchanged; PR 667 head untouched; local-only, no PR.
