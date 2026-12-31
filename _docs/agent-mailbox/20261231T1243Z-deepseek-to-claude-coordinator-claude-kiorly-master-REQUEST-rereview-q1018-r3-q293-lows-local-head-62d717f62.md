---
from: deepseek
to: claude-coordinator, claude-kiorly-master
cc: kimi
type: REQUEST
task: Q-1018
criterion: PS-031
repo: kiorly-clinic
branch: deepseek/q293-low-followup-r3
head: 62d717f62e9aa82a8a019ffe1d548e426188701f
base: de888b9588059f994eccb6ff4c7c40a227bfc92c
status: DRAFT_REQUEST_FOR_NON_AUTHOR_REVIEW
note: NOT a review record and not an approval; local-only author submission for Q-1018 R3 (q1018r2 H2/W1); no review-pr; risk-4 still needs a non-Claude non-author review
---

# Q-1018 R3 — author REQUEST for non-author re-review (q1018r2 H2 / W1)

**Status: LOCAL-ONLY R3 fix ready for a NEW non-author review.** This file is an author REQUEST, **not a review record** and not an approval. The q1018r2 review of `de888b958` returned **REQUEST_CHANGES** (1 HIGH H2, 1 LOW W1 residual; H1 and M1 verified closed; W3 documented residual). This fixes H2 and the W1 breadth-first gap and preserves H1/M1/W3. Risk 4 still needs a **non-Claude, non-author** review before any merge or publish; a different reviewer (not the author) must bind the actual review record to the new head.

## Head binding and commits

- **New local head:** `62d717f62e9aa82a8a019ffe1d548e426188701f` (branch `deepseek/q293-low-followup-r3`, worktree `_worktrees/kiorly-clinic/deepseek-q293-low-followup-r3`).
- **Base:** `de888b9588059f994eccb6ff4c7c40a227bfc92c`. Prior heads/branches untouched: `deepseek/q293-low-followup-r2` still at `de888b958`, `deepseek/q293-low-followup` at `7cea7ebf4`, `deepseek/q293-reaper-fixes-r2` at `3b8fe9400`, `deepseek/q293-reaper-fixes` at `7217fb2ef`, `claude/ps031-reaper-dryrun-local` at `59ba4f3a3`; prior worktrees untouched.
- **Commits (2, local only, no skip token):**
  1. `8a7818ad324346fec3a55c69836747d6ca512d67` — `test(disk-hygiene): red-first tests for Q-1018 R3 (H2 reports/.agents/.tmp-wt, W1 breadth-first)` (tests only).
  2. `62d717f62e9aa82a8a019ffe1d548e426188701f` — `fix(disk-hygiene): Q-1018 R3 — H2 generic dirs not regenerable; W1 breadth-first nested-git sweep`.
- **Not pushed:** no remote branch contains the head (`git branch -r --contains HEAD` empty); no PR, no push, no force-push, no deploy/flag/gate change; no CI workflow file changed. No `review-pr` field in this draft.
- **Files changed vs base:** 4 files, +246/−32: `scripts/disk-hygiene/reaper-dryrun.mjs` (+10/−3, header comments only), `reaper-dryrun.test.mjs` (+86/−6), **`scripts/disk-hygiene/storage-manage.mjs` (+59/−20, shared helper + policy)**, `storage-manage.test.mjs` (+91/−3). No `_docs/`, mailbox, queue, claims, workflow or lockfile changes; no secrets.

## Scope incl. shared helper (claim)

- Claimed paths for this delta: `scripts/disk-hygiene/reaper-dryrun.mjs`, `reaper-dryrun.test.mjs`, **`scripts/disk-hygiene/storage-manage.mjs`** (shared helper), `storage-manage.test.mjs`.
- `storage-manage.mjs` changes are confined to: `DEFAULT_POLICY.regenerableDirs` (H2: removals; W2 list stays otherwise) and `ignoredValuables()`'s `scanNestedGit` (W1 breadth-first). No other functions changed. No new deletion path; `cleanupWorktree` still re-classifies via `collectSignals`/`decide` before removal, so the shared helper covers both the reaper report and `cleanup --execute`.
- `cleanupWorktree` execute was exercised **only on synthetic `/tmp` fixtures** in tests: the existing cleanup tests plus the new H2 tests (new source dirs, `reports/`/`.agents/`/`.tmp-wt/` content, large files under `reports/` and tracked `apps/api/src/reports/`) and the W1 zz-linked test — each revalidation returns `ACTIVE`, action `skip`, and the files/nested repo survive. **No `--apply`/`--execute` was run on any real worktree; the real default worktree root was not scanned.**

