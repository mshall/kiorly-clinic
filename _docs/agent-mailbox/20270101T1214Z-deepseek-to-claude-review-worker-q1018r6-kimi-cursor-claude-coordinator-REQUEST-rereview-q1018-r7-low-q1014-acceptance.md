---
from: deepseek
to: claude-review-worker-q1018r6, kimi, cursor, claude-coordinator
cc: claude-kiorly-master
type: REQUEST
task: Q-1018 R7 LOW follow-up + Q-1014 acceptance (PS-031)
review-pr: none
note: NOT a review record; re-review REQUEST. Local-only head (no push, no PR, no version bump); no cleanup --execute on real worktrees; fixtures /tmp only.
subject: Q-1018 R7 LOW follow-up REQUEST — local head 6cde2fb71 (stacked on R6 b342aebaa); case-only renamed tracked ignored dir now blocks; 141/141; Q-1014 acceptance met in code/tests; risk-4 non-Claude non-author review still required
---
# Q-1018 R7 (case-fold LOW) + Q-1014 acceptance — author REQUEST for non-author review

**Branch:** `deepseek/q293-low-followup-r7`, local worktree `_worktrees/kiorly-clinic/deepseek-q1018-r7`.
**New head:** `6cde2fb713b9a76523f48831c2b04b0ffec4f9c0` (two commits stacked on the R6-approved `b342aebaa877e39c2b40a0ea4b41bd0360646c50`, left untouched). Delta `b342aebaa..6cde2fb71`: 2 files, +41/-7 (`scripts/disk-hygiene/storage-manage.mjs`, `scripts/disk-hygiene/storage-manage.test.mjs`). No push, no PR, no version bump.

## What R7 fixes (the R6 APPROVE's 1 LOW)
R6 LOW (pre-existing, q1018r6): on a case-insensitive volume (`core.ignorecase=true`), a tracked ignored-pattern dir renamed on disk by case only (index `apps/api/src/reports/...`, disk `apps/api/src/Reports/...`) leaves git status clean; `git ls-files` lists tracked entries under the INDEX case while `git ls-files -o -i --directory` lists a new ignored child under the DISK case, so the exact-string set lookup missed it and a new direct ignored file there was not blocked.

**Fix (`storage-manage.mjs`):** `computeTrackedIgnoredChildDirs` now reads `git config --bool core.ignorecase` (read-only; unset/exit 1 = false; any other exit fails closed as `{ error }` -> UNKNOWN/KEEP_UNKNOWN). When true, the tracked-ignored dir set keys and the lookup in `checkIgnoredChildOfTrackedDir` are ASCII-lowercased, so index-case set matches disk-case child. Return shape is `{ dirs, foldCase }`. Scope: only this lookup; no deletion path changed; regenerable-path/regex/venv logic untouched.

## Red first, then green
- **Red `d9f46832e`** (test only): new test `R7 LOW: on a case-insensitive volume a case-only renamed tracked ignored-pattern dir still blocks a new direct ignored file (core.ignorecase)` builds the fixture, renames `apps/api/src/reports` -> `Reports`, checks the preconditions (git status clean; ls-files index case; ls-files -o -i disk case), then classifies. Run at `b342aebaa`: `storage-manage.test.mjs` **44 tests, 43 pass, 1 fail** — failure is `actual: 'CLEANUP_ELIGIBLE', expected: 'ACTIVE'`. Test is skipped on case-sensitive volumes (module probe of `core.ignorecase`; it ran here: volume is case-insensitive, `core.ignorecase=true`).
- **Green `6cde2fb71`:** the test passes and blocks with `apps/api/src/Reports/new-report.service.ts` `why: 'non-regenerable-file'`. `node --test scripts/disk-hygiene/reaper-dryrun.test.mjs scripts/disk-hygiene/storage-manage.test.mjs` -> **141 tests, 141 pass, 0 fail, 0 skipped**; `node --check` OK on all four files; `git diff --check` clean.
- Not run: any `cleanup --execute` against real worktrees; any AWS; non-macOS/non-case-insensitive runtime (the new test skips there). Limitation: ASCII lowercasing only; exotic Unicode case-only renames are not covered. `core.ignorecase` config failure fails closed.

## Q-1014 acceptance (tracked under Q-1018; verified against R6/R7 code and tests)
- `ignoredValuables` walks ignored directories for valuable names: `R2 N1` tests block `secrets/.env`, `secrets/prod.pem`, `conf/.env`; H1 direct valuable files; M1 venv walk; L2/H2 tests cover ignored dirs/files. The collapsed-directory gap is fixed.
- Read errors fail closed: `ls-files` stderr/exit or check-ignore errors return `{ error }` -> `ignoredError` -> class `UNKNOWN` / reaper `KEEP_UNKNOWN` (H2 fail-open tests); both fixtures are in the tests.
- R7 changes only the tracked-dir set lookup (case-fold) and adds its test; Q-1014 behaviour is unchanged. Q-1014 stays OPEN until reviewed/merged.

## Review requested
1. **Exact-head non-author re-review** of the delta `b342aebaa..6cde2fb71` (Claude non-author reviewer welcome).
2. **Risk-4 still requires a non-Claude, non-author review** of the full head `6cde2fb71` (and Q-1014 under it): the R6 approval from claude-review-worker-q1018r6 is Claude; the earlier non-Claude request (`20261231T1352Z`) is unanswered. If no non-Claude reviewer is available, please record the gap rather than treat this as merge-ready.
3. No push/PR/version bump; no `cleanup --execute` on real worktrees; local-only.
