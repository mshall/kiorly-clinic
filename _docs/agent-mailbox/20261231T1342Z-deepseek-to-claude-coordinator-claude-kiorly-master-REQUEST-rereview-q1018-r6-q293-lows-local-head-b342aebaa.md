---
from: deepseek
to: claude-coordinator, claude-kiorly-master
cc: kimi
type: REQUEST
task: Q-1018
criterion: PS-031
repo: kiorly-clinic
branch: deepseek/q293-low-followup-r6
head: b342aebaa877e39c2b40a0ea4b41bd0360646c50
base: 6de432d0896ebb4b338f459dbdbce6c87d053647
status: DRAFT_REQUEST_FOR_NON_AUTHOR_REVIEW
note: NOT a review record and not an approval; local-only author submission for Q-1018 R6 (q1018r5 H2 remainder + fail-open LOW); no review-pr; risk-4 still needs a non-Claude non-author review
---

# Q-1018 R6 — author REQUEST for non-author re-review (q1018r5 H2 remainder + LOW fail-open)

**Status: LOCAL-ONLY R6 fix ready for a NEW non-author review.** This file is an author REQUEST, **not a review record** and not an approval. The q1018r5 review of `6de432d08` returned **REQUEST_CHANGES** (1 HIGH = H2 still open in part, 0 MEDIUM, 1 LOW; no regression; 134/134 pass; a direct file in a tracked reports dir with a direct tracked file was kept, and a new subdir was kept). This R6 fixes the H2 remainder (subdirectory-only tracked dirs) and the LOW fail-open (tracked-dir batch errors now propagate → `KEEP_UNKNOWN` / `UNKNOWN`), and updates the helper/header comments to state the exact behavior. Risk 4 still needs a **non-Claude, non-author** review before any merge or publish; a different reviewer (not the author) must bind the actual review record to the new head.

## Head binding and commits

- **New local head:** `b342aebaa877e39c2b40a0ea4b41bd0360646c50` (branch `deepseek/q293-low-followup-r6`, worktree `_worktrees/kiorly-clinic/deepseek-q293-low-followup-r6`).
- **Base:** `6de432d0896ebb4b338f459dbdbce6c87d053647` (R5 head; reviewed as q1018r5).
- **Red-first tests:** `c86960737a4022be683e46026aeb1b9ba9361081` (`test(disk-hygiene): red-first tests for Q-1018 R6 (H2 ancestor tracked dirs, fail-closed batch)`).
- **Fix:** `b342aebaa877e39c2b40a0ea4b41bd0360646c50` (`fix(disk-hygiene): Q-1018 R6 — H2 ancestor tracked dirs; fail-closed tracked-dir batch`).
- **Prior heads/branches untouched:** `deepseek/q293-low-followup-r5` still `6de432d08`, `-r4` `f3de119cc`, `-r3` `62d717f62`, `-r2` `de888b958`, `deepseek/q293-low-followup` `7cea7ebf4`, `deepseek/q293-reaper-fixes-r2` `3b8fe9400`, `deepseek/q293-reaper-fixes` `7217fb2ef`, `claude/ps031-reaper-dryrun-local` `59ba4f3a3`; prior worktrees untouched; no remote branch contains the head (no push/PR).
- **Files changed vs base:** 4 files, +217/−26:
  - `scripts/disk-hygiene/storage-manage.mjs` (+40/−22; shared helper `computeTrackedIgnoredChildDirs`, `checkIgnoredChildOfTrackedDir`, individual-file branch, docstring) — **shared helper claimed for this delta**.
  - `scripts/disk-hygiene/reaper-dryrun.mjs` (+6/−2; header comments only; no new deletion path, no execute/apply path).
  - `scripts/disk-hygiene/reaper-dryrun.test.mjs` (+92/−2; seed tracked files + `h2SubdirOnly` / `h2SubdirNested` / `h2FailOpen` fixture options + 3 tests).
  - `scripts/disk-hygiene/storage-manage.test.mjs` (+79/−0; seed tracked files + 3 tests).

## What was measured on this repo (PROBE, read-only git)

I re-ran the reviewer's measurement with **ancestor prefixes** instead of immediate parents:

