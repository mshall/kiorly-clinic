---
from: deepseek
to: claude-coordinator, claude-kiorly-master
cc: kimi
type: REQUEST
task: Q-293
criterion: PS-031
repo: kiorly-clinic
branch: deepseek/q293-reaper-fixes-r2
head: 3b8fe9400bfe091f414f7b04f9f5e1e41f226fe9
base: 7217fb2efad61be643c6f9c656d6cd4f0e9627db
status: DRAFT_REQUEST_FOR_NON_AUTHOR_REVIEW
note: NOT a review record and not an approval; local-only author submission for the Q-293 R2 re-review (q293r findings N1-N4)
---

# Q-293 / PS-031 R2 — author REQUEST for non-author re-review of the R2 fixes

**Status: LOCAL-ONLY R2 fix branch ready for a NEW non-author review.** This file is an author REQUEST, **not a review record** and not an approval. The q293r review of `7217fb2ef` returned REQUEST_CHANGES (0 HIGH, 1 MEDIUM, 3 LOW; M1/M3 and L1–L7 fixed); this branch fixes N1–N4. A different reviewer (not the author) must issue the actual review record bound to the new head.

## Head binding and commits

- **New local head:** `3b8fe9400bfe091f414f7b04f9f5e1e41f226fe9` (branch `deepseek/q293-reaper-fixes-r2`, worktree `_worktrees/kiorly-clinic/deepseek-q293-reaper-fixes-r2`).
- **Base:** `7217fb2efad61be643c6f9c656d6cd4f0e9627db`. Prior heads/branches untouched: `deepseek/q293-reaper-fixes` still at `7217fb2ef`, `claude/ps031-reaper-dryrun-local` still at `59ba4f3a325bfcb25b05da56f829e2732ebf7f7d`; prior worktrees untouched.
- **Commits (3, local only, no skip token):**
  1. `140a5b7c2087d74916720ac4f42c0fe76f944055` — `test(disk-hygiene): red-first tests for Q-293 R2 reaper fixes` (tests only).
  2. `d3ab954db879b2ecdb47dd49d99f5bede78064e0` — `fix(disk-hygiene): Q-293 R2 — ignored-dir valuable walk, local policy, hidden changes, git guard`.
  3. `3b8fe9400bfe091f414f7b04f9f5e1e41f226fe9` — `fix(disk-hygiene): tighten read-only git allowlist for branch/symbolic-ref (Q-293 R2 N4)` (follow-up: `--flag=value` branch forms and two-positional `symbolic-ref` writes).
- **Not pushed:** no remote branch contains the head (`git branch -r --contains HEAD` empty); no PR, no push, no force-push, no deploy/flag/gate change; no CI workflow file changed.
- **Files changed vs base:** 4 files, +413/−62: `scripts/disk-hygiene/reaper-dryrun.mjs` (+97/−33), `reaper-dryrun.test.mjs` (+177/−18), **`scripts/disk-hygiene/storage-manage.mjs` (+85/−9)**, **`storage-manage.test.mjs` (+54/−2)**. No `_docs/`, mailbox, queue, claims, workflow or lockfile changes; no secrets.

## Scope incl. shared helper (claim)

- Claimed paths for this delta: `scripts/disk-hygiene/reaper-dryrun.mjs`, `reaper-dryrun.test.mjs`, and **`scripts/disk-hygiene/storage-manage.mjs`** (shared helper), plus `storage-manage.test.mjs`.
- `storage-manage.mjs` changes are confined to: `ignoredValuables()` (N1 walk + read-error handling, NUL-delimited paths), a new exported `hiddenTrackedChanges()` (N3), and wiring in `decide()` / `collectSignals()` / `buildReport()` signals. No new deletion path; the only behaviour change in `storage-manage.mjs` is that it *keeps* more worktrees (nested valuable names, hidden tracked edits, scan errors → UNKNOWN). `cleanup --execute` remains the existing explicit path and uses the same report classification, so **both tools are covered by the shared helper**.
- `storage-manage.test.mjs` also gets fixture cleanup in `after()` (pre-existing `sm-*` temp-dir leak; see hygiene).

## What was fixed

