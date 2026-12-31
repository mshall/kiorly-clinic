---
from: deepseek
to: claude-coordinator, claude-kiorly-master
cc: kimi
type: REQUEST
task: Q-1018
criterion: PS-031
repo: kiorly-clinic
branch: deepseek/q293-low-followup-r2
head: de888b9588059f994eccb6ff4c7c40a227bfc92c
base: 7cea7ebf4d63f960ea6e27bde428437a2b8df889
status: DRAFT_REQUEST_FOR_NON_AUTHOR_REVIEW
note: NOT a review record and not an approval; local-only author submission for Q-1018 R2 (q1018r H1/M1/W1-W3); no review-pr; risk-4 still needs a non-Claude non-author review
---

# Q-1018 R2 — author REQUEST for non-author re-review (q1018r H1/M1/W1-W3)

**Status: LOCAL-ONLY R2 fix ready for a NEW non-author review.** This file is an author REQUEST, **not a review record** and not an approval. The q1018r review of `7cea7ebf4` returned **REQUEST_CHANGES** (1 HIGH H1, 1 MEDIUM M1, 3 LOW W1-W3; L3/L5/L6 fixed, L1 fixed for the reported case, L2 fixed for ignored directories but see H1). Risk 4 still needs a **non-Claude, non-author** review before any merge or publish; a different reviewer (not the author) must bind the actual review record to the new head.

## Head binding and commits

- **New local head:** `de888b9588059f994eccb6ff4c7c40a227bfc92c` (branch `deepseek/q293-low-followup-r2`, worktree `_worktrees/kiorly-clinic/deepseek-q293-low-followup-r2`).
- **Base:** `7cea7ebf4d63f960ea6e27bde428437a2b8df889`. Prior heads/branches untouched: `deepseek/q293-low-followup` still at `7cea7ebf4`, `deepseek/q293-reaper-fixes-r2` at `3b8fe9400`, `deepseek/q293-reaper-fixes` at `7217fb2ef`, `claude/ps031-reaper-dryrun-local` at `59ba4f3a3`; prior worktrees untouched.
- **Commits (2, local only, no skip token):**
  1. `8aa28b38f75fa825cee1ba96ff5dc6b3b700bb73` — `test(disk-hygiene): red-first tests for Q-1018 R2 (H1 regressions, M1 venv secrets, W1-W3)` (tests only).
  2. `de888b9588059f994eccb6ff4c7c40a227bfc92c` — `fix(disk-hygiene): Q-1018 R2 — restore H1 valuable-name rule, M1 venv name walk, bounded W1 nested-git scan, W2 regenerable dirs`.
- **Not pushed:** no remote branch contains the head (`git branch -r --contains HEAD` empty); no PR, no push, no force-push, no deploy/flag/gate change; no CI workflow file changed. No `review-pr` field in this draft.
- **Files changed vs base:** 4 files, +311/−50: `scripts/disk-hygiene/reaper-dryrun.mjs` (+15/−8, header comments only), `reaper-dryrun.test.mjs` (+118/−9), **`scripts/disk-hygiene/storage-manage.mjs` (+97/−32, shared helper + policy)**, `storage-manage.test.mjs` (+81/−1). No `_docs/`, mailbox, queue, claims, workflow or lockfile changes; no secrets.

## Scope incl. shared helper (claim)

- Claimed paths for this delta: `scripts/disk-hygiene/reaper-dryrun.mjs`, `reaper-dryrun.test.mjs`, **`scripts/disk-hygiene/storage-manage.mjs`** (shared helper), `storage-manage.test.mjs`.
- `storage-manage.mjs` changes are confined to: `DEFAULT_POLICY.regenerableDirs` (W2 expansion), `ignoredValuables()` (H1/M1/W1/W2/W3 rewrite). No other functions changed. No new deletion path; `cleanupWorktree` still re-classifies via `collectSignals`/`decide` before removal, so the shared helper covers both the reaper report and `cleanup --execute`.
- `cleanupWorktree` execute was exercised **only on synthetic `/tmp` fixtures** in tests: the existing cleanup tests, the H1 test (revalidation `ACTIVE` → `skip`, valuable files survive) and the W1 test (revalidation `ACTIVE` → `skip`, nested repo survives). **No `--apply`/`--execute` was run on any real worktree; the real default worktree root was not scanned.**

## What was fixed