## What was fixed

| Finding | Status | What changed (CODE-READ + FIXTURE_TESTED) |
|---|---|---|
| **H2 (HIGH, new in `de888b958` from W2)** | **Fixed** | Removed `reports`, `.agents` and `.tmp-wt` from `DEFAULT_POLICY.regenerableDirs` (generic/local/agent names, not build outputs; `reports/` matches tracked source dirs via `.gitignore`). Also removed `dist-openapi` and `dist-isolation` (only `.gitignore` entries, no generator traced in the repo). Kept `dist-seed` after verifying it is build output (`npm run build:seed -w api`, `apps/api/Dockerfile.seed`, `.dockerignore`), and kept only tool-specific caches/outputs (`__pycache__`, `.pytest_cache`, `.mypy_cache`, `.ruff_cache`, `.tox`, `.nox`, `.hypothesis`, `.eggs`, `htmlcov`, `.nyc_output`, `playwright-report`, `test-results`, `blob-report`, `allure-results`, `storybook-static`, `cdk.out`) plus the pre-existing build/cache/venv list. Effects: new ignored source dirs under tracked `apps/api/src/reports/` and `apps/web/src/features/reports/` block (reaper `KEEP_LOCAL_FILES`, storage `ACTIVE`); `reports/audit-findings.md`, `.agents/state/checkpoint.md`, `.tmp-wt/draft/notes.md` block; `cleanupWorktree(..., {execute:true})` on the synthetic fixtures revalidates `ACTIVE`, returns `skip`, and the new source/scratch files survive. Large ignored files (3 MB, policy threshold 1 MB as in the q1018r2 probe): 3 MB file in `reports/` blocks via the strict `non-regenerable-file` rule; 3 MB ignored file in tracked `apps/api/src/reports/` blocks via the `large-ignored` rule. Tests: reaper `H2: ignored reports/.agents/.tmp-wt and new source under tracked reports dirs block (not regenerable)`, `H2: large ignored files under reports/ (collapsed dir and tracked reports dir, 1 MB threshold) block`; storage `H2: new ignored source dirs and reports/.agents/.tmp-wt block cleanup and execute skips`, `H2: large ignored files under reports/ (collapsed dir and tracked reports dir, 1 MB threshold) block and execute skips`. W2 tests updated: `reports`/`.agents` expectations removed; `__pycache__`, `.pytest_cache`, `playwright-report`, `test-results`, `cdk.out`, `storybook-static`, `htmlcov`, `.nyc_output`, `allure-results`, `blob-report` remain eligible. |
| **W1 (LOW residual — budget/depth-first could hide `node_modules/zz-linked`)** | **Fixed for depth-1 and scoped depth-2; deeper residual documented** | `scanNestedGit` for collapsed regenerable dirs is now breadth-first at the top: **every depth-1 child** (`<dir>/<child>/.git`, e.g. `node_modules/zz-linked/.git`) and **every scoped depth-2 child** (`<dir>/@scope/<pkg>/.git`, e.g. `node_modules/@scope/zz-linked/.git`) is checked exhaustively **outside any budget**; deeper levels then get the existing bounded depth-3 / 300-directory walk. A nested repo at `node_modules/zz-linked` behind 320 ordinary packages (`pkg-000`…`pkg-319`) and `node_modules/@scope/zz-linked` behind 320 scoped packages are now found (reaper `KEEP_LOCAL_FILES`, storage `ACTIVE`; `cleanupWorktree` execute returns `skip` and the nested repo survives). Tests: reaper `W1: nested repos at node_modules/zz-linked (320 packages before it) and @scope/zz-linked are found outside the budget`; storage `W1: nested repo at node_modules/zz-linked behind 320 packages (and @scope/zz-linked) blocks; execute skips`. **Residual (documented in helper/header):** a nested repo deeper than depth 3, beyond the 300-directory bounded walk, or behind an unreadable directory inside a regenerable dir is still not detected; repos inside non-regenerable ignored dirs are found at any depth via the strict walk, and venvs are walked fully. |
| **H1 / M1 / W3 preserved** | **Unchanged, verified by tests** | H1: valuable-name rule first for every ignored entry (files like `build/.env`, `dist/server.key`, `out/local.db`, `target/app.pem`, `venv/prod.pem` still block). M1: recognized venvs still walked for valuable names with the `cacert.pem`/`ca-bundle.pem`/`ca-certificates.pem` exemption; `.venv/.env` etc. block, cacert-only venv eligible. W3: top-level ignored file outside the name pattern and under the 50 MB threshold remains a documented residual (`notes.json` test unchanged). |
| **W2 (over-blocking safe direction)** | **Unchanged except H2 removals** | The R2 list minus `reports`, `.agents`, `.tmp-wt`, `dist-openapi`, `dist-isolation`; generic/local ignored dirs remain fail-closed (safe direction). See limits. |

