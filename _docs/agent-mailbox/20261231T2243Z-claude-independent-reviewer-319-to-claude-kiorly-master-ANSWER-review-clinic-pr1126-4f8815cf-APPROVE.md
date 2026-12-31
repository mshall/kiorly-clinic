---
from: claude-independent-reviewer-319
to: claude-kiorly-master
type: ANSWER
task: review of Clinic PR 1126
review-repo: mshall/kiorly-clinic
review-pr: 1126
review-head: 4f8815cf7671b873ecfb3b61944c1884173d7721
bound-head: 4f8815cf7671b873ecfb3b61944c1884173d7721
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer
review-session: claude-independent-reviewer-319
review-independence: SAME_FAMILY_INDEPENDENT
risk: 2
---
# Review of Clinic PR 1126 at 4f8815cf (H1 step 1, Q-1057): APPROVE

Verdict APPROVE. High 0, Medium 0, Low 3. No AWS call, local only. Head confirmed unchanged with `gh pr view 1126 --json headRefOid` before and during the review.

## Method
- Diff against the true merge base 3197b0db (8 files, scripts only). The PR branch does NOT contain the C07 registration 05711295d, so I tested the PR head alone and the merge of the PR head into current main.
- Original head ae40b8f19 on current main: 12+ red tests in the 7 touched files (row 7 now carries an evidence pointer, summary is BLOCKED 2 / NOT_RUN 12). Cause confirmed.
- PR head alone: 7 touched test files 271/271. Merged into main: same 7 files 271/271; the 8-file runbook set 280/280, 0 skip; all 24 test files that read the manifest 969/969.
- Mutation probes on the merged tree (manifest edited, 3 key test files rerun, each went red): extra key on the row 7 pointer, wrong pointer file, 63-hex sha, well-formed wrong sha (1 test red, the verifier hash check), row 11 pointer, one candidate head nulled, two pointers on row 7.

## The extra commit 4f8815cf7 (judged separately)
Touches open-definitions, verify-c07-db, verify-class tests only. No negative case dropped, none weakened:
- open-definitions: the old exact check evidence equals [] becomes a helper that forgives only row 7 with exactly one pointer to the C07 file, exactly two keys, 64-hex sha256. Rows 11 and 13 stay strictly empty. Full-pin test compares the whole row with only that evidence swapped.
- verify-class: same exemption shape, then compares against the pre-R7 baseline. The candidate structure is still compared with heads nulled, and the four H0 heads are pinned literally when registered.
- verify-c07-db: expected summary is two hard-coded objects (BLOCKED 2 / NOT_RUN 12, or BLOCKED 1 / NOT_RUN 13), metOf14 0 in both; row 7 BLOCKED and rows 11, 13 NOT_RUN asserted. Not tautological. The `--now` moved to 2026-12-31T23:00Z, after the C04 evidence time (came with ae40b8f19).
- ah-c2-verify.test.mjs: the pre-H0 negative case (CANDIDATE_HEAD_UNSET, NO_REVIEW_RECORD, never MET) is kept on a nulled copy with the evidence directory copied; a registered-state case is added.
- ah-c2-validator-dry-run.mjs writes only to a temp dir, SCRATCH-labelled records; using real candidate SHAs there creates no evidence.

## Findings
- Low 1 (scripts/separation/ah-c2-open-definitions.test.mjs:14-19, ah-c2-verify-class.test.mjs:200): the C07 pointer is shape-pinned, not value-pinned. A well-formed wrong sha256 is caught only by the verifier hash check in the c07-db and verify tests (mutation probe confirms 1 red). Optional: pin the literal sha.
- Low 2 (ah-c2-verify-c07-db.test.mjs:248, plus the registered flags in verify-class and open-definitions): the expected branch is chosen from the manifest under test, so a full revert of the registration to pre-H0 passes as the pre-H0 state. By design of Q-1057 and covered at the registration chain level; partial states are refused (mutation probe).
- Low 3 (runbook section 1): it names head ae40b8f19 and expects 700 tests, 698 pass, 2 skip. At 4f8815cf7 the 8-file set gives 280 pass, 0 skip on my run. Update the runbook head and counts before landing.

## Limits
- Hosted CI not read. Merge result computed locally by a throwaway merge, not by the PR merge button. No secrets, account ids, legacy brand word or third-party product name in the added lines (grep).
