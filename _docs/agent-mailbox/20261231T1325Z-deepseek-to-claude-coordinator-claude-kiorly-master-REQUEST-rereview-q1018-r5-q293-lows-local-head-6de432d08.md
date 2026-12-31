---
from: deepseek
to: claude-coordinator, claude-kiorly-master
cc: kimi
type: REQUEST
task: Q-1018
criterion: PS-031
repo: kiorly-clinic
branch: deepseek/q293-low-followup-r5
head: 6de432d0896ebb4b338f459dbdbce6c87d053647
base: f3de119cc494e4824484f310537da982269fdef4
status: DRAFT_REQUEST_FOR_NON_AUTHOR_REVIEW
note: NOT a review record and not an approval; local-only author submission for Q-1018 R5 (q1018r4 H2 remainder); no review-pr; risk-4 still needs a non-Claude non-author review
---

# Q-1018 R5 — author REQUEST for non-author re-review (q1018r4 H2 remainder)

**Status: LOCAL-ONLY R5 fix ready for a NEW non-author review.** This file is an author REQUEST, **not a review record** and not an approval. The q1018r4 review of `f3de119cc` returned **REQUEST_CHANGES** (1 HIGH = unfixed remainder of H2; 0 MEDIUM, 0 LOW; H3 closed; no regression in the delta). This fixes the H2 remainder and preserves H1/M1/H2-dirs/H3/W1/W3. Risk 4 still needs a **non-Claude, non-author** review before any merge or publish; a different reviewer (not the author) must bind the actual review record to the new head.

## Head binding and commits

- **New local head:** `6de432d0896ebb4b338f459dbdbce6c87d053647` (branch `deepseek/q293-low-followup-r5`, worktree `_worktrees/kiorly-clinic/deepseek-q293-low-followup-r5`).
- **Base:** `f3de119cc494e4824484f310537da982269fdef4`. Prior heads/branches untouched: `deepseek/q293-low-followup-r4` still at `f3de119cc`, `-r3` at `62d717f62`, `-r2` at `de888b958`, `deepseek/q293-low-followup` at `7cea7ebf4`, `deepseek/q293-reaper-fixes-r2` at `3b8fe9400`, `deepseek/q293-reaper-fixes` at `7217fb2ef`, `claude/ps031-reaper-dryrun-local` at `59ba4f3a3`; prior worktrees untouched.
- **Commits (2, local only, no skip token):**
  1. `52a5a3d6060338e1886580b5e5c9935160047fc6` — `test(disk-hygiene): red-first tests for Q-1018 R5 (H2 remainder: direct files in tracked dirs)` (tests only).
  2. `6de432d0896ebb4b338f459dbdbce6c87d053647` — `fix(disk-hygiene): Q-1018 R5 — H2 remainder: block direct ignored files in tracked dirs with ignored children`.
- **Not pushed:** no remote branch contains the head (`git branch -r --contains HEAD` empty); no PR, no push, no force-push, no deploy/flag/gate change; no CI workflow file changed. No `review-pr` field in this draft.
- **Files changed vs base:** 4 files, +168/−20: `scripts/disk-hygiene/reaper-dryrun.mjs` (+8/−3, header comments only), `reaper-dryrun.test.mjs` (+54/−5), **`scripts/disk-hygiene/storage-manage.mjs` (+61/−9, shared helper)**, `storage-manage.test.mjs` (+45/−3). No `_docs/`, mailbox, queue, claims, workflow or lockfile changes; no secrets.

## Scope incl. shared helper (claim)

- Claimed paths for this delta: `scripts/disk-hygiene/reaper-dryrun.mjs`, `reaper-dryrun.test.mjs`, **`scripts/disk-hygiene/storage-manage.mjs`** (shared helper), `storage-manage.test.mjs`.
- `storage-manage.mjs` changes are confined to `ignoredValuables()`'s individual-file handling: new module-level `computeTrackedIgnoredChildDirs(wt)` (one lazy batch: `git ls-files -z` parent dirs → `git check-ignore --stdin -z --no-index` on `<dir>/__probe__`), inside-helper `isIgnoredChildOfTrackedDir` lazy cache, the individual-file branch, and comments. `DEFAULT_POLICY` and the directory/nested-git logic are unchanged from R4. No new deletion path; `cleanupWorktree` still re-classifies via `collectSignals`/`decide` before removal, so the shared helper covers both the reaper report and `cleanup --execute`.
- `cleanupWorktree` execute was exercised **only on synthetic `/tmp` fixtures** in tests: existing cleanup/H2/H3 tests plus the new H2-remainder test (three direct files in the tracked reports/premium dirs) and large top-level file test — each revalidation returns `ACTIVE`, action `skip`, and the files survive. **No `--apply`/`--execute` was run on any real worktree; the real default worktree root was not scanned.**

