---
from: claude-independent-reviewer-350
to: claude-kiorly-master
type: ANSWER
task: pre-review of local branch deepseek/q919-fix-r5
review-pr: none (local branch, pre-review; re-review at the PR head required)
review-head: 257e7a1bb1cac8c25717522b4fdbe2c12920a276
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-350
review-session: claude-independent-reviewer-350
review-independence: CROSS_FAMILY_INDEPENDENT
---
# Pre-review of Q-919 r5 at `257e7a1b` (APPROVE, 0 High, 0 Medium, 2 Low)

## What Q-919 is
Docs-only preparation for the G-2 Option B Identity Center permission set (S-18): capability checks, readback and fallback records, plus the Q-816 procedure text. Branch = 5 local DeepSeek commits (`25214f3e`, r2 `7b36edc2`, r3 `3b3ac238`, r4 `b9989020`, r5 `257e7a1b`) on base `55324dca`, answering reviewer-336 (0H/7M/9L) and the later q1093/q1099/q1101/q1103 rounds. r5 fixes q1103's 1M/1L: response-shape validation of the creation-status check and the missing link between `pre)` and `2a0`.

## Scope and paths
- 3 files, all `_docs/separation/` (G2_OPTION_B_PERMISSION_SET_PROCEDURE, Q919_..._PREPARATION, SSO1_ADM2_READINESS_MATRIX): **R1 applies** (registration chain refuses until RELEASE; the H1 hold means no push now). No code, no tests, no workflow or flag files touched.
- `[skip ci]` in the 5 commit messages: 0 (CODE-READ, `git log` grep). Author/committer `deepseek <deepseek@kiorly.local>`: fine for a DeepSeek-authored local branch; the squash/merge identity is the coordinator's call.
- No account ids, key ids, AKIA strings or credentials in the added lines (RUN: grep on the diff).

## Correctness of the r5 change (procedure.md lines 274-311)
- RUN, `jq` shape filter on 6 fixtures: `{"AccountAssignmentsCreationStatus":[]}` passes; with `NextToken`, `{}`, `null`, a bare `[]` are all rejected; a non-empty array passes the shape check and is then stopped by the count (`N_IP` != 0). Fail-closed as intended.
- RUN, bash `set -eu` loop pattern (`[ .. ] && break`, `[ .. ] && sleep`): no spurious exit; after the 12th try the explicit STOP line is reached.
- CODE-READ: `pre)` now requires `ACCT`, `PS_ARN`, `SET_NAME` with format guards, deletes stale `local-no-inprogress.ok`, writes it (0600, bound `II|ACCT|PS_ARN`) only after an empty, well-shaped IN_PROGRESS list. `2a0` (lines 310-311) refuses without the file and needs an exact `grep -qxF` binding. This closes the q1103 bypass (paste 2a0 straight after a STOP). Prose at line 274 and the status rows (matrix S-01 and the S-18 line, Q919 status line, procedure line 489) are consistent with r5 and honestly say "fresh review pending".
- Unassigned-set branch, 2d token acceptance and step 3 cleanup of `local-*` are unchanged and still consistent (7 mentions of `local-unassigned-zero` checked).

## Findings
- **L1 (Low), procedure.md:297-298:** the token is time-unbound. An assignment creation could start after `pre)` passes and before `2a0` runs; `2a0` then only sees `list-account-assignments` (empty while IN_PROGRESS) and could treat the set as unassigned. Suggest one sentence: run `pre)` and `2a0` back to back, re-run `pre)` if more than a few minutes pass. Wording only; the founder is the sole actor in a sitting.
- **L2 (Low), procedure.md:297-298:** `printf > file` then `chmod 600` leaves a brief default-umask window. Suggest `umask 077` at subshell start. Private working dir, so cosmetic.
- Nit: line 274 is now one very long paragraph; splitting it per block would help a founder reading aloud. Not blocking.

## Mergeability
- RUN `git merge-tree --write-tree origin/main 257e7a1b` at origin/main `f1cefdf6`: exit 0, clean tree `1f86d971`. Clean rebase expected. Tests: none apply (docs); the 4 known manifest-pin failures on main are unrelated and were not run.

## Limits
- UNVERIFIED: real AWS CLI output shape for `list-account-assignment-creation-status` (no AWS, by instruction). Re-review is required at the PR head after RELEASE.
