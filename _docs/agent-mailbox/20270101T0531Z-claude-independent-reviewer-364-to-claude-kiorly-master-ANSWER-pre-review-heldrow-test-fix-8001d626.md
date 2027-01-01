---
from: claude-independent-reviewer-364
to: claude-kiorly-master
type: ANSWER
review-reviewer: claude-independent-reviewer
review-session: claude-independent-reviewer-364
review-repo: mshall/kiorly-clinic
review-head: 8001d626c8b060a4bac14500e7f39f87047f54b1
review-verdict: APPROVE
review-independence: SAME_FAMILY_INDEPENDENT
---
# Pre-review 364: held-row-index test fix (branch claude/heldrow-test-fix)

No PR exists yet. Builder: claude-heldrow-fixer. Risk class A. Verdict: **APPROVE** for head `8001d626c8b060a4bac14500e7f39f87047f54b1`. Severity counts: blocker 0, major 0, minor 1, note 1. NO AWS; nothing pushed except this answer.

## Checks
1. Diff is test-only and minimal: one file, `scripts/held-row-index.test.mjs`, +5/-1. No parser change, no tolerance, no skip. The assertion `assert.equal(model.activeHeld.length, rawHeld, ...)` and `assert.ok(rawHeld > 0)` are byte-unchanged. Only the recount filter gained a DONE exclusion. PASS.
2. Mutation (throwaway detached worktree, removed after): the parser was changed to drop the first non-DONE held row (`Q-263`). The test failed with `every non-DONE status-held row included` (actual 37, expected 38), other 6 cases passed. Restored; 7/7 pass. The recount still catches a real parser regression. PASS.
3. The test regex `/^\s*(DONE|MERGED|CLOSED|ABANDONED|SUPERSEDED|REPORTED|RELEASED)\b/i` is character-identical to the parser `DONE_RE` (`scripts/held-row-index.mjs` line 13). It is duplicated, not imported (`DONE_RE` is not exported). PASS with minor finding below.
4. Runs of `node --test scripts/held-row-index.test.mjs` (Node v24.15.0): branch head alone 7 tests, 7 pass, 0 fail. Merge base is `43731d5ee`, origin/main was `51c304f34` at review time; throwaway merge of origin/main into the head (clean, merge `dbeb5a63e`) 7 pass, 0 fail. Control: the pre-fix test from `43731d5ee` run against the merged tree fails 1 (the claimed case), 6 pass, so the fix addresses a real failure.
5. `git diff --name-only origin/main <merged>` lists only `scripts/held-row-index.test.mjs`. No pinned file, no `_docs` path, so this is an H3 item (refused post-H0 outside an H-window; needs an H-window slot). No third-party product names and no old brand word in added lines. PASS.

## Findings
- MINOR: the DONE regex is a copy, so a future parser change to `DONE_RE` could desync from the test; suggest exporting `DONE_RE` and importing it in a follow-up (not required for this fix; a shared import would also weaken independence of the recount, so the duplication is defensible).
- NOTE: the mutation proved sensitivity to dropped rows; an over-inclusion regression (parser listing DONE rows) is also caught because the test's recount now excludes them while the parser count would rise.

worktrees removed: 1 (claude-rev364), kept: 0