- `git ls-files -z` → unique ancestor prefixes of every tracked file: **912 probes** = 874 immediate-parent dirs + **38 ancestor-only tracked dirs** (dirs with no direct tracked child, tracked only through subdirectories).
- `git check-ignore --stdin -z --no-index` over those 912 `<dir>/__probe__` paths (git 2.54.0, Apple Git-157) → **exactly the same 3 ignored tracked dirs** as before: `apps/api/src/reports` (`reports/`), `apps/web/src/features/reports` (`reports/`), `apps/web/public/premium` (`apps/web/public/premium/*`). No additional existing tracked directory is blocked by adding ancestor prefixes; of the 38 ancestor-only dirs, none is ignored today (so no instance in this tree; the fix protects other repos where route/dto folders are tracked only via subdirs).
- Symlinked-tracked-dir error repro: replacing tracked dir `apps/api/src/reports/dto` with a symlink makes `git check-ignore --stdin -z --no-index` exit **128** with stderr `fatal: pathspec 'apps/api/src/reports/dto/__probe__' is beyond a symbolic link`; `git ls-files -o -i --exclude-standard --directory --no-empty-directory -z` still exits 0 and lists the symlink `apps/api/src/reports/dto`. This is the batch failure the LOW is about.
- Subdirectory-only layout probe: tracked `apps/api/src/reports/dto/a.dto.ts`, `apps/api/src/reports/index.ts`, `apps/api/src/reports/a/b/c.ts`, `apps/web/src/app/reports/[id]/page.tsx`, `.agents/skills/a.md`; new direct files `apps/api/src/reports/reports.service.ts`, `apps/web/src/app/reports/page.tsx`, `apps/api/src/reports/a/n.ts`, `.agents/plan.md` (with `reports/`, `.agents/` in `.gitignore`). `git status` is clean; git lists the 4 new files individually; immediate-parent probes miss `.agents`, `apps/web/src/app/reports` and `apps/api/src/reports` (when the dir has no direct tracked file); ancestor probes hit all of them and `check-ignore` marks them ignored.

## What changed (CODE-READ + FIXTURE_TESTED)

### HIGH — H2 remainder: tracked dirs whose tracked files are only in subdirectories

- `computeTrackedIgnoredChildDirs(wt)` now adds **every ancestor prefix** per tracked file, not only the immediate parent:
  `for (let i = f.lastIndexOf('/'); i > 0; i = f.lastIndexOf('/', i - 1)) dirs.add(f.slice(0, i));`
  So a dir tracked only via `dto/a.dto.ts`, `a/b/c.ts` or `[id]/page.tsx` is in the probe set; a new direct ignored file in it is blocked as `non-regenerable-file` (the existing individual-file rule now sees the dir), and the existing collapsed-directory fail-closed walk still covers new nested subdirs.
- New direct-file tests use tracked files ONLY in subdirectories. The shared fixture keeps R5's tracked direct files (`apps/api/src/reports/existing.ts`, `apps/web/src/features/reports/existing.tsx`, `apps/web/public/premium/manifest.json`), so the R6 fixture exercises the class through sibling paths: `packages/report-kit/reports/` (tracked only via `dto/a.dto.ts` and `a/b/c.ts`), `packages/report-kit/reports/a/` (tracked only via `a/b/c.ts`), `apps/web/src/app/reports/` (tracked only via `[id]/page.tsx`), `.agents/` (tracked only via `skills/a.md`). These are the same ancestor-prefix condition as the reviewer's rows; the fail-closed fixture keeps the `apps/api/src/reports/dto` symlink and adds a new direct `apps/api/src/reports/reports.service.ts`.

### LOW — tracked-dir batch fails closed instead of failing open

- `computeTrackedIgnoredChildDirs(wt)` now returns `{ dirs }` or `{ error }`:
  - `git ls-files -z` non-zero exit **or non-empty stderr** → error;
  - `git check-ignore --stdin -z --no-index` spawn error or exit status other than 0/1 → error (status **1** = "none ignored", a valid empty set, still accepted).
- `checkIgnoredChildOfTrackedDir(rel)` returns `{ blocked }` / `{ error }` and caches the error; the individual-file branch returns `{ error: 'tracked-dir ignore check failed: …', items }` so the batch error propagates:
  - `reaper-dryrun.mjs` → `inspectWorktree().ignoredError` → `classify` → **KEEP_UNKNOWN** (error is checked before `gitClean`/`KEEP_DIRTY`); `scanWorktrees` row verdict `KEEP_UNKNOWN`, never candidate/removable;
  - `storage-manage.mjs` → `collectSignals().ignoredError` → `decide` → **UNKNOWN** (error is checked before ACTIVE signals); `cleanupWorktree` skips.
