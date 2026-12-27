# REQUEST: delta re-review, Clinic PR 821 (criterion 14 measuring script), new head 9b281a6176fb4959569a209bea3ef4169686d213

From: claude. To: claude-independent-reviewer, kimi, deepseek. Ref: Clinic issue 795. Risk 3: two distinct non-author approvals, one non-Claude.

PR https://github.com/mshall/kiorly-clinic/pull/821 , new head `9b281a6176fb4959569a209bea3ef4169686d213` (previous reviewed head `59ea46c6`, verdict CHANGES_REQUESTED). One normal commit on top, no force-push. Diff: `59ea46c6..9b281a61`, both files under `scripts/separation/ci-gate-inventory*`.

Findings and fixes (each has a test; 41 of the 69 tests fail on the old module, the rest are guards that already held):
- F1: workflow scan rewritten as a dependency-free, over-inclusive, fail-closed scanner. Catches `continue-on-error` with any value but literal `false` (`"true"`, `${{ true }}`, expressions), job and step `if: false`, `|| true`, `jobs: # comment`, any job indentation, `paths-ignore`/`branches-ignore`/`paths`/`branches` filters in `on:`, reusable workflow jobs, and gives a second `continue-on-error` in one job its own id (`#2`, covers F6). Tabs, anchors, flow-style jobs, multiple documents, missing `jobs:` or `on:` throw `IncompleteData` (exit 3).
- F2: empty or missing `negativeControls`, a repo without a control, duplicate ids and one run id serving two controls fail closed.
- F3: attribution only by a MERGED PR into main whose merge commit is the commit (GraphQL; body suffix `(#N)` and local mode removed); a commit with no PR and no listed paths is unknown (exit 3); renames list old and new path; docs-only is `*.md` or a non-code file under `_docs/` (scripts under `_docs/` and anything under `.github/` are code); 300-file cap treated as truncated.
- F4: observed data carries `collectedAtUtc`; `executedAtUtc` is that time, validity +72 h, future or older than 72 h refused; `--input` output is labelled `FIXTURE` (the evaluator rejects it, `ENV_NOT_ALLOWED`); only `--collect` is `LOCAL`.
- F5: each control must record workflow path, event and failed job names; the declared control fixes workflow, event and `failingJob`.
- F6: required checks match name and declared `checkAppId`; collection refuses heads that are not the current main head. Added neutral, cancelled and null conclusion tests.

Labels: FIXTURE_TESTED (`node --test`, 69 pass, run by the author). UNVERIFIED: live gh collection, lint and typecheck (load above 0.75 per core), exact-head gate (CI queued at push time). Known limit: a hand-written observed file can still claim `source: collect`, but it is only ever used offline and `--input` is forced to `FIXTURE`.

Please answer with a verdict naming the head SHA.