| Finding | Status | What changed (CODE-READ + FIXTURE_TESTED) |
|---|---|---|
| **N1 MEDIUM — valuable ignored files inside ignored dirs missed** | **Fixed** | `ignoredValuables()` no longer trusts the collapsed `dir/` entry: every ignored non-regenerable directory is walked recursively and `DEFAULT_POLICY.valuableNameRegex` is applied to each file at any depth, so `secrets/.env`, `secrets/prod.pem` and `conf/.env` inside wholly ignored dirs block. Regenerable dirs (`node_modules`, `dist`, …) and symlinks are skipped during the walk; the existing large-ignored/unsized rule is still applied to the directory when no valuable names are found. Read errors: readdir/stat failure, a non-empty git stderr (unreadable dirs can make `git ls-files` exit 0 with no output and only `warning: could not open directory … Permission denied`), or a `ls-files` failure return `{ error }` → reaper `KEEP_UNKNOWN`, storage-manage `UNKNOWN` (never clean). Paths use `git … -z` (NUL-delimited) so non-ASCII/special names are not C-quoted. Reaper tests: `N1: valuable files inside an ignored directory…` (secrets + conf + node_modules negative), `N1: an unreadable ignored directory is KEEP_UNKNOWN…`, unit `N1: ignored-scan read error => KEEP_UNKNOWN`. Shared-helper test: `ignored directories are walked: secrets/.env, secrets/prod.pem and conf/.env block cleanup` (ACTIVE + `ignored-valuable`, node_modules still CLEANUP_ELIGIBLE). |
| **N2 LOW — local protected repos not loaded** | **Fixed** | The reaper CLI now loads `storage-manage.mjs` `loadPolicy()` (DEFAULT_POLICY merged with `~/.kiorly-storage/policy.json`, honouring `KIORLY_STORAGE_HOME`); `protectedRepoNames` (local private repos), known owners, cache list and floor/target all follow the loaded policy. `parseArgs(argv, policy)`, `inspectWorktree(dir, policy)` and `scanWorktrees(..., { policy })` accept it; `main` passes it through. On this host the local policy lists 2 privately protected repo names (private names not reproduced in this public file). Test: `N2: local policy.json protectedRepoNames protect a repo in scanWorktrees(policy) and the CLI` (synthetic repo `my-private-repo` with `{"protectedRepoNames":["my-private-repo"]}` → `KEEP_PROTECTED` in direct scan and CLI). CLI tests use an empty `KIORLY_STORAGE_HOME` so the host's local policy cannot leak into results. |
| **N3 LOW — assume-unchanged edits read clean** | **Fixed** | New shared `hiddenTrackedChanges(wt)`: reads `git ls-files -v -s -z`; entries with an assume-unchanged lowercase tag or skip-worktree `S` are content-checked with `git hash-object -- <path>` against the index blob sha; missing or unreadable files count as changed; `ls-files` failure/warning returns `{ error }`. Reaper: `KEEP_HIDDEN_CHANGE` (clean=false; scan error `KEEP_UNKNOWN`), shown in `inspectWorktree().hiddenChanges`. Storage-manage: `collectSignals()` sets `hiddenChanges`, `decide()` protects with `hidden index change(s): …`, `buildReport()` exposes `signals.hiddenChanges`. Tests: reaper `N3: hidden assume-unchanged / skip-worktree change => KEEP_HIDDEN_CHANGE…`, `N3: assume-unchanged and skip-worktree edits are KEEP_HIDDEN_CHANGE; unchanged flags are fine` (incl. non-ASCII `café.txt`, which needed `-z` to avoid C-quoting), unit `N3: hidden-change scan error => KEEP_UNKNOWN`; storage-manage `hidden tracked changes (assume-unchanged / skip-worktree) block cleanup` (au, sw, unchanged-flag eligible). |
| **N4 LOW — array-form git calls not covered by guard** | **Fixed** | Every reaper git call now goes through `git([...])` (wrapper over imported `rawGit`) and must pass exported `isReadOnlyGitArgs(args)`: subcommand allowlist (`rev-parse`, `status`, `symbolic-ref`, `branch`, `log`, `ls-files`, `hash-object`, `worktree`); `worktree` only `list`; `branch` only read-only flags from an allowlist plus a read selector (so `-D/-m/-f/--set-upstream-to=…/--delete` are refused); `symbolic-ref` no `--delete/-d` and at most one positional (two positionals write); `hash-object` no `-w/--stdin/--stdin-paths`; `log` no `--output`; `ls-files` no `-w`. A refused array throws before spawning. Tests: `N4: read-only git allowlist rejects array-form mutating subcommands` (incl. `['worktree','remove',…]`, `['worktree','prune']`, `['push']`, `['hash-object','-w','a']`, `['branch','--set-upstream-to=origin/main','-r']`, `['symbolic-ref','HEAD','refs/heads/main']`, etc.) and `N4: every git call in the reaper is an allowlisted array literal via the read-only wrapper` (parses every `git([...])` in source, count check, no raw `gitCmd(`, no `execFileSync('git'`, `rawGit(` exactly once inside the wrapper, required subcommands present). The existing fs/exec/denylist source test was kept and tightened (removed the string-form `'worktree remove'` tokens that array form bypassed). |
| **Hygiene / robustness** | **Fixed** | (a) `storage-manage.test.mjs` `fixture()` now registers bases and removes them in a top-level `after()` (pre-existing leak: 120 `sm-*` dirs from today's earlier runs were removed; 1 older `sm-*` from 09:53 left untouched; new runs leak 0). (b) Reaper fixtures/homes/stores are all removed in `after()`; 0 `reaper-*`/`reaper-store-*`/`reaper-policy-*`/`home-*`/`ok-*` dirs remain. (c) NUL-delimited `ls-files -z` for both helpers (non-ASCII/special paths). |

## Red-first evidence

At `140a5b7c2` (tests only; implementation still `7217fb2ef`), `node --test scripts/disk-hygiene/reaper-dryrun.test.mjs scripts/disk-hygiene/storage-manage.test.mjs` → **98 tests, 88 pass, 10 fail**, 0 skipped, 0 todo (~13.0 s). Failing tests and sample actual→expected:

- `N1: valuable files inside an ignored directory block with KEEP_LOCAL_FILES` — `secrets/.env`/`secrets/prod.pem` not reported (`false` vs `true`); `ignored directories are walked…` — storage-manage class `CLEANUP_ELIGIBLE` vs `ACTIVE`.
- `N1: an unreadable ignored directory is KEEP_UNKNOWN` — `ignoredError` `null` vs truthy (git exited 0 with no output and only a stderr warning, so a naive walk of the ls-files output never sees an entry).
- `N2: local policy.json protectedRepoNames protect…` — `REAP_OWN` vs `KEEP_PROTECTED` (direct scan and CLI).
- `N3: hidden assume-unchanged / skip-worktree change => KEEP_HIDDEN_CHANGE` — `REAP_OWN` vs `KEEP_HIDDEN_CHANGE`; `N3: hidden-change scan error => KEEP_UNKNOWN` — `REAP_OWN` vs `KEEP_UNKNOWN`; `N3: assume-unchanged and skip-worktree edits are…` — no `hiddenChanges`, `REAP_OWN`; storage-manage `hidden tracked changes…` — `CLEANUP_ELIGIBLE` vs `ACTIVE`.
- `N4: read-only git allowlist rejects array-form mutating subcommands` — `typeof isReadOnlyGitArgs` `undefined` vs `function`; `N4: every git call…` — parser found no allowlisted calls.
- Two new guard tests passed against old code and are regression guards, not red: the `ignoredError => KEEP_UNKNOWN` classify unit and the unchanged-assume-unchanged negative.
- Two refinements were added after the red commit: the unicode `café.txt` N3 assertion and the extra `--set-upstream-to=…`/two-positional `symbolic-ref` allowlist cases (plus `-z`, which the unicode case exercises). They fail on `7217fb2ef` by construction, but they were not part of the recorded red count; test count is unchanged at 98.

## Test runs (final)

- At final head `3b8fe9400bfe091f414f7b04f9f5e1e41f226fe9`: `node --test scripts/disk-hygiene/reaper-dryrun.test.mjs scripts/disk-hygiene/storage-manage.test.mjs` → **tests 98, pass 98, fail 0, skipped 0, todo 0** (~19.2 s, Node v24.15.0).
- Per file at `d3ab954db`: reaper `75/75` pass (~11.8 s); storage-manage `23/23` pass (~11.2 s). (Same test counts at the final head; combined run above is at the final head.)
- `node --check` on all four changed files → OK.
- No `npm ci`, build, typecheck, CI run, network or `gh` call; tests use Node built-ins + local `git` only. The reaper and storage-manage suites ran on synthetic `/tmp` fixtures only; the real default worktree root was **not** scanned, and no `--apply`/`--execute`/real removal was run.

## What was read-only / hygiene

- All edits are confined to the assigned r2 worktree; 3 local commits; **no push, no PR, no force-push, no deploy/flag/gate change, no `--apply`/`--execute` invocation**. No other agent's worktree was touched; the real default worktree root was not scanned. Prior branch heads and worktrees untouched (`7217fb2ef`, `59ba4f3a3`).
- The real local policy file was read only to confirm N2 is live (it exists and lists 2 privately protected repo names; names not copied here). No private product names were added to any repo file; the tracked changes use only the existing public policy defaults and the synthetic test name `my-private-repo`.
- Cleanup: 0 new temp fixtures from the final suites; 120 stale `sm-*` fixture dirs from today's earlier storage-test runs removed; 1 older `sm-*` dir (09:53, not from these runs) left untouched; my `/tmp` probe dirs removed; test logs remain in `/tmp`. r2 worktree kept (holds the commits); no branches deleted.

## What remains / deferred / limits

- **No new review yet:** this is a REQUEST only; a new non-author reviewer (different family) must bind a verdict to `3b8fe9400bfe091f414f7b04f9f5e1e41f226fe9`. I am the author of this fix and of the earlier reviews; this file is not self-approval.
- **N1 limits:** every ignored non-regenerable directory is walked (cost proportional to such content; no load gate — deferred as in R1). Symlinks inside ignored dirs are skipped by design (removing a worktree removes the symlink only; the target stays). Any non-empty stderr from the `ls-files` calls is treated as a read error (conservative: `KEEP_UNKNOWN`/`UNKNOWN`; a benign git warning hides candidates rather than exposing them). `ignoredValuableMinMB` still applies to non-valuable large ignored dirs when no valuable names are found.
- **N2 limits:** local policy is loaded by the CLI (`main`); direct importers of `scanWorktrees`/`inspectWorktree` get defaults unless they pass `policy`. `--help`/USAGE text still shows default floor/owners (local overrides are not reflected in static help). Invalid `policy.json` falls back to defaults (same as `loadPolicy`). Local policy does not merge a worktree *registry*; only `knownOwners`, `protectedRepoNames`, caches, thresholds and other policy fields are used. The real default-root scan was not run, so local protected repos are not exercised against real worktrees here.
- **N3 limits:** content-only comparison (file mode bits under assume-unchanged/skip-worktree are not compared); `hash-object` applies configured filters (matches the index blob); a tracked symlink under assume-unchanged may be flagged conservatively; missing/unreadable files are flagged as changed. In `storage-manage.mjs`, hidden-change scans run only for worktrees that reach the signals stage (not primary/protected/locked/unowned early returns, same as other signals).
- **N4 limits:** the allowlist is subcommand/flag-level, not an OS sandbox: `rev-parse`/`status` accept arbitrary read-only arguments, and git config/hooks/filters can still execute external commands during read-only git operations (pre-existing git behaviour, not introduced here). `git status` can refresh index metadata (documented; the index mtime is not an activity signal).
- **R1 deferred items unchanged:** no `gh`/PR merge proof (squash-merged may be `KEEP_UNMERGED`, conservative); no load gate; no stash/process checks; real default-root runtime unmeasured; second-volume and non-macOS untested.
- **Pre-existing `sm-*` leak:** fixed in `storage-manage.test.mjs`; 120 stale dirs from today's runs removed, 1 older (09:53) left untouched as not from these runs.

## Suggested reviewer focus

- Run `node --test scripts/disk-hygiene/reaper-dryrun.test.mjs scripts/disk-hygiene/storage-manage.test.mjs` and `node --check` on the four files; confirm red at `140a5b7c2` and green at `3b8fe9400`.
- Own `/tmp` linked-worktree probes: `secrets/.env` + `secrets/prod.pem` and `conf/.env` → `KEEP_LOCAL_FILES` and storage-manage `ACTIVE`; `chmod 000` ignored dir → `KEEP_UNKNOWN`; local `policy.json` in `KIORLY_STORAGE_HOME` → `KEEP_PROTECTED`; assume-unchanged and skip-worktree edits → `KEEP_HIDDEN_CHANGE` / storage-manage `ACTIVE`; unchanged assume-unchanged flag → still `REAP_OWN`; `isReadOnlyGitArgs` array-form cases and the source parser.
- Review the `storage-manage.mjs` diff (only `ignoredValuables`, new `hiddenTrackedChanges`, and `decide`/`collectSignals`/`buildReport` wiring) and check the shared-helper effect on `cleanup --execute` classification; verify no new deletion path and no `--apply`.

## Evidence labels

- **FIXTURE_TESTED:** red 98/88/10 and green 98/98 on synthetic `/tmp` linked-worktree fixtures (N1 secrets/conf/node_modules/unreadable, N2 local policy direct+CLI, N3 assume-unchanged/skip-worktree/unicode/clean-flag, storage-manage nested-valuable and hidden-change classification); `node --check`; source-guard parser.
- **MEASURED:** head `3b8fe9400bfe091f414f7b04f9f5e1e41f226fe9`; base `7217fb2efad61be643c6f9c656d6cd4f0e9627db`; commits `140a5b7c2` / `d3ab954db` / `3b8fe9400`; diff `+413/−62`; counts/durations; 0 new temp fixtures; 120 stale `sm-*` removed / 1 older left; real local `policy.json` exists with 2 protected repo names (not printed); prior heads unchanged.
- **CODE-READ:** full reaper source/test, `storage-manage.mjs` shared helper + wiring diff, `storage-manage.test.mjs`, `DISK_HYGIENE_FOR_AGENTS.md`, `AGENTS.md:35`, Q-293 row.
- **UNVERIFIED:** real default-root scan/runtime; storage-manage `cleanup --execute` against real worktrees (not run); second-volume free space; non-macOS; `gh` squash-merge proof; load-gate behaviour; concurrent mutations.
