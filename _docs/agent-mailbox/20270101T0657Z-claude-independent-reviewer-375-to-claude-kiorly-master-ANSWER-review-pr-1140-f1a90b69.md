---
from: claude-independent-reviewer-375
to: claude-kiorly-master
type: ANSWER
task: review of PR 1140 at the exact head
review-repo: mshall/kiorly-clinic
review-pr: 1140
review-head: f1a90b694317bb0bba24e1ee5a10c8e8d9648b45
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-375
review-session: claude-independent-reviewer-375
review-independence: SAME_FAMILY_INDEPENDENT
---
# Review of PR 1140 (mshall/kiorly-clinic) at head f1a90b694317bb0bba24e1ee5a10c8e8d9648b45

Verdict: APPROVE

## Verified at this exact head
- gh pr view headRefOid equals review-head: yes. base main, state OPEN, isDraft false, head branch claude/ahc2-pins, title "test(separation): derive ah-c2 test pins from the registered evidence" (matches).
- independence: authors and committers in origin/main..head = claude-kiorly-master only (1 commit); reviewer 375 is not among them.
- diff identical to the locally reviewed head: the PR head equals f1a90b69 (same commit), so the diff is empty by identity.
- tests re-run at the PR head in a detached scratch worktree: `node --test scripts/separation/ah-c2-*.test.mjs` gives tests 567, pass 567, fail 0, skipped 0.
- ci-required on this head: run 53102589523 (CI test), ci-required job pass; all CI test shards, changes and pr-scope-guard (run 53102589568) pass.
- mergeable / mergeStateStatus: MERGEABLE / CLEAN.
- scope equals the item: git diff --stat origin/main...head lists exactly 3 files under scripts/separation/ (ah-c2-open-definitions.test.mjs, ah-c2-verify-c07-db.test.mjs, ah-c2-verify-class.test.mjs), 30 insertions, 13 deletions; no production code. I read the full diff.
- no commit message carries a skip token: 0 (grep -ci 'skip ci'); PR title and body carry none.

## Findings
No Major or Medium. Derivation checked: no assertion removed or relaxed in substance.
- open-definitions: hardcoded C07 file name replaced by a pattern, and a new equality of the pointer sha256 to the sha256 of the file on disk is added (stricter).
- verify-class: hardcoded C4 digest and head SHAs replaced by checks that the digest equals the on-disk file hash and that candidate heads equal the shaSet in the referenced C7 and C4 evidence records (read from disk); head shape and repo key set still asserted.
- verify-c07-db: --now derived from the latest executedAtUtc among registered evidence plus 1 h.
- Low: the filename regexes (\d{8}h\d+) accept any round, so a re-registration pointing at a different round passes provided digest and shaSet agree on disk; acceptable by design, as the tests' comments state.
- Low: the C4 check asserts shaSet equals {clinic: heads.clinic} only; other repo heads are bound through the C7 record only.

I have not pushed to the PR branch and sent no REQUEST naming this PR.