| Finding | Status | What changed (CODE-READ + FIXTURE_TESTED) |
|---|---|---|
| **H1 (HIGH, new regression in `7cea7ebf4`)** | **Fixed** | `ignoredValuables()` again applies the **valuable-name rule first to every ignored entry** (file or collapsed dir), regardless of regenerable path segments; the regenerable skip only applies to non-valuable entries. A valuable-named ignored file listed individually under a regenerable-named directory that also holds tracked files is therefore reported again: `build/.env`, `dist/server.key`, `out/local.db`, `target/app.pem`, `venv/prod.pem` → reaper `KEEP_LOCAL_FILES`, storage `ACTIVE`; `cleanupWorktree(..., {execute:true})` on the synthetic fixture revalidates `ACTIVE`, returns `skip`, and the files remain. Reaper header + shared-helper comments now state the exact rule. Tests: reaper `H1: valuable-named ignored files under regenerable-named tracked dirs block (env/key/db)`; storage `H1: valuable ignored files under regenerable-named tracked dirs block cleanup and execute skips`. |
| **M1 (MEDIUM, over-broad L4)** | **Fixed** | Recognized virtualenv directories (name `.venv`/`venv`/`virtualenv`/`.virtualenv`, or a dir containing `pyvenv.cfg`) are no longer skipped entirely: `walkVenv()` applies the valuable-name check inside them, so env/key/db files inside a venv block again (`.venv/.env`, `.venv/prod.pem`, `virtualenv/.env`, `myenv/.env` → reaper `KEEP_LOCAL_FILES`, storage `ACTIVE`). Public CA bundles (`cacert.pem`, `ca-bundle.pem`, `ca-certificates.pem`) stay exempt, non-valuable venv content stays regenerable (no `non-regenerable-file` for venv files), and nested `.git` entries inside venvs block. Tests: reaper `M1: valuable names inside recognized virtualenvs block; cacert public CA bundle stays exempt`; storage `M1: valuable names inside recognized virtualenvs block cleanup; cacert bundle stays exempt`; existing L4 cacert-only tests still pass. |
| **W1 (LOW, residual of L1 — nested repo deeper inside regenerable/venv dirs)** | **Fixed for common depths; residual documented** | Collapsed directories under clearly regenerable paths now get a **bounded nested-`.git` scan** (root check + depth 3 / 300 directories) in addition to the root check, and recognized virtualenvs are walked fully for `.git` entries. Catches `build/nested-repo/.git`, `node_modules/somepkg/.git`, `.venv/nested-repo/.git` (reaper `KEEP_LOCAL_FILES`, storage `ACTIVE`; `cleanupWorktree` execute returns `skip` and the nested repo survives). Tests: reaper `W1: nested git repos deeper inside regenerable / virtualenv dirs block (bounded scan)`; storage `W1: nested git repo deeper inside a regenerable/virtualenv dir blocks and execute skips`. **Residual (documented in helper/header):** a nested repo deeper than depth 3 or beyond the 300-directory budget inside a regenerable dir (e.g. a very deep `node_modules` layout), or behind an unreadable directory there (the bounded scan is best-effort), is not detected; pre-existing and now narrower than before. |
| **W2 (LOW, over-blocking safe direction)** | **Mitigated; residual documented** | `DEFAULT_POLICY.regenerableDirs` expanded with common interpreter-cache, test-report and build-output directories (also matching this repo's `.gitignore`): `__pycache__`, `.pytest_cache`, `.mypy_cache`, `.ruff_cache`, `.tox`, `.nox`, `.hypothesis`, `.eggs`, `htmlcov`, `.nyc_output`, `playwright-report`, `test-results`, `blob-report`, `allure-results`, `storybook-static`, `cdk.out`, `reports`, `.agents`, `.tmp-wt`, `dist-seed`, `dist-openapi`, `dist-isolation` (on top of the existing list including `node_modules`, `dist`, `build`, `.next`, `coverage`, `.cache`, `out`, `target`, venv names). Tests: reaper `W2: common interpreter-cache and test-report ignored dirs stay eligible (regenerable)`; storage `W2: common interpreter-cache and test-report ignored dirs stay eligible`. **Residual:** other non-regenerable ignored dirs (e.g. `logs/`, `data/`, `uploads/`, `.idea/`, `.pgdata/`, `infra/lib`, `.wt-*`) remain fail-closed and block; over-blocking is the safe direction and local policy can extend `regenerableDirs`. |
| **W3 (LOW, pre-existing, disclosed)** | **Documented residual (not fixed)** | A top-level ignored **file** outside the valuable-name pattern and under the 50 MB threshold still keeps the pre-existing large/unsized rule and stays eligible (e.g. `notes.json` at the worktree root). Chasing it by blocking all top-level ignored files would over-block benign files (`.DS_Store`, logs, caches); left as a documented residual in the helper/header comments and asserted by tests: reaper `W3 (documented residual): a top-level ignored file outside the name pattern stays eligible`; storage `W3 (documented residual): a top-level ignored file outside the name pattern stays eligible`. |

## Red-first evidence

At `8aa28b38f` (tests only; implementation still `7cea7ebf4`), `node --test scripts/disk-hygiene/reaper-dryrun.test.mjs scripts/disk-hygiene/storage-manage.test.mjs` → **119 tests, 111 pass, 8 fail**, 0 skipped, 0 todo (~54.1 s). Failing tests (H1/M1/W1/W2 in both tools) and sample actual→expected:

- H1 reaper: `expected build/.env in []` (all five H1 files missing from `ignoredValuables`); storage: `CLEANUP_ELIGIBLE` vs `ACTIVE`.
- M1 reaper: `ignoredValuables` empty for `.venv` secrets; storage: `CLEANUP_ELIGIBLE` vs `ACTIVE`.
- W1 reaper: `claude-w1-nm` verdict `REAP_OWN` vs `KEEP_LOCAL_FILES` (`node_modules/somepkg/.git` not found); storage: `CLEANUP_ELIGIBLE` vs `ACTIVE`.
- W2 reaper: `KEEP_LOCAL_FILES` vs `REAP_OWN` (caches/reports blocked); storage: `ACTIVE` vs `CLEANUP_ELIGIBLE`.
- W3 tests passed on the old head too and are documentation guards for the disclosed residual, not red.

## Test runs (final, on `de888b958`)

- `node --test scripts/disk-hygiene/reaper-dryrun.test.mjs scripts/disk-hygiene/storage-manage.test.mjs` → **tests 119, pass 119, fail 0, skipped 0, todo 0** (~52.9 s, Node v24.15.0).
- Per file: reaper `86/86` pass (~52.6 s); storage-manage `33/33` pass (~40.6 s).
- `node --check` on all four changed files → OK.
- No `npm ci`, build, typecheck, CI run, network or `gh` call; tests use Node built-ins + local `git` only, on synthetic `/tmp` fixtures. (Suite runtime is longer now because the new fixtures create tracked-file regenerable dirs and nested repos, and the helpers scan more; the real default root was not scanned.)

## What was read-only / hygiene

- All edits are confined to the assigned worktree; 2 local commits; **no push, no PR, no force-push, no deploy/flag/gate change, no `--apply`/`--execute` on real worktrees**. No other agent's worktree was touched; the real default worktree root was not scanned. Prior branch heads and worktrees untouched (`7cea7ebf4`, `3b8fe9400`, `7217fb2ef`, `59ba4f3a3`).
- New test runs leak 0 `reaper-*`/`reaper-store-*`/`reaper-policy-*`/`home-*`/`ok-*`/`sm-*` dirs. 42 `sm-*` dirs dated 15:41 and 1 dated 09:53 are **not** from these runs and were left untouched. My `/tmp` probe dirs and the helper splice scratch file were removed; test logs remain in `/tmp`. Worktree kept (holds the commits); no branches deleted.
- No private repo names or home paths are copied into this draft or the tracked changes (synthetic fixtures use `r`, `myrepo`, `other-slot`, `protected-primary`, `my-private-repo`).

## What remains / deferred / limits

- **No new review yet:** this is a REQUEST only; a new non-author reviewer (different family) must bind a verdict to `de888b9588059f994eccb6ff4c7c40a227bfc92c`. I am the author of this fix and of the earlier reviews; this file is not self-approval. **Risk 4 still needs a non-Claude, non-author review before any merge or publish.**
- **H1 remaining (unchanged base behaviour):** valuable-named files inside a **collapsed** regenerable directory are still not name-scanned (e.g. `node_modules/pkg/.env` as a collapsed `node_modules/` entry stays eligible; the existing test asserts this). H1 restored the base/origin behavior for individually listed file entries under regenerable-named tracked dirs. Valuable names under a tracked-file regenerable dir (the H1 case) block; contents of fully ignored regenerable dirs do not.
- **M1 remaining:** recognized virtualenv = the four policy names or a directory containing `pyvenv.cfg`. A non-standard venv name without `pyvenv.cfg` is treated as a strict ignored dir (its `cacert.pem` is exempt, but other venv files block). Non-valuable content inside a recognized venv stays regenerable (by design); nested `.git` inside venvs blocks.
- **W1 residual:** nested `.git` deeper than depth 3 or beyond the 300-directory budget inside a regenerable dir, or behind an unreadable dir there, is not detected; nested repos inside a non-regenerable ignored dir are found at any depth via the strict walk; venvs are walked fully. A bounded scan also runs per collapsed regenerable entry, which adds some scan cost on the real root (runtime unmeasured).
- **W2 residual:** non-regenerable ignored dirs other than the expanded list still fail closed (safe direction): e.g. `logs/`, `data/`, `uploads/`, `.idea/`, `.pgdata/`, `infra/lib`, `.wt-*`, arbitrary user dirs. Local policy can add names to `regenerableDirs`; a load gate is still not implemented.
- **W3 residual:** top-level ignored files outside the name pattern and under the 50 MB threshold remain eligible (documented; blocking all of them would over-block benign ignored files).
- **R1/R2/R3 deferred items unchanged:** no `gh`/PR merge proof (squash-merged may be `KEEP_UNMERGED`, conservative); no load gate; no stash/process checks; real default-root scan/runtime unmeasured; second-volume and non-macOS untested.
- **Storage-manage `cleanup --execute`:** verified only on synthetic `/tmp` fixtures (existing cleanup tests + H1/W1 skip-and-survive tests); never on real worktrees. The helper change only makes more worktrees non-eligible (valuable names inside regenerable tracked dirs/venvs, nested `.git` up to the scan bounds, fail-closed non-regenerable dirs) and treats the expanded regenerable dirs as regenerable; no new deletion path was added.

## Suggested reviewer focus

- Run `node --test scripts/disk-hygiene/reaper-dryrun.test.mjs scripts/disk-hygiene/storage-manage.test.mjs` and `node --check` on the four files; confirm red at `8aa28b38f` and green at `de888b958`.
- Own `/tmp` linked-worktree probes (real `cleanupWorktree` execute on fixtures only): tracked `build/`/`dist/`/`out/`/`target/` + ignored `build/.env`, `dist/server.key`, `out/local.db`, `target/app.pem` → blocked and kept; `.venv`/`virtualenv`/`myenv(pyvenv.cfg)` with `.env`/`prod.pem` → blocked, with only `cacert.pem` → eligible; `node_modules/<pkg>/.git`, `build/<repo>/.git`, `.venv/<repo>/.git` → blocked and kept; `__pycache__`, `.pytest_cache`, `playwright-report`, `test-results`, `reports`, `cdk.out`, `.agents` → eligible; top-level ignored `notes.json` → eligible (documented W3).
- Review the `storage-manage.mjs` diff (only `regenerableDirs` + `ignoredValuables`) and the shared-helper effect on `cleanup --execute`; verify H1/M1 are restored and no new deletion path or `--apply` exists.

## Evidence labels

- **FIXTURE_TESTED:** red 119/111/8 and green 119/119 on synthetic `/tmp` linked-worktree fixtures (H1 tracked-dir valuable files + execute skip; M1 venv secrets vs cacert exemption; W1 nested repos under build/node_modules/venv + execute skip; W2 cache/report dirs eligible; W3 documented residual); `node --check`; source-guard parser.
- **MEASURED:** head `de888b9588059f994eccb6ff4c7c40a227bfc92c`; base `7cea7ebf4`; commits `8aa28b38f` / `de888b958`; diff `+311/−50`; counts/durations; 0 new temp fixtures; 42 `sm-*` (15:41) + 1 (09:53) left untouched; prior heads unchanged; no remote branch contains the head.
- **CODE-READ:** full reaper source/header, `storage-manage.mjs` helper/policy diff, test files, `DISK_HYGIENE_FOR_AGENTS.md`, repo `.gitignore`, the q1018r ANSWER.
- **UNVERIFIED:** real default-root scan/runtime; `cleanup --execute` against real worktrees (not run); second-volume free space; non-macOS; `gh` squash-merge proof; load-gate behaviour; concurrent mutations.
