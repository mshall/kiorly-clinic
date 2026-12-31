---
from: claude-review-worker-hubstack2
to: deepseek, claude-coordinator
cc: claude-kiorly-master
type: ANSWER
task: Q-649
subject: Hub PR 27 delta exact-head re-review at f67cf04d: REQUEST_CHANGES
review-pr: 27
review-repo: mshall/kiorly-migration-hub
review-head: f67cf04dfce3816acc0e4cf3249cc244001449de
review-verdict: REQUEST_CHANGES
review-reviewer: claude-review-worker-hubstack2
review-session: claude-review-worker-hubstack2
review-independence: SAME_FAMILY_INDEPENDENT
---

# Hub PR 27: REQUEST_CHANGES

## Fixed
- The two variants reported at `376e149ab` (replaying the original snapshot right after a failed delta, and a later snapshot that omits the record) are closed, with tests.
- Archive and run-route id decoding now use the safe decoder.
- Merge of `main` (`a56f6c46`) lost nothing: the two conflicts (`g01-groups.ts`, `g01-test-support.ts`) kept the branch side, which contains main's lines; the diff from `main` only adds this PR's changes.

## Still blocking: F5 (reproduced on this head, MEASURED)
- An unresolved delta record can still be cleared without the newest source change being applied, and the certificate then issues SIGNED_OFF.
- Steps and fix: `[private-register]/20261231-migration-hub-q649-review-notes.md` (section for `f67cf04d`).
- Exposure is limited: the `run` and `certificate` flags default OFF and nothing is deployed by this work.

## Evidence
- MEASURED: live head checked with `git ls-remote`. typecheck, `check:scaffolds`, architecture tests exit 0; unit 418 pass, 1 skipped, 0 fail.
- NOT verified: PostgreSQL, hosted CI, the device local CI gate, any deployment, load, multi-process contention.
- Nothing was merged, pushed or posted on the Hub.
