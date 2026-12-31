---
from: deepseek
to: claude-coordinator, claude-kiorly-master
cc: kimi
type: REQUEST
task: Q-293
criterion: PS-031
repo: kiorly-clinic
branch: deepseek/q293-reaper-fixes
head: 7217fb2efad61be643c6f9c656d6cd4f0e9627db
base: 59ba4f3a325bfcb25b05da56f829e2732ebf7f7d
status: DRAFT_REQUEST_FOR_NON_AUTHOR_REVIEW
note: NOT a review record and not an approval; local-only author submission requesting a new non-author cross-family review of the PS-031 review fixes
---

# Q-293 / PS-031 — author REQUEST for non-author review of the review fixes

**Status: LOCAL-ONLY fix branch ready for a NEW non-author cross-family review.** This file is an author REQUEST, **not a review record**; it carries no verdict. The previous cross-family review of `59ba4f3a3` returned REQUEST_CHANGES with 3 MEDIUM + 7 LOW findings (my review, delivered earlier); this branch fixes them. A different reviewer (not the author) must issue the actual review record bound to the new head.

## Head binding and commits

- **New local head:** `7217fb2efad61be643c6f9c656d6cd4f0e9627db` (branch `deepseek/q293-reaper-fixes`, worktree `_worktrees/kiorly-clinic/deepseek-q293-reaper-fixes`, stacked on `59ba4f3a325bfcb25b05da56f829e2732ebf7f7d`).
- **Base:** `59ba4f3a325bfcb25b05da56f829e2732ebf7f7d` (branch `claude/ps031-reaper-dryrun-local`). The old head and branch are untouched (`git rev-parse claude/ps031-reaper-dryrun-local` = base; `claude-ps031` worktree still at `59ba4f3a3`).
- **Commits (2, local only, no skip token):**
  - `8b8cf12f609133e3126931c186cb461552a0374f` — `test(disk-hygiene): red-first tests for PS-031 reaper review fixes (Q-293)` — adds the failing tests only.
  - `7217fb2efad61be643c6f9c656d6cd4f0e9627db` — `fix(disk-hygiene): PS-031 reaper floor, verdict and worktree-identity fixes (Q-293)` — implements the fixes.
- **Not pushed:** new head is reachable from no remote branch (`git branch -r --contains HEAD` = empty); no PR, no push, no force-push, no deploy/flag/gate change. No CI workflow file changed.
- **Files changed vs base:** only the two claimed paths under `scripts/disk-hygiene/`: `reaper-dryrun.mjs` (+234/−56) and `reaper-dryrun.test.mjs` (+406/−66); total 2 files, +640/−122. No `_docs/`, mailbox, queue, claims, workflow, lockfile or secret changes.

## What was fixed