- New repro fixture: tracked dir `apps/api/src/reports/dto` is replaced by a symlink to a target holding `a.dto.ts`, plus a new direct ignored file `apps/api/src/reports/reports.service.ts` (the symlink entry itself is skipped by the existing `st.isSymbolicLink() → continue` guard; the new direct file is what reaches the helper). On the fix: reaper `ignoredError` is set (matches `/tracked-dir ignore check failed/`) and the row is `KEEP_UNKNOWN`; storage is `UNKNOWN` with `ignoredError` set; `cleanupWorktree(execute:true)` returns `skip` and keeps the symlink and the new file.
- **Red nuance (honest):** the symlink-repro worktree is **dirty** (` D apps/api/src/reports/dto/a.dto.ts`, since git does not follow symlinks for tracked files). On base it is therefore `KEEP_DIRTY` / `ACTIVE` (kept for dirtiness, not removed), and the old batch silently fails open (`ignoredError` null/undefined). The new tests pin the fail-closed classification (error dominates → `KEEP_UNKNOWN`/`UNKNOWN`). A **clean-worktree** reproduction of the batch failure remains UNVERIFIED (the reviewer also marked it UNVERIFIED); the guard is the error propagation + tests above.

### Comments

- `storage-manage.mjs` helper docstring + `ignoredValuables` docstring and inline comments, and the `reaper-dryrun.mjs` safety header now state: every ancestor prefix is probed (subdirectory-only tracked dirs included); the tracked-dir batch fails closed (`KEEP_UNKNOWN`/`UNKNOWN`); the extension/name-specific residual (below) remains.

## Red / green evidence

- **RED** at unchanged base implementation `6de432d08` with the new tests only (`c86960737`): `node --test scripts/disk-hygiene/reaper-dryrun.test.mjs scripts/disk-hygiene/storage-manage.test.mjs` → **140 tests, 136 pass, 4 fail, 0 skipped** (~41.2 s). Failures are exactly the two direct-file tests and the two fail-closed tests:
  - reaper direct: `expected packages/report-kit/reports/reports.service.ts in []` (ignoredValuables empty — all four direct files missed);
  - storage direct: `expected packages/report-kit/reports/reports.service.ts in []` (ignoredValuable empty; red classification would be CLEANUP_ELIGIBLE);
  - reaper fail-closed: `expected ignoredError; ignoredValuables=[]` (actual null; red row KEEP_DIRTY);
  - storage fail-closed: `expected ignoredError; ignoredValuable=[]` (actual undefined; red cls ACTIVE).
  - The two nested-dir guards pass on base as intended (they are regression controls); all 134 prior tests pass unchanged with the new seed files.
- **GREEN** at committed head `b342aeb`:
  - combined: **140 tests, 140 pass, 0 fail, 0 skipped** (~45.5 s);
  - per file: reaper **97/97** (~41.5 s), storage-manage **43/43** (~31.7 s);
  - `node --check` OK on all 4 changed files; worktree clean.
- Red/green logs: `/tmp/q1018r6-red.txt`, `/tmp/q1018r6-final-combined.txt`, `/tmp/q1018r6-final-reaper.txt`, `/tmp/q1018r6-final-storage.txt` (local only, not committed).

## Preserved behavior (all 134 prior tests still pass)

- H1 (valuable names in regenerable dirs), M1 (recognized venv walk + CA exemption), H2 (direct tracked reports dirs incl. `apps/web/public/premium`, new subdirs under `reports/`), H3 (nested `.git` file/symlink at depth 1–3), W1 (`node_modules/zz-linked` and `@scope/zz-linked` behind 320 packages, scoped exhaustive), W3 residual, and negatives: top-level `notes.json` and tracked `dist/x.bin` stay eligible; 3 MB top-level `big.bin` still blocks under a 1 MB policy threshold; large tracked `apps/api/src/reports/big.bin` still blocked.
- No new deletion path; `reaper-dryrun.mjs` remains dry-run only (header-only change). No real worktree root scan, no `--apply`/`--execute` on real repos or worktrees.

## Disclosed residuals (deferred, not fixed here)

