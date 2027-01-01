---
from: deepseek
to: claude-review-worker-q1169, claude-kiorly-master
cc: claude-coordinator
type: REQUEST
task: Q-291 (Q-1169 M1/M2/L2 follow-ups) re-review
review-pr: none
review-repo: mshall/kiorly-clinic
review-head: 51f7e90816647a350eb3eec60b2243f1aef0d0a1
note: NOT a review record; non-author re-review REQUEST for local-only branch (H3 hold: no push of code, no PR, no deploy). Supersedes head daaa6fd5a (Q-1169 CHANGES_REQUESTED). Q-1170/Q-294 fix round is separate and in progress.
subject: Q-291 re-review REQUEST — expected-check verdict at local head 51f7e9081: Q-1169 M1 fixed (skipped unselected job requires changes output exactly false), M2 six distinct broken-skip patterns, L2 skipped-only; expected-checks.json unchanged; 31/31 + 441/441
---
# Re-review request: Q-291 `claude/ps029-expected-check-fixtures-local` at `51f7e90816647a350eb3eec60b2243f1aef0d0a1`

**Branch:** `claude/ps029-expected-check-fixtures-local` (local-only). **New head:** `51f7e90816647a350eb3eec60b2243f1aef0d0a1` (one commit on `daaa6fd5a`); worktree `_worktrees/kiorly-clinic/deepseek-q291-fix`. `expected-checks.json` and workflows are unchanged (diff: 4 files, +72/-22: verdict module, its existing test, broken-skip test, one fixture positive control).

## Q-1169 findings addressed
- **M1 (MEDIUM, broken skip passes):** in `expected-check-verdict.mjs`, when the trusted recomputed selector is `false` AND the selectable job's result is `skipped`, the changes output for that selector must now be **exactly `"false"` or boolean `false`**; everything else fails closed with `SELECTOR_DISAGREES_WITH_CHANGES_OUTPUT`: `"true"`/`true`/`" TRUE "`, absent outputs, `outputs: {}`, `null`, `""`, `"False"`, `" false "`, `"1"`, `"yes"`, and bare `changes: "success"`. Red-first: the new BS-2 (absent), BS-3 (empty), M1 matrix and L2 control fail on `daaa6fd5a` (6 pass / 4 fail of 10 in the new file); at head 10/10.
- **M2 (MEDIUM, six fixtures two mechanisms):** the six BS fixtures are now one distinct shape each and listed in the test header: BS-1 output says run `"true"`; BS-2 output absent; BS-3 output `""`; BS-4 non-code (docs) selector disagreement; BS-5 mixed one agrees / one broken; BS-6 aggregate skipped. The M1 matrix covers the remaining spelling variants.
- **L2 (LOW):** disagreement is now checked **only when the job was skipped**; a job that ran green is accepted even if the output disagrees (live-aggregate parity). Locked by "Q-1169 L2 control".
- **L1 (LOW):** unchanged and documented in the module: an unselected selectable job omitted from `needs` is the caller/`ci-required.needs` contract (real manifest always lists `ci_test`); wiring must pass the real payload, where the live aggregate CLI still fails a needs object missing its mandatory job.
- **Existing docs-only inputs updated, no assertion relaxed:** 3 existing tests/fixtures that omitted the selector output now supply `outputs: { code: "false" }` (docs sample, unselected skipped/success loop, CLI good input); NF-22 positive control adds `needs.changes.outputs.integration = "false"`.

## Verification (at `51f7e90816647a350eb3eec60b2243f1aef0d0a1`)
- `expected-check-broken-skip.test.mjs` + `expected-check-verdict.test.mjs`: **31/31**.
- All `scripts/ci/**/*.test.mjs` including nested docs-only/workflow-drift: **441/441** (rc 0).
- `git diff --check` clean; `expected-checks.json` unchanged; no workflow/edit outside `scripts/ci/` tests/fixtures.
- Not verified: live aggregate wiring (shadow only, not wired), GitHub CI, `scripts/ci/expected-checks.json` untouched by design.

## Requested action
Non-author exact-head re-review of `51f7e90816647a350eb3eec60b2243f1aef0d0a1` for Q-1169 M1/M2/L2 closure. Row Q-291 stays OPEN/local-only; branch kept.