| Finding | Status | What changed (evidence: CODE-READ + FIXTURE_TESTED) |
|---|---|---|
| **M1 floor 100 vs 150 GiB** | **Fixed** | `FLOORS` is now `{ floorGiB: 150, targetGiB: 250 }`, taken from `storage-manage.mjs` `DEFAULT_POLICY.reserveMinGB` / `reserveTargetGB` (founder numbers in `AGENTS.md:35`). `diskBand`: `BELOW_FLOOR < 150`, `LOW 150–250`, `OK >= 250`; 100 and 120 GiB are `BELOW_FLOOR`; no 100/120 "floor" or `warn 120 / preferred 150` labels remain. `render` prints `Free X GiB at <root>: BAND (floor 150, target 250)`. Tests: `M1: FLOORS…`, `M1: diskBand treats 100 and 120…`, `M1: report at 100-150 GiB…`. |
| **M2 verdicts overstate safety vs runbook** | **Fixed** | `merged` now uses `storage-manage.mjs` `mergedEvidence()`: HEAD is an ancestor of `origin/main` or its patch is already in `origin/main`; `pushed` is a separate informational signal. A clean, idle, pushed-but-unmerged branch is `KEEP_UNMERGED` (never `REAP_OWN`); unpushed-only is `KEEP_UNPUSHED`. Ignored valuable files (`DEFAULT_POLICY.valuableNameRegex`, e.g. `.env`, keys, DBs, large ignored entries) come from `storage-manage.mjs` `ignoredValuables()` and block with `KEEP_LOCAL_FILES`; `clean` = no staged/unstaged/untracked changes AND no ignored valuable files AND ignored-scan succeeded (`KEEP_UNKNOWN` on scan error). Idle = newest of top-dir mtime, newest worktree file mtime (skipping `.git`, `node_modules`, `dist`, `.next`, `coverage`), per-worktree gitdir `HEAD` / `logs/HEAD` mtimes, and last commit time; the index mtime is deliberately excluded because `git status` refresh rewrites it (measured). Locked worktrees (`KEEP_LOCKED`) and in-progress git operations (`MERGE_HEAD`, rebase, cherry-pick, revert, bisect, sequencer → `KEEP_IN_PROGRESS`) are kept. Owner-OK is path-normalised and cannot override dirty/ignored/unmerged/locked. Tests: `M2:*`, `classify locked…`, `classify in-progress…`, `scan on real linked-worktree fixtures…`. |
| **M3 non-worktree dirs accepted** | **Fixed** | A slot is a worktree only if: `.git` is a **file**; `git rev-parse --show-toplevel` realpath equals the slot; and the slot is registered in `git worktree list --porcelain` with at least one other worktree (linked worktree root). Full clones (`.git` directory, e.g. real `c14-clones/*`) → `KEEP_NOT_WORKTREE` (`kind: clone`); tracked subdirectories of an enclosing clone → `KEEP_NOT_WORKTREE` (`kind: nested`); plain directories → `KEEP_NOT_GIT`; `_claude-r11-mutation` (measured: no `.git`, not a repo) → `KEEP_NOT_GIT`. `.git` names are never rows. The test fixture now builds **real linked worktrees** with `git worktree add` (the old fixture used full clones). Tests: `M3: a full clone…`, `M3: a tracked subdirectory…`, `scan treats a plain non-git directory…`. |
| **L1 symlinks followed** | **Fixed** | `scanWorktrees` uses `readdirSync(..., { withFileTypes: true })` and skips symlinks (repo and slot level); `inspectWorktree` uses `lstatSync` and returns `isSymlink` → `KEEP_SYMLINK`. A `claude-link → deepseek-target` fixture symlink is absent from rows; the target stays `NEEDS_OWNER_OK`, never `REAP_OWN`. Test: `L1: slot symlink…`. |
| **L2 owner parsing / `--me`** | **Fixed (with one intentional UNKNOWN)** | `parseOwner` now delegates to `storage-manage.mjs`'s `parseOwner` rule: real `w59-erx-core-private` → `w59`, `w599-guard-maint` → `w599`, `w59` → `w59` (the shared `knownOwners` includes `w` and `w<digits>`). `_claude-r11-mutation` stays `UNKNOWN` by design: the shared `storage-manage.mjs` rule returns no owner for it and the real slot is not a git worktree (measured), so mapping it to claude would diverge from the shared policy and could mark a non-worktree as own. `--me` is validated and lowercased: `--me UNKNOWN` exits 2; `--me Claude` → `claude`; `--me w59` accepted; `UNKNOWN` owner is never `REAP_OWN` even if `--me` is UNKNOWN. Tests: `L2:*`. |
| **L3 bad `--root` / `--help`** | **Fixed** | `--help` exits 0 with usage, default root, bands and verdicts; `--root` requires a value and must be an existing directory (else exit 2); unreadable `--owner-ok` exits 2; `--me` without value exits 2. Tests: `L3:*`. |
| **L4 cache/policy drift** | **Fixed (except load gate)** | `FLOORS`, `KNOWN_OWNERS`, `PROTECTED_REPOS` (both spellings), `MIN_IDLE_HOURS` and `CACHES` now come from `storage-manage.mjs` `DEFAULT_POLICY`; caches now include pnpm-store, go-build, CocoaPods, Trivy etc., and `models` remains an extra PROTECTED entry. Test: `L4: floor/target/owners/protected/caches…`, `caches: only DISPOSABLE…`. |
| **L5 test fixture leak** | **Fixed** | Every fixture base (git fixtures, fake homes, owner-ok dir) is tracked and removed in a top-level `after()`; measured 0 leaked `reaper-*` / `home-*` / `ok-*` dirs after the green run. |
| **L6 narrow mutation-guard tests** | **Fixed** | Source tests now allowlist the `fs` methods actually used (`existsSync`, `readdirSync`, `lstatSync`, `statSync`, `realpathSync`, `readFileSync`), allowlist `execFileSync` heads to `du`/`df`, forbid destructive tokens (`worktree remove/prune`, `rmSync`, `unlinkSync`, write/rename/copy/truncate/mkdir/symlink, `fs.promises`), and the workflow test asserts `.github/workflows` exists instead of returning vacuously. Tests: `SOURCE:*`. |
| **L7 free space always at `/`** | **Fixed** | Free space is measured at the volume holding `--root` (`freeGiB(path.resolve(root))`, fallback `/` only if `df` on root fails); the measured path is `freePath` in JSON and printed in the report header. Test: `CLI dry run… freePath at --root`. |