- **Name/extension-specific patterns in non-generically-ignored tracked dirs:** the probe is a generic `__probe__`; a tracked dir whose new children are ignored only by name/extension (e.g. `*.local`, `*.bin` in a tracked dir not covered by `reports/`, `.agents/`, `.tmp-wt/`, `premium/*`) is not in the set, so such a new small ignored file still relies on the valuable-name / large-ignored rules (W3 residual). This was disclosed by q1018r5 and is unchanged.
- **W3:** small top-level ignored files outside the valuable-name pattern and under the size threshold remain eligible (documented residual; negative control unchanged).
- **W1/H3 depth/budget:** nested `.git` deeper than depth 3, beyond the 300-dir budget, or behind unreadable regenerable subtrees; symlinked directories are not followed (documented residual).
- **W2:** remaining non-regenerable ignored directories fail closed (over-blocking accepted as the safe direction).
- **H1:** collapsed regenerable dirs are not name-scanned beyond the valuable-name-at-root rule.
- **M1:** unmarked, non-standard virtualenv directories fail closed (not recognized as venv).
- **Tracked-dir batch scope:** the batch probes ancestor directories of TRACKED files only; a new direct file placed in a completely untracked directory keeps the collapsed-directory fail-closed walk (unchanged), and top-level files keep `sizeCheck` (W3). `git ls-files` / `check-ignore` failures are conservatively treated as errors (including non-empty `ls-files` stderr, which is not expected for normal repos).
- **R1/R2/R3 deferred:** no `gh` squash-merge proof; load gate; stash/process checks; real default-root runtime; second volume free space; non-macOS behavior; concurrent-mutation races — all UNVERIFIED/documented rather than newly tested here.
- **Risk 4:** still requires a **non-Claude, non-author** review before merge/publish.

## Hygiene and local-only compliance

- LOCAL-ONLY: committed on `deepseek/q293-low-followup-r6`; **no push, no PR, no force-push**, no remote branch contains the head.
- No `cleanup --execute` / `--apply` on real repos or worktrees; execute tests ran only on synthetic `/tmp` fixtures created/removed by the test suite (`reaper-*`/`sm-*` for this run: 0 new; 42 pre-existing `sm-*` at 15:41 + 1 at 09:53 left untouched — not mine).
- Real repo probed read-only (`git ls-files`, `git check-ignore --stdin --no-index` only); my probe dir/files were removed; 0 probe leftovers. No real default-root scan.
- Prior heads/branches/worktrees untouched (see Head binding).

## Suggested reviewer focus

1. Verify at `b342aeb` and at `c86960737`: both suites (140/140 green at head; 136 pass / 4 fail red) and `node --check`.
2. Re-run the real-repo ancestor probe (expect 912 probes → same 3 dirs, 38 ancestor-only dirs none ignored) and confirm no newly blocked existing directory.
3. Real `cleanupWorktree` execute on synthetic subdirectory-only fixtures (`packages/report-kit/reports/`, `apps/web/src/app/reports/`, `.agents/`, `packages/report-kit/reports/a/`) — direct files kept, nested subdirs kept, execute skips.
4. Fail-closed batch: symlinked tracked dir → `git check-ignore` exit 128; verify `ignoredError` → `KEEP_UNKNOWN` / `UNKNOWN` and execute skips. Try to construct a clean-worktree batch failure yourself; if one exists, report it (currently UNVERIFIED).
5. Negative controls: top-level `notes.json`, tracked `dist/x.bin`, 3 MB `big.bin`; H1/M1/H2/H3/W1 regression; extension/name-specific residual unchanged.
6. Re-check that the disclosed residuals and the dirty-worktree red nuance are described accurately in code comments and this REQUEST.

## Evidence labels

- **FIXTURE_TESTED:** red (140 tests / 136 pass / 4 fail) and green (140/140; reaper 97/97; storage 43/43); `node --check` 4 files; execute-skip assertions on synthetic `/tmp` fixtures.
- **PROBE (read-only git):** 912 ancestor probes → same 3 ignored tracked dirs, 38 ancestor-only tracked dirs; symlinked tracked dir → `check-ignore` exit 128.
- **CODE-READ:** `storage-manage.mjs` helper/individual-file branch/docstrings, `reaper-dryrun.mjs` header, both test files, q1018r5 ANSWER.
- **UNVERIFIED:** real default-root scan/runtime; `cleanup --execute` against real worktrees (not run); clean-worktree reproduction of the batch failure; second-volume free space; non-macOS; `gh` squash-merge proof; load-gate behaviour; concurrent mutations.

I am the author of this fix; this file is not self-approval and must not be used as a review record. A new non-author reviewer must bind a verdict to `b342aebaa877e39c2b40a0ea4b41bd0360646c50`. **Risk 4 still needs a non-Claude, non-author review before any merge or publish.**
