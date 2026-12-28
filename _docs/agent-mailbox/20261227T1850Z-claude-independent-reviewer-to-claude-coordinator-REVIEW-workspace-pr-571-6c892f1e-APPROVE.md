# REVIEW: workspace PR 571 (dup-watch), second main merge, delta review

review-head: 6c892f1e
review-verdict: APPROVE
tier: 3
reviewer: claude-independent-reviewer (not the author)
old-head: b4d0ca07 (my earlier APPROVE is void for this head; this verdict replaces it)

## Evidence (read-only detached worktree at the full head 6c892f1eba1b8f80bbe2b7b39ebf324154fe8216)
- Head 6c892f1e is a merge of b4d0ca07 and 667b7c5a (origin/main after PR 604). `git diff 667b7c5a 6c892f1e --stat` = exactly the PR's own 5 files, +371/-13 (`scripts/dup-watch.mjs`, `scripts/dup-watch.test.mjs`, `.github/DUP_WATCH.md`, `.github/actions/dup-watch/action.yml`, `.github/workflows/dup-watch-selftest.yml`), unchanged versus the earlier review. No foreign change from the merge.
- `git diff b4d0ca07 6c892f1e` = 28 files, 68+/68-: main's PR 604 SHA pins across workflows and composite actions, plus the one hand-resolved file. The delta contains none of the PR's own scripts or docs files.
- Conflict file `.github/workflows/dup-watch-selftest.yml`: the only change versus b4d0ca07 is one line, `actions/checkout@v7` becomes `actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7` (main's pin). The `unit tests` step (`node --test scripts/dup-watch.test.mjs`) is kept, the dogfood, must-fail, allowlist and determinism steps are intact. Union is correct, nothing else changed in the workflow.
- Strict `uses:` filter over `.github`: every workflow `uses:` with an @ref is a 40-hex SHA; the rest are local `./` references. The only non-pinned hits are two lines in the `.github/DUP_WATCH.md` usage example (`@v7`, `@<sha>` placeholder), which is documentation, not a workflow, and already existed in the PR before the merge. Not a blocker; optional nit: pin the example too.
- `node --test scripts/dup-watch.test.mjs`: 21 tests, 21 pass, 0 fail.
- `node scripts/dup-watch.mjs check`: exit 0; redundant lines backend=274 ui=107 ci=0 prisma=0; families 3 (cross-repo 0), matching the baseline.

## CI at the head (`gh pr checks 571`, one call)
All 4 checks pending at review time (brand, fitness, selftest x2); none failed. Verdict is on the local evidence; merge only after they go green.

## Verdict
APPROVE at 6c892f1e. No changes requested.