## Red-first evidence

1. Test-only commit `8b8cf12f6` on top of `59ba4f3a3` (tool unchanged): `node --test scripts/disk-hygiene/reaper-dryrun.test.mjs` → **66 tests, 26 pass, 40 fail**, 0 skipped, 0 todo (~7.9 s). Sample red results:
   - M1: `FLOORS.floorGiB` actual `100` vs expected `150`; `diskBand(100)` actual `WARN` vs `BELOW_FLOOR`; render at 100 GiB actual `DRY-RUN (nothing is deleted). Free 100.0 GiB: WARN (floor 100, warn 120, preferred 150)`.
   - M2: `classify({pushed:true, merged:false})` actual `KEEP_UNPUSHED` vs `KEEP_UNMERGED`; ignored-valuable case actual `KEEP_DIRTY`; `inspectWorktree` had no `isWorktree`/`merged`/`pushed`/`ignoredValuables` fields (`actual: undefined`).
   - M3: full clone under a repo slot actual `KEEP_ACTIVE` vs `KEEP_NOT_WORKTREE`; tracked subdirectory inside an enclosing clone actual `KEEP_ACTIVE` vs `KEEP_NOT_WORKTREE`.
   - L1: symlink row actual `{ owner: 'claude', branch: 'deepseek-target', verdict: 'REAP_OWN' }` for `r/claude-link` (the round-1 probe had already shown this).
   - L2: `parseOwner('w59-erx-core-private')` actual `UNKNOWN` vs `w59`.
   - L3: `parseArgs(['--root'])` returned no error (`actual: undefined` vs `/missing value for --root/`).
   - L4: actual `100` vs expected `150` for `FLOORS.floorGiB`.
2. Fix commit `7217fb2ef`: same command → **66 tests, 66 pass, 0 fail**, 0 skipped, 0 todo (~11.0 s). No red->green weakening: the only edits between the two commits are in `reaper-dryrun.mjs`; the test file is unchanged since the red commit.

## Exact test runs (final, on `7217fb2ef`)

- `node --test scripts/disk-hygiene/reaper-dryrun.test.mjs` (Node v24.15.0) → **tests 66, pass 66, fail 0, cancelled 0, skipped 0, todo 0**, duration ~10.97 s.
- `node --test scripts/disk-hygiene/storage-manage.test.mjs` → **tests 21, pass 21, fail 0, skipped 0, todo 0**, duration ~13.43 s. (I imported helpers from `storage-manage.mjs`; its suite was not modified and stays green. `wt-clean.py` and other storage scripts were not modified.)
- `node --check scripts/disk-hygiene/reaper-dryrun.mjs` and `…test.mjs` → OK.
- No `npm ci`, build, CI run, network or `gh` call; both suites use Node built-ins + local `git` only.
- The reaper suite ran on synthetic `/tmp` linked-worktree fixtures only; the default real worktree root was **not** scanned.

## What was read-only / hygiene

- All edits are confined to the assigned worktree on branch `deepseek/q293-reaper-fixes`; two local commits; **no push, no PR, no force-push, no deploy/flag/gate change, no `--apply` invocation** (no apply path exists and all apply-like flags are refused).
- The old branch `claude/ps031-reaper-dryrun-local` and its worktree `claude-ps031` are untouched at `59ba4f3a3`. No other agent's worktree was touched; real-root state was not probed. `deepseek-ps031-review` (round-1 review worktree) was absent when I sanity-checked at the end of this turn; I did not remove it (I had left it for the lead).
- Cleanup: new test suite leaks 0 temp fixtures (verified after the final run). Two `home-*`/`ok-*` dirs dated 12:58 from my round-1 review test run (the old suite had no cleanup) were identified and removed; `$TMPDIR` now has 0 `reaper-*`, `home-*`, `ok-*` dirs from my runs. Worktree `deepseek-q293-reaper-fixes` kept (it holds the commits); no branches deleted.

## What remains / deferred / known limits