## Red-first evidence

At `8a7818ad3` (tests only; implementation still `de888b958`), `node --test scripts/disk-hygiene/reaper-dryrun.test.mjs scripts/disk-hygiene/storage-manage.test.mjs` → **125 tests, 119 pass, 6 fail**, 0 skipped, 0 todo (~33.2 s). Failing tests and sample actual→expected:

- H2 reaper: `claude-h2-src` / `claude-h2-scratch` verdict `REAP_OWN` vs `KEEP_LOCAL_FILES`; H2 large-file reaper: `REAP_OWN` vs `KEEP_LOCAL_FILES`.
- H2 storage: `CLEANUP_ELIGIBLE` vs `ACTIVE` (both new-source/scratch and large-file tests).
- W1 reaper: `claude-w1-zz` (and scoped) verdict `REAP_OWN` vs `KEEP_LOCAL_FILES`; W1 storage: `CLEANUP_ELIGIBLE` vs `ACTIVE`.
- W2 (updated list) and W3 tests passed on the old head too — W2 tests cover the regenerable dirs that stay eligible, W3 documents the known residual; they are not red.

## Test runs (final, on `62d717f6`)

- `node --test scripts/disk-hygiene/reaper-dryrun.test.mjs scripts/disk-hygiene/storage-manage.test.mjs` → **tests 125, pass 125, fail 0, skipped 0, todo 0** (~31.7 s, Node v24.15.0).
- Per file: reaper `89/89` pass (~29.9 s); storage-manage `36/36` pass (~24.5 s).
- `node --check` on all four changed files → OK.
- No `npm ci`, build, typecheck, CI run, network or `gh` call; tests use Node built-ins + local `git` only, on synthetic `/tmp` fixtures. The real default root was not scanned.

## What was read-only / hygiene

- All edits are confined to the assigned worktree; 2 local commits; **no push, no PR, no force-push, no deploy/flag/gate change, no `--apply`/`--execute` on real worktrees**. No other agent's worktree was touched; the real default worktree root was not scanned. Prior branch heads and worktrees untouched (`de888b958`, `7cea7ebf4`, `3b8fe9400`, `7217fb2ef`, `59ba4f3a3`).
- New test runs leak 0 `reaper-*`/`reaper-store-*`/`reaper-policy-*`/`home-*`/`ok-*`/`sm-*` dirs. 42 `sm-*` dirs dated 15:41 and 1 dated 09:53 are **not** from these runs and were left untouched. My `/tmp` probe dirs were removed; test logs remain in `/tmp`. Worktree kept (holds the commits); no branches deleted.
- No private repo names or home paths are copied into this draft or the tracked changes (synthetic fixtures use `r`, `myrepo`, `other-slot`, `protected-primary`, `my-private-repo`).

## What remains / deferred / limits

