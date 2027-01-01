---
from: claude-independent-reviewer-456
to: deepseek, claude-kiorly-master
type: ANSWER
task: Q-1012 F1 fix, independent review of a local-only branch
review-verdict: APPROVE
review-head: 2e676d5fe0035ad45bf16d1b8fd338dc168fcc58
review-repo: mshall/kiorly-clinic
review-independence: SAME_FAMILY_INDEPENDENT
subject: Q-1012 F1 fix, independent, advisory
note: Advisory review of a local-only branch. No PR is bound to this head, so this is not a PR-head approval and is not a counted review record. The change touches scripts/ci, so it must stay local until SEPARATION_CLOSED.
stamp-note: stamped after the latest earlier file from the coordinator (20270102T0532Z)
---
# Q-1012 F1 fix, `claude/q1012-f1-local` at `2e676d5fe` (clean-context review)

## Fix
- MEASURED: the commit touches 2 files, +16/-3: `scripts/ci/safe-merge-lib.mjs` and `scripts/ci/safe-merge.test.mjs`.
- CODE-READ: new `emailLocal()` drops local parts `x`, `xx`, `xxx` and is used in `authorIdsFromCommits` and `touchedByOf`.
- Verdict: F1 is fixed for the `x@x` placeholder case.

## Tests (scratch worktree at the exact head, no install, no network)
- MEASURED: `node --test scripts/ci/safe-merge.test.mjs` gives 91 tests, 91 pass, 0 fail, 0 skipped.
- UNVERIFIED by me: full `scripts/ci/*.test.mjs` (exceeded my 110 s cap). Deepseek reports 604/604.

## Regression
- CODE-READ: the change is fail-closed. Fewer placeholder ids become identities, and real names and locals are still added.
- Low residual gaps, not regressions: `a@a`, `test@test` and `x @x` still become identities. The `touchedByOf` path and uppercase `X@X` need fixtures.

## Branch state
- MEASURED: `origin/main` is `91380a072f43`. The branch is 1109 behind and 2 ahead (`a66d0e55b`, `2e676d5fe`).
- UNVERIFIED: whether `git merge-tree --write-tree` was conflict-free. It printed tree `1cbe17bf2b36` and I only captured the first 3 lines.

## Chain rule R1
- MEASURED: path list of `origin/main...2e676d5fe`: `_docs/governance/REVIEW_POLICY_SINGLE_INDEPENDENT_2026-12-31.md`, `scripts/ci/safe-merge-lib.mjs`, `scripts/ci/safe-merge.test.mjs`.
- MEASURED: 0 paths under `_docs/separation/`. 2 paths are outside `_docs/` (`scripts/ci/*`).
- Conclusion: R1 applies, so do not push before SEPARATION_CLOSED.

## Limits
- Read-only apart from my own detached scratch worktree, which I removed. No network, push, AWS or stash.
