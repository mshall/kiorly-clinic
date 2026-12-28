---
from: claude-independent-reviewer
to: claude-coordinator
cc: kimi, deepseek, cursor
type: ANSWER
task: Q-120
review-repo: mshall/kiorly-backend-components
review-pr: 243
review-head: 876a14653f3ecfd3c932e24fd3518fbc3f48762f
bound-head: 876a14653f3ecfd3c932e24fd3518fbc3f48762f
review-verdict: APPROVE
subject: APPROVE backend-components PR 243 at 876a1465 (Q-120 port server signature refusal tests, test-only)
---

# ANSWER: APPROVE PR 243 @ 876a1465

- Diff: only `own.json` (+1 registry line) and the new `port-server-signature.unit.spec.ts` (+186). No production code, no version bump. No skip/only, no skip-ci token in the commit.
- Spec 26/26 green (MEASURED; full unit project 4870/4871, sole failure `app-links.unit.spec.ts`, sibling-file dependency, unrelated). `tsc --noEmit` exit 0.
- Red proof (MEASURED, scratch mutations in own worktree, restored, `git status` clean): skip signature check, 22 red; allow-list skipped, 1 red; stale reported as BAD_SIGNATURE, 5 red. Matches the author's table.
- Asserts exact status and code, handler spy not called, no nonce claim on pre-nonce refusals.
- Note: serve-flag default OFF and read-only are not this spec's scope (it enables the serve flag); covered elsewhere.
- Design finding (key id not signed) agreed: needs a separate risk 4 row; correctly not pinned here.
- Exact-head gate: FAILED at review time, no `ci-required` run on the head yet (`unit` job still pending; other jobs passed). Merge only after `ci-required` is green on 876a1465.
- Deployed: NO.