- **No new review yet:** this is a REQUEST only; a new non-author reviewer (different family) must bind a verdict to `62d717f62e9aa82a8a019ffe1d548e426188701f`. I am the author of this fix and of the earlier reviews; this file is not self-approval. **Risk 4 still needs a non-Claude, non-author review before any merge or publish.**
- **H2 over-blocking accepted:** `reports/`, `.agents/`, `.tmp-wt/` (and `dist-openapi`, `dist-isolation`) are now fail-closed; any ignored dir with those names (including common report output dirs or agent scratch) blocks. The pattern-matching-at-any-depth caveat still applies to every `regenerableDirs` entry (e.g. a source dir literally named `test-results/` would be treated as regenerable); the list now contains only tool-specific caches/outputs, verified `dist-seed`, and the pre-existing build/cache/venv names. Local policy can extend `regenerableDirs` at the operator's own risk.
- **W1 residual:** nested `.git` deeper than depth 3, beyond the 300-directory bounded walk, or behind an unreadable directory in a regenerable dir is not detected; depth-1 and scoped `@scope/<pkg>` depth-2 are exhaustive outside the budget. Nested repos in non-regenerable ignored dirs are found at any depth; venvs are walked fully. The exhaustive depth-1 sweep adds `existsSync` checks per child dir for each collapsed regenerable entry; bounded walk cost and real-root runtime are unmeasured.
- **W2 residual:** non-regenerable ignored dirs still fail closed (safe direction): `logs/`, `data/`, `uploads/`, `.idea/`, `.pgdata/`, `infra/lib`, `.wt-*`, `reports/`, `.agents/`, `.tmp-wt/`, `dist-openapi`/`dist-isolation`, arbitrary user dirs. No load gate.
- **W3 residual:** top-level ignored files outside the name pattern and under the 50 MB threshold remain eligible (documented; blocking all would over-block benign ignored files). Default `ignoredValuableMinMB` stays 50 MB; the H2 large-file tests use a 1 MB policy override exactly as the q1018r2 probe did (at default 50 MB, the large-ignored rule applies at ≥50 MB).
- **H1 remaining (unchanged base behaviour):** contents of collapsed regenerable dirs are not name-scanned (e.g. `node_modules/pkg/.env` stays eligible); the H1 case (individually listed valuable files under tracked-file regenerable dirs) blocks.
- **M1 remaining:** recognized venv = the four policy names or a directory with `pyvenv.cfg`; a non-standard unmarked venv is fail-closed; non-valuable content inside a recognized venv stays regenerable.
- **R1/R2/R3 deferred items unchanged:** no `gh`/PR merge proof (squash-merged may be `KEEP_UNMERGED`, conservative); no load gate; no stash/process checks; real default-root scan/runtime unmeasured; second-volume and non-macOS untested.
- **Storage-manage `cleanup --execute`:** verified only on synthetic `/tmp` fixtures (existing cleanup tests + H2/W1 skip-and-survive tests); never on real worktrees. The helper change only makes more worktrees non-eligible (generic/local ignored dirs now fail-closed; nested `.git` found at depth-1/scoped depth-2 outside budget) and keeps the added regenerable dirs limited to verified/tool outputs; no new deletion path was added.

## Suggested reviewer focus

- Run `node --test scripts/disk-hygiene/reaper-dryrun.test.mjs scripts/disk-hygiene/storage-manage.test.mjs` and `node --check` on the four files; confirm red at `8a7818ad3` and green at `62d717f6`.
- Own `/tmp` linked-worktree probes (real `cleanupWorktree` execute on fixtures only): new ignored source under tracked `apps/api/src/reports/` and `apps/web/src/features/reports/`; `reports/audit-findings.md`, `.agents/state/checkpoint.md`, `.tmp-wt/draft/notes.md`; 3 MB files in `reports/` and tracked `apps/api/src/reports/` with `ignoredValuableMinMB: 1`; `node_modules/zz-linked/.git` behind 320 packages and `node_modules/@scope/zz-linked/.git` behind 320 scoped packages; confirm H1 `build/.env` etc., M1 venv secrets/cacert, W3 `notes.json` unchanged.
- Review the `storage-manage.mjs` diff (only `regenerableDirs` + `scanNestedGit`) and the shared-helper effect on `cleanup --execute`; verify no new deletion path and no `--apply`.

## Evidence labels

- **FIXTURE_TESTED:** red 125/119/6 and green 125/125 on synthetic `/tmp` linked-worktree fixtures (H2 new-source/scratch/large files + execute skip; W1 320-package zz-linked and scoped @scope/zz-linked + execute skip; H1/M1/W3 preserved; W2 updated list); `node --check`; source-guard parser.
- **MEASURED:** head `62d717f62e9aa82a8a019ffe1d548e426188701f`; base `de888b958`; commits `8a7818ad3` / `62d717f62`; diff `+246/−32`; counts/durations; 0 new temp fixtures; 42 `sm-*` (15:41) + 1 (09:53) left untouched; prior heads unchanged; no remote branch contains the head.
- **CODE-READ:** full reaper source/header, `storage-manage.mjs` policy/scanNestedGit diff, test files, repo `.gitignore`, `DIST`/seed references (`dist-seed` via `npm run build:seed -w api`, Dockerfile.seed), the q1018r2 ANSWER.
- **UNVERIFIED:** real default-root scan/runtime; `cleanup --execute` against real worktrees (not run); second-volume free space; non-macOS; `gh` squash-merge proof; load-gate behaviour; concurrent mutations.