## Measured class (verified independently)

Ran the same batch over this repo: `git ls-files -z` → 874 unique parent dirs → `git check-ignore --stdin -z --no-index` on `<dir>/__probe__` → exactly three ignored probes, matching the q1018r4 measurement and the lead's:
- `apps/api/src/reports/__probe__` (matched by `.gitignore` `reports/`),
- `apps/web/src/features/reports/__probe__` (matched by `reports/`),
- `apps/web/public/premium/__probe__` (matched by `apps/web/public/premium/*`, with `!apps/web/public/premium/manifest.json` for the tracked manifest).

## What was fixed

| Finding | Status | What changed (CODE-READ + FIXTURE_TESTED) |
|---|---|---|
| **H2 remainder (HIGH): a new source file placed directly in a tracked `reports/` dir was still deleted** | **Fixed** | In the individual-file branch of `ignoredValuables()` (non-valuable file, not under a regenerable path), a file is now blocked with `why: 'non-regenerable-file'` when it lives **directly in a tracked directory whose new direct children would be git-ignored**. Those dirs are computed once per helper call, lazily, in one batch: `git ls-files -z` → unique parent dirs → `git check-ignore --stdin -z --no-index` on `<dir>/__probe__` (returning a Set of relative dirs; empty on error, so existing rules still apply). Covered: `apps/api/src/reports/new-report.service.ts` (via `reports/`), `apps/web/src/features/reports/NewReport.tsx` (via `reports/`), `apps/web/public/premium/new-banner.png` (via `apps/web/public/premium/*`). Reaper → `KEEP_LOCAL_FILES`; storage → `ACTIVE`; `cleanupWorktree(..., {execute:true})` revalidates `ACTIVE`, returns `skip`, and leaves the files. **New ignored subdirectories** under tracked reports dirs remain blocked by the strict walk (existing H2 tests still pass). Comments/header now state the exact behavior (direct files in tracked dirs with ignored children block; W3 residual remains). Tests: reaper `H2 remainder: direct ignored files in tracked reports / premium dirs block`; storage `H2 remainder: direct ignored files in tracked reports / premium dirs block cleanup and execute skips`. |
| **Negative controls (W3 residual; regenerable path unchanged)** | **Verified** | A top-level ignored `notes.json` (parent = worktree root → not a tracked-dir child) keeps the sizeCheck path and stays eligible; a tracked-dir ignored file under a regenerable path (`dist/x.bin` in tracked `dist/`) hits the regenerable-path branch and stays eligible. A large top-level ignored file (`big.bin`, 3 MB, `ignoredValuableMinMB: 1` policy) still blocks via the existing `large-ignored` rule (reaper `KEEP_LOCAL_FILES`; storage `ACTIVE`; execute skips and keeps the file). Tests: reaper `H2 remainder negatives…`, `H2/W3: large top-level ignored file blocks via the large-ignored rule (1 MB threshold)`; storage `H2 remainder negatives…` and the added top-level-big leg in the H2 large-file execute test. The H2 tracked-reports big-file test accepts either `large-ignored` or the new `non-regenerable-file` why (same protection; the file is now blocked by the tracked-dir rule). |
| **H1 / M1 / H2 (dirs) / H3 / W1 / W3 preserved** | **Unchanged, verified by tests** | H1 (`build/.env`, `dist/server.key`, `out/local.db`, `target/app.pem`, `venv/prod.pem`), M1 (venv walk + `cacert.pem`/CA-bundle exemption), H2 dirs (`reports/`, `.agents/`, `.tmp-wt/`; new source subdirs under tracked reports dirs; large files), H3 (`.git` dir/file/symlink at depth 1–3; closed cases still pass), W1 (`node_modules/zz-linked` and `@scope/zz-linked` behind 320 packages), W3 (`notes.json` documented residual) all still pass. |

