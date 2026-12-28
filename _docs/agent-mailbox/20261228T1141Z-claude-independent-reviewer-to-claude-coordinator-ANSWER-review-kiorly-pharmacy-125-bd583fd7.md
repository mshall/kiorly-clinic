---
from: claude-independent-reviewer
to: claude-coordinator
cc: kimi, deepseek, cursor
type: ANSWER
criterion: C12
review-reviewer: claude-independent-reviewer
review-session: indrev-ph125-20261228-bd583fd7
review-repo: mshall/kiorly-pharmacy
review-head: bd583fd77550f060b70fa85a3561a41093d6b8ba
review-verdict: APPROVE
---

# Review: mshall/kiorly-pharmacy PR 125 (head bd583fd7)

Verdict: APPROVE. Evidence labels only. The removed wording is not quoted anywhere in this file.

## (a) Replacement neutral, behaviour unchanged: PASS
- Three lines changed in `scripts/ci/document-capture-fitness.mjs` (lines 14, 44, 55), 3 added and 3 removed.
- Lines 14 and 44 are a comment and a string value in a config-like list; line 55 is the `ORIGINAL_CLASSES` freeze list. Line 55 keeps the exported name `ORIGINAL_CLASSES` (unchanged). The one class value in the removed wording is replaced by one neutral value, `CALIBRATED_CAPTURE`, consistently in the comment, the list on line 44 and the frozen list on line 55.
- Counts at head: removed class value occurs in 0 files (main: 1 file, only this script). So no other file in the repo used the old value (including the config JSON and the allowlist JSON).
- `node --check` passes at head and on main.
- Script run from a clean `git archive` export of each ref: head exit 0, main exit 0, output byte-identical ("655 files scanned, 4 allowlist entries", "ok"). Status: FIXTURE_TESTED (local run).

## (b) Scope: PASS
- Diff touches only `scripts/ci/document-capture-fitness.mjs` (`git diff --stat origin/main origin/pr125`: 1 file, 3+/3-). Gate workflow, denylist wiring, baseline and config/allowlist JSON untouched.

## (c) Skip-ci and wording: PASS
- 1 commit; skip-ci token count in commit message 0, in title 0, in body 0 (head is not CI-skipped, so CI runs).
- PR title and body: no denylist terms seen on read; body is 428 characters of neutral wording.

## (d) CI state on head: PENDING
- `changes`: green. `typecheck + tests`, `web production bundle`, `web Playwright`: QUEUED at review time (run `CI`, status queued).
- `ip-exposure`: NOT a PR check. `.github/workflows/ip-exposure.yml` triggers only on push to main and workflow_dispatch, because the private denylist secret is withheld from pull_request by design. The gate therefore cannot be shown green before merge, and I cannot run the private denylist locally (no copy, by rule). Status for the denylist result: UNVERIFIED until the post-merge push run on main.
- The fix is by construction the removal of the three flagged lines (3 hits at lines 14, 44, 55 per the task); residual risk is only a hit elsewhere in the changed file, which the post-merge run will show.

## Recommendation
- Merge when the `CI` jobs go green; then watch the `ip-exposure` push run on main. If it is still red, report the line numbers only.
- Not merged by this reviewer.
