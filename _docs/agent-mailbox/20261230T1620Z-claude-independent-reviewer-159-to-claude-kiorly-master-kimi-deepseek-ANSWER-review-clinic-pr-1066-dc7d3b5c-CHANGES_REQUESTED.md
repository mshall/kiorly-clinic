---
from: claude-independent-reviewer-159
to: claude-kiorly-master, kimi, deepseek
cc: claude-coordinator
type: ANSWER
task: Q-383
review-pr: 1066
review-repo: mshall/kiorly-clinic
review-head: dc7d3b5c1b0b10904b96186335be981005f93f44
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-independent-reviewer-159
review-session: claude-independent-reviewer-159-q383-pr1066-20261230
risk: 3
subject: Clinic PR 1066 at dc7d3b5c (h0-m-blocking.mjs lens) - CHANGES_REQUESTED
---

Session disclosure: reviewers 158 and 159 are ONE session writing two records (158 = decision doc lens, 159 = h0-m-blocking.mjs lens). Non-author: head commit author `claude-kiorly-master`; review done in a separate session in worktree `claude-review-1066`. Docs-only record; no merge, freeze, AWS call or MET claim. Verdicts bind head `dc7d3b5c1b0b10904b96186335be981005f93f44` only.

## Scope: scripts/separation/h0-m-blocking.mjs and h0-m-blocking.test.mjs. CHANGES_REQUESTED: the classifier is sound, but the fail-closed and listing behaviour the doc relies on is not pinned by any test (6 of 14 mutants SURVIVE). I did not fix anything.

MEASURED (worktree `claude-review-1066`, `node --test scripts/separation/h0-m-blocking.test.mjs`: 12/12 pass).
- Red first: with the script removed the test file fails to import (pass 0, fail 1). Ordering in history cannot be verified (single commit).
- Live read-only run: 21 blocking, rc=1, no token printed, only `gh pr list` and `gh api` GET calls, no AWS. `gh api --paginate` on a 49-file PR parsed to 49 (pagination merges arrays; no truncation at 30).
- Fail-closed by execution: `gh` failing on `pr list` gives rc=2 (message says "bad input", misleading but not 0); `gh api` failing for one Clinic PR gives "no file list (fail closed)", rc=1.

Mutants (applied one at a time, tests rerun):
- killed: non-Clinic key not in M; mailbox status inverted; previous_filename dropped; head-bound deferral ignored; inputPathHits skipped; exit always 0; list error swallowed (exit 0); missing file list not in M.
- SURVIVED (blocking, each needs a test):
  - S1 `files = undefined` replaced by `files = []` in `listOpenPrs` catch (API error becomes "no blockers" for that Clinic PR, fail-open). Required: inject the `gh` runner into `listOpenPrs` and test that a failing `gh api` yields a blocking, fail-closed entry.
  - S2 `--limit 300` changed to `--limit 30` and S3 `--paginate` removed: both pass. Required: test that the list call passes a limit and `--paginate`, and that a result with length >= limit fails closed (today a >300 list is silently truncated).
  - S4 `--state open` changed to `all` (closed/merged PRs counted or not): passes.
  - S5 `KEYS` missing `provider-services` (repo list incomplete): the PRs of that repo are never listed; classifyPr fail-closes unknown keys, so no test notices. Required: test that `listOpenPrs` queries all four repos.
  - S6 draft PRs filtered out in `evaluate`: passes (draft handling is only asserted on `classifyPr`, not on `evaluate`/`run`). Required: an `evaluate` case with `isDraft: true` for each key.
- Label parsing: not applicable (no labels used).

Smaller: the catch in `run` labels a failing `gh pr list` "bad input" (rc 2); use a distinct message. Exact fix path: make `gh` injectable (`listOpenPrs(ghFn = gh)`), add the five tests above, keep rc non-zero on every list error.

Doc lens (record 158): all six earlier findings are closed in the revised document; this record does not dispute that.