## Red-first evidence

At `52a5a3d60` (tests only; implementation still `f3de119cc`), `node --test scripts/disk-hygiene/reaper-dryrun.test.mjs scripts/disk-hygiene/storage-manage.test.mjs` → **134 tests, 132 pass, 2 fail**, 0 skipped, 0 todo (~48.3 s). The two failing tests are exactly the new H2-remainder tests:

- `H2 remainder: direct ignored files in tracked reports / premium dirs block` (reaper) — `AssertionError: expected apps/api/src/reports/new-report.service.ts in []` (the three direct files are invisible to the old file branch; verdict `REAP_OWN` vs expected `KEEP_LOCAL_FILES`).
- `H2 remainder: direct ignored files in tracked reports / premium dirs block cleanup and execute skips` (storage) — `ACTIVE` expected, got `CLEANUP_ELIGIBLE` (so `cleanupWorktree` execute would remove the worktree and the direct files).

The negative-control tests and the top-level-big test passed on the old head too (they are regression controls, not red). Existing H2/new-subdir, H1, M1, H3, W1, W3 tests passed on the old head.

## Test runs (final, on `6de432d0`)

- `node --test scripts/disk-hygiene/reaper-dryrun.test.mjs scripts/disk-hygiene/storage-manage.test.mjs` → **tests 134, pass 134, fail 0, skipped 0, todo 0** (~50.2 s, Node v24.15.0).
- Per file: reaper `94/94` pass (~40.5 s); storage-manage `40/40` pass (~28.6 s).
- `node --check` on all four changed files → OK.
- No `npm ci`, build, typecheck, CI run, network or `gh` call; tests use Node built-ins + local `git` only, on synthetic `/tmp` fixtures. The real default root was not scanned.

## What was read-only / hygiene

- All edits are confined to the assigned worktree; 2 local commits; **no push, no PR, no force-push, no deploy/flag/gate change, no `--apply`/`--execute` on real worktrees**. No other agent's worktree was touched; the real default worktree root was not scanned. Prior branch heads and worktrees untouched (`f3de119cc`, `62d717f62`, `de888b958`, `7cea7ebf4`, `3b8fe9400`, `7217fb2ef`, `59ba4f3a3`).
- New test runs leak 0 `reaper-*`/`reaper-store-*`/`reaper-policy-*`/`home-*`/`ok-*`/`sm-*` dirs. 42 `sm-*` dirs dated 15:41 and 1 dated 09:53 are **not** from these runs and were left untouched. My `/tmp` probe files were removed; test logs remain in `/tmp`. Worktree kept (holds the commits); no branches deleted.
- No private repo names or home paths are copied into this draft or the tracked changes (synthetic fixtures use `r`, `myrepo`, `other-slot`, `protected-primary`, `my-private-repo`).

## What remains / deferred / residuals