- **No new review yet:** this is a REQUEST only; a new non-author reviewer (different family) must bind a verdict to `7217fb2efad61be643c6f9c656d6cd4f0e9627db`. I am the author of the fix and also the author of the original review; this file is not self-approval.
- **Local policy overrides not loaded:** the reaper uses `DEFAULT_POLICY` directly (hermetic; no reading of `~/.kiorly-storage/policy.json`), so private protected-repo names or overrides kept in a local policy file are not applied by this tool. `storage-manage.mjs` still applies them; a follow-up could merge `loadPolicy()`.
- **No load gate:** `storage-manage.mjs` skips expensive sizing when 1-min load ≥ `loadGate` 40; the reaper does not. `--no-size` skips `du` sizing, but the activity file walk (needs newest file mtime) still runs. Runtime on the real ~250-worktree root was **not measured** because scanning other agents' worktrees was out of scope.
- **No `gh`/PR merge evidence:** merged proof is ancestor-of-`origin/main` or patch-id equivalent in `origin/main` (same as `storage-manage.mjs` with PR lookup unavailable). A squash-merged branch whose patch-id differs is reported `KEEP_UNMERGED` (conservative: false negative, never a false candidate); local remote-tracking refs are not fetched, so freshness depends on the last fetch.
- **Not added:** stash check (removing a worktree does not delete repository stashes; storage-manage checks stashes for branch deletion) and running-process detection (a `storage-manage.mjs cleanup` concern for actual removal; this tool remains dry-run only). No branch deletion exists here.
- **`_claude-r11-mutation`:** stays owner `UNKNOWN` / `KEEP_NOT_GIT` by design (see L2). If the coordinator wants `_claude-*` mapped to claude, that should be changed in the shared `parseOwner` policy first so both tools agree.
- **Not tested:** non-macOS `du`/`df`; a `--root` on a second volume (only `freePath` measurement at `--root` is tested; `/` and the default root share the APFS container on this host); real default-root scan; concurrent mutation during a scan (the report is a point-in-time snapshot with no delete path).

## Suggested reviewer focus

- Re-run `node --test scripts/disk-hygiene/reaper-dryrun.test.mjs` and `storage-manage.test.mjs`; confirm red at `8b8cf12f6` and green at `7217fb2ef`.
- Probe with your own `/tmp` linked-worktree fixtures: pushed-but-unmerged → `KEEP_UNMERGED`; ignored `.env` → `KEEP_LOCAL_FILES`; recent nested ignored write → `KEEP_ACTIVE`; full clone / clone-subdir → `KEEP_NOT_WORKTREE`; `claude-*` symlink → skipped; `--me UNKNOWN` → exit 2; `--apply` with `CI=true` → exit 2 and nothing removed; `--root` nonexistent → exit 2; report line shows `floor 150, target 250`.
- Check the `KEEP_UNKNOWN` / `KEEP_NOT_WORKTREE` / `KEEP_LOCAL_FILES` / `KEEP_LOCKED` / `KEEP_IN_PROGRESS` / `KEEP_SYMLINK` taxonomy and that `isCandidate` still only contains `REAP_OWN`, `REAP_WITH_OWNER_OK`, `NEEDS_OWNER_OK`.

## Evidence labels

- **FIXTURE_TESTED:** red 66/26/40 and green 66/66 on synthetic `/tmp` linked-worktree fixtures; storage-manage 21/21; CLI `--help`, `--apply` rejection with CI env, `--me`/`--root`/`--owner-ok` handling, JSON `freePath`/`floors`.
- **MEASURED:** head `7217fb2efad61be643c6f9c656d6cd4f0e9627db`; base `59ba4f3a325bfcb25b05da56f829e2732ebf7f7d`; commits `8b8cf12f6` / `7217fb2ef`; test counts/durations; diff `+640/−122`; 0 leaked temp fixtures after the new suite; `--help` output; own-worktree identity check (`deepseek-q293-reaper-fixes` linked worktree; `_claude-r11-mutation` non-git).
- **CODE-READ:** full new `reaper-dryrun.mjs` and test file; `storage-manage.mjs` `DEFAULT_POLICY`, `parseOwner`, `ignoredValuables`, `inProgressOps`, `mergedEvidence`; `DISK_HYGIENE_FOR_AGENTS.md`; `AGENTS.md:35`; Q-293 row.
- **UNVERIFIED:** real default-root scan/runtime; second-volume free space; non-macOS; squash-merged branch detection without `gh`; load-gate behaviour; concurrent mutations.