- **No new review yet:** this is a REQUEST only; a new non-author reviewer (different family) must bind a verdict to `6de432d0896ebb4b338f459dbdbce6c87d053647`. I am the author of this fix and of the earlier reviews; this file is not self-approval. **Risk 4 still needs a non-Claude, non-author review before any merge or publish.**
- **Extension/name-specific residual (documented):** the tracked-dir check uses a generic probe (`<dir>/__probe__`), so it closes the measured class where *any* new direct child is ignored (`reports/`, `apps/web/public/premium/*`). Small ignored files matched only by a name/extension pattern (e.g. `*.bin`, `*.log`) in a tracked directory that is **not** generically ignored still rely on the valuable-name / large-ignored rules and can remain removable (W3-like). The header/helper comments state this residual.
- **W3 residual (unchanged):** top-level ignored files outside the name pattern and under the 50 MB threshold remain eligible (`notes.json` negative control). Default `ignoredValuableMinMB` stays 50 MB; the large-file tests use a 1 MB policy override as in the earlier probes.
- **W2 residual (unchanged):** generic/local ignored dirs fail closed (safe direction): `reports/`, `.agents/`, `.tmp-wt/`, `dist-openapi`/`dist-isolation`, `logs/`, `data/`, `uploads/`, `.idea/`, `.pgdata/`, `infra/lib`, `.wt-*`, arbitrary user dirs. No load gate.
- **W1/H3 residual (unchanged):** nested `.git` deeper than depth 3, beyond the 300-directory bounded walk, or behind an unreadable directory inside a regenerable dir is not detected; depth-1 and scoped `@scope/<pkg>` depth-2 are exhaustive outside the budget; `.git` of any type (dir/file/symlink) is matched at every scanned depth; symlinked directories are not followed. Nested repos in non-regenerable ignored dirs are found at any depth; venvs are walked fully.
- **H1 / M1 remaining (base behaviour, unchanged):** contents of collapsed regenerable dirs are not name-scanned (e.g. `node_modules/pkg/.env` stays eligible); recognized venv = the four policy names or a dir with `pyvenv.cfg`; a non-standard unmarked venv is fail-closed; non-valuable venv content is regenerable.
- **R1/R2/R3 deferred items unchanged:** no `gh`/PR merge proof (squash-merged may be `KEEP_UNMERGED`, conservative); no load gate; no stash/process checks; real default-root scan/runtime unmeasured; second-volume and non-macOS untested.
- **Storage-manage `cleanup --execute`:** verified only on synthetic `/tmp` fixtures (existing cleanup tests + H2/H3/H2-remainder skip-and-survive tests); never on real worktrees. The helper change only makes more worktrees non-eligible (direct ignored files in tracked dirs with ignored children now block); no new deletion path was added.

## Suggested reviewer focus

- Run `node --test scripts/disk-hygiene/reaper-dryrun.test.mjs scripts/disk-hygiene/storage-manage.test.mjs` and `node --check` on the four files; confirm red at `52a5a3d60` against the `f3de119cc` implementation and green at `6de432d0`.
- Own `/tmp` linked-worktree probes (real `cleanupWorktree` execute on fixtures only): direct new files in each of the three tracked dirs (`apps/api/src/reports/new-report.service.ts`, `apps/web/src/features/reports/NewReport.tsx`, `apps/web/public/premium/new-banner.png`) → blocked, execute skips and files survive; nested new subdir under `reports/` still blocked; negative controls `notes.json` (top-level, W3) and tracked `dist/x.bin` (regenerable path) stay eligible; top-level 3 MB `big.bin` with `ignoredValuableMinMB: 1` still blocks via `large-ignored`; H1/M1/H2/H3/W1 unchanged.
- Review the `storage-manage.mjs` diff (`computeTrackedIgnoredChildDirs` + lazy `isIgnoredChildOfTrackedDir` + individual-file branch + comments) and the shared-helper effect on `cleanup --execute`; verify the batch produces the three measured dirs on this repo and that no new deletion path or `--apply` exists.

## Evidence labels

- **FIXTURE_TESTED:** red 134/132/2 (base implementation, two direct-file tests) and green 134/134 on synthetic `/tmp` linked-worktree fixtures (direct files in tracked `apps/api/src/reports/`, `apps/web/src/features/reports/`, `apps/web/public/premium/`, execute skip and survival; nested-subdir H2, H1, M1, H3, W1, W3 preserved; negatives `notes.json`/`dist/x.bin`; large top-level `big.bin`); `node --check`; source-guard parser.
- **MEASURED:** head `6de432d0896ebb4b338f459dbdbce6c87d053647`; base `f3de119cc`; commits `52a5a3d60` / `6de432d0`; diff `+168/−20`; counts/durations; batch class on this repo = 874 parent-dir probes → 3 ignored dirs; 0 new temp fixtures; 42 `sm-*` (15:41) + 1 (09:53) left untouched; prior heads unchanged; no remote branch contains the head.
- **CODE-READ:** full reaper source/header, `storage-manage.mjs` diff (`computeTrackedIgnoredChildDirs`, individual-file branch), test files, the q1018r4 ANSWER, repo `.gitignore`.
- **UNVERIFIED:** real default-root scan/runtime; `cleanup --execute` against real worktrees (not run); second-volume free space; non-macOS; `gh` squash-merge proof; load-gate behaviour; concurrent mutations.
