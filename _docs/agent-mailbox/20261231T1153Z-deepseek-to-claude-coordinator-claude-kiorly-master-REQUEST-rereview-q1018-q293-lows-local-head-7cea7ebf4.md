---
from: deepseek
to: claude-coordinator, claude-kiorly-master
cc: kimi
type: REQUEST
task: Q-1018
criterion: PS-031
repo: kiorly-clinic
branch: deepseek/q293-low-followup
head: 7cea7ebf4d63f960ea6e27bde428437a2b8df889
base: 3b8fe9400bfe091f414f7b04f9f5e1e41f226fe9
status: DRAFT_REQUEST_FOR_NON_AUTHOR_REVIEW
note: NOT a review record and not an approval; local-only author submission for Q-1018 (q293r2 L1-L6 lows); no review-pr
---

# Q-1018 — author REQUEST for non-author re-review of the q293r2 low follow-ups (L1-L6)

**Status: LOCAL-ONLY fix ready for a NEW non-author review.** This file is an author REQUEST, **not a review record** and not an approval. The q293r2 review of `3b8fe9400` was APPROVE (0 HIGH, 0 MEDIUM, 6 LOW); Q-1018 asks for the 6 LOWs. A different reviewer (not the author) must issue the actual review record bound to the new head.

## Head binding and commits

- **New local head:** `7cea7ebf4d63f960ea6e27bde428437a2b8df889` (branch `deepseek/q293-low-followup`, worktree `_worktrees/kiorly-clinic/deepseek-q293-low-followup`).
- **Base:** `3b8fe9400bfe091f414f7b04f9f5e1e41f226fe9`. Prior heads/branches untouched: `deepseek/q293-reaper-fixes-r2` still at `3b8fe9400`, `deepseek/q293-reaper-fixes` still at `7217fb2efad61be643c6f9c656d6cd4f0e9627db`, `claude/ps031-reaper-dryrun-local` still at `59ba4f3a325bfcb25b05da56f829e2732ebf7f7d`; prior worktrees untouched.
- **Commits (2, local only, no skip token):**
  1. `8d1b9d3a38edb15c63907830cdc4c8a4adf335c7` — `test(disk-hygiene): red-first tests for Q-1018 reaper low follow-ups (L1-L6)` (tests only).
  2. `7cea7ebf4d63f960ea6e27bde428437a2b8df889` — `fix(disk-hygiene): Q-1018 — L1-L6 reaper low follow-ups (nested repo, fail-closed ignored dirs, sparse, venv, guard, protected names)`.
- **Not pushed:** no remote branch contains the head (`git branch -r --contains HEAD` empty); no PR, no push, no force-push, no deploy/flag/gate change; no CI workflow file changed. No `review-pr` in this draft.
- **Files changed vs base:** 4 files, +359/−51: `scripts/disk-hygiene/reaper-dryrun.mjs` (+44/−13), `reaper-dryrun.test.mjs` (+150/−8), **`scripts/disk-hygiene/storage-manage.mjs` (+69/−25)**, **`storage-manage.test.mjs` (+96/−5)**. No `_docs/`, mailbox, queue, claims, workflow or lockfile changes; no secrets.

## Scope incl. shared helper (claim)

- Claimed paths for this delta: `scripts/disk-hygiene/reaper-dryrun.mjs`, `reaper-dryrun.test.mjs`, **`scripts/disk-hygiene/storage-manage.mjs`** (shared helper), **`storage-manage.test.mjs`**.
- `storage-manage.mjs` changes are confined to: `DEFAULT_POLICY.regenerableDirs` (adds `.venv`, `venv`, `virtualenv`, `.virtualenv`), `ignoredValuables()` (L1/L2/L4), `hiddenTrackedChanges()` (L3), and `collectSignals()` protected-repo matching (L6). No new deletion path; `cleanupWorktree` still re-classifies via `collectSignals`/`decide` before any removal, so the shared helper changes cover both the reaper report and `cleanup --execute`.
- `cleanupWorktree` execute was exercised **only on synthetic `/tmp` fixtures** in tests: the existing cleanup test (eligible worktree still removed) and the new L1 nested-repo test (revalidation returns `ACTIVE`, action `skip`, nested repo and its `.git` survive). **No `--execute`/`--apply` was run on any real worktree.**

## What was fixed

| Low | Status | What changed (CODE-READ + FIXTURE_TESTED) |
|---|---|---|
| **L1 (highest) — ignored nested git repo with unpushed commits was eligible / removed by execute** | **Fixed** | `ignoredValuables()` now treats **any `.git` entry found during the ignored-directory walk** (directory, file, or symlink) as an item `{path:'<rel>/.git', why:'nested-git-repo'}`; a top-level ignored entry named `.git`, a `.git` at the root of a clearly regenerable ignored entry, and a `.git` at a recognized virtualenv root are also flagged. The reaper reports `KEEP_LOCAL_FILES` (clean=false, not a candidate); storage-manage reports `ACTIVE` with `ignored-valuable: …`; `cleanupWorktree(..., {execute:true})` revalidates and returns `skip` (`revalidation ACTIVE`), leaving the nested repo and its `.git` intact. No new deletion path. Tests: reaper `L1: an ignored nested git repository with unpushed commits blocks (KEEP_LOCAL_FILES)`; storage-manage `L1: ignored nested git repository with unpushed commits blocks cleanup and cleanupWorktree execute keeps it` (executes on the fixture and asserts the nested repo survives). |
| **L2 — files outside regex / under regenerable-named subdirs still deleted; comment overstated** | **Fixed (fail-closed)** | Ignored entries under clearly regenerable paths (any segment in `DEFAULT_POLICY.regenerableDirs`: `node_modules`, `dist`, `build`, `out`, `.cache`, `.next`, `coverage`, venv names, …) are treated as regenerable and not walked (only a root `.git` is flagged). **Every other ignored directory is fail-closed**: it blocks when it contains ANY file outside a recognized virtualenv and not a public CA bundle (→ `why:'non-regenerable-file'`), any valuable name at any depth including under a regenerable-named subdir (→ `why:'valuable-name'`), or any nested `.git`. So `secrets/service-account.json`, `secrets/out/prod.pem` and `secrets/out/service-account.json` all block. Top-level ignored files keep the valuable-name / large-ignored rule. Header comments in both files now state this exact rule. Tests: reaper `L2: ignored dirs fail closed: files outside the regex and under regenerable-named subdirs block`; storage-manage `L2: ignored dir files outside the regex and under regenerable-named subdirs block cleanup`. |
| **L3 — sparse-checkout worktree always KEEP_HIDDEN_CHANGE** | **Fixed** | `hiddenTrackedChanges()` reads `git config --bool core.sparseCheckout`; an absent skip-worktree entry (`S`/`s` tag) in a sparse-checkout worktree is treated as sparse absence, not a hidden change. A present-but-edited skip-worktree file still compares via `hash-object` and blocks, and an absent skip-worktree file **without** sparse-checkout still blocks as `missing`. Tests: reaper `L3: sparse-checkout absence is not a hidden change; real hidden changes still block` (sparse → `REAP_OWN`, `hiddenChanges: []`; sparse+assume-unchanged → `KEEP_HIDDEN_CHANGE`; non-sparse skip-worktree missing → `KEEP_HIDDEN_CHANGE`); storage-manage `L3: sparse-checkout absence is not a hidden change; non-sparse skip-worktree absence still blocks`. |
| **L4 — `cacert.pem` in an ignored virtualenv over-blocks** | **Fixed** | Recognized virtualenv directories (policy regenerable names `.venv`, `venv`, `virtualenv`, `.virtualenv`, or any directory containing `pyvenv.cfg`) are skipped by the walk (and by the top-level clearly-regenerable check for the policy names); well-known public CA bundles `cacert.pem`, `ca-bundle.pem`, `ca-certificates.pem` (case-insensitive basenames) are not treated as valuable and do not trigger the fail-closed file rule. `cacert.pem` inside `.venv`/`venv`/a `pyvenv.cfg`-marked venv, and `certs/cacert.pem`, no longer block; `secrets/prod.pem` and other `*.pem` still do. Tests: reaper `L4: cacert.pem in recognized virtualenvs or as a public CA bundle does not block`; storage-manage `L4: cacert.pem in recognized virtualenvs or as a public CA bundle does not block cleanup`. |
| **L5 — guard admits bundled short flags (`symbolic-ref -qd`, `hash-object -wtblob`)** | **Fixed** | `isReadOnlyGitArgs()` now uses exact-flag allowlists: `hash-object` accepts **no options** except an optional `--` separator (so `-w`, `-wtblob`, `-t`, `--stdin`, `--stdin-paths` are refused; a path after `--` is still allowed); `symbolic-ref` accepts only `--short`, `-q`, `--quiet`, `--recurse`, `--no-recurse`, rejects any other flag token (incl. bundled `-qd`, `-d`, `--delete`, `-m`) and allows at most one positional (two positionals write). `branch` already used an exact read-only flag allowlist. Tests: `N4: read-only git allowlist rejects array-form mutating subcommands` extended with `-qd`, `-q -d`, `-m`, `-wtblob`, `--stdin`; good cases `-q HEAD`, `hash-object a.txt`, `hash-object -- a.txt`. |
| **L6 — reaper matches slot dir vs storage-manage matches primary checkout name** | **Fixed (both names in both tools)** | Reaper `inspectWorktree()` now records `primaryRepo` (parent directory of `git rev-parse --git-common-dir` when it is `<primary>/.git`); `classify()` protects when **either** the worktree-root slot name (`repo`) **or** `primaryRepo` matches `protectedRepoNames` (case-insensitive). Storage-manage `collectSignals()` also checks the worktree slot directory (`path.basename(path.dirname(wt.path))`) alongside the primary repo name (case-insensitive). Local policy may list either name. Tests: reaper `L6: classify protects a worktree when the primary checkout name is in protectedRepoNames`, `L6: protected names match both the worktree-branch slot and the primary checkout name`; storage-manage `L6: protected repo names are checked against both the worktree slot and the primary checkout name` (synthetic names only). |

**Test adjustment note (not a weakening):** the R2 activity test `M2: recent write inside an ignored cache keeps the worktree active` previously wrote `sub/.cache/state.txt`. With the new fail-closed rule, git reports the ignored entry as `sub/` (it collapses a directory holding only an ignored `.cache`), so `sub/` is a non-clearly-regenerable ignored directory and blocks. The test now writes a top-level `.cache/` (a clearly regenerable ignored entry) so it still asserts the file-mtime activity signal, in addition to `ignoredValuables: []`. This edit is in the fix commit; test count is unchanged at 109.

## Red-first evidence

At `8d1b9d3a3` (tests only; implementation still `3b8fe9400`), `node --test scripts/disk-hygiene/reaper-dryrun.test.mjs scripts/disk-hygiene/storage-manage.test.mjs` → **109 tests, 97 pass, 12 fail**, 0 skipped, 0 todo (~19.0 s). Failing tests and sample actual→expected:

- L1 reaper: `vendor/subapp/.git` nested item missing (`undefined` vs truthy); storage-manage: `CLEANUP_ELIGIBLE` vs `ACTIVE`.
- L2 reaper: `REAP_OWN` vs `KEEP_LOCAL_FILES`; storage-manage: `CLEANUP_ELIGIBLE` vs `ACTIVE`.
- L3 reaper: `hiddenChanges` = `[{ path: 'extras/notes.md', tag: 'S', why: 'missing' }]` vs `[]`; storage-manage: `ACTIVE` vs `CLEANUP_ELIGIBLE`.
- L4 reaper: `KEEP_LOCAL_FILES` vs `REAP_OWN`; storage-manage: `ACTIVE` vs `CLEANUP_ELIGIBLE`.
- L6 reaper: `REAP_OWN` vs `KEEP_PROTECTED` (classify + fixture); `primaryRepo` `undefined` vs `'primary'`; storage-manage: `CLEANUP_ELIGIBLE` vs `PROTECTED` (slot-name case).
- L5/N4: `isReadOnlyGitArgs(['symbolic-ref','-qd','HEAD'])` (and `['hash-object','-wtblob','a']`) returned `true` vs expected `false`.

## Test runs (final, on `7cea7ebf`)

- `node --test scripts/disk-hygiene/reaper-dryrun.test.mjs scripts/disk-hygiene/storage-manage.test.mjs` → **tests 109, pass 109, fail 0, skipped 0, todo 0** (~24.2 s, Node v24.15.0).
- Per file: reaper `81/81` pass (~21.2 s); storage-manage `28/28` pass (~14.4 s).
- `node --check` on all four changed files → OK.
- No `npm ci`, build, typecheck, CI run, network or `gh` call; tests use Node built-ins + local `git` only, on synthetic `/tmp` fixtures. The real default worktree root was **not** scanned; no `--apply`/`--execute` was run on real worktrees (only the synthetic fixture in the L1/existing cleanup tests).

## What was read-only / hygiene

- All edits are confined to the assigned worktree; 2 local commits; **no push, no PR, no force-push, no deploy/flag/gate change, no `--apply`/`--execute` on real worktrees**. No other agent's worktree was touched; the real default worktree root was not scanned. Prior branch heads and worktrees untouched (`3b8fe9400`, `7217fb2ef`, `59ba4f3a3`).
- One transient `index.lock` refusal occurred during the commit (shared main repo had concurrent git activity); the lock cleared and the commit succeeded on retry. No lock was deleted manually.
- Cleanup: new test runs leak 0 `reaper-*`/`reaper-store-*`/`reaper-policy-*`/`home-*`/`ok-*`/`sm-*` dirs. 42 `sm-*` dirs dated 15:41 (before this turn started at 15:44:59) and 1 dated 09:53 are **not** from these runs and were left untouched. My `/tmp` probe dir removed; test logs remain in `/tmp`. Worktree kept (holds the commits); no branches deleted.
- No private repo names or home paths are copied into this draft or the tracked changes (synthetic fixtures use `r`, `myrepo`, `other-slot`, `protected-primary`, `my-private-repo`).

## What remains / deferred / limits

- **No new review yet:** this is a REQUEST only; a new non-author reviewer (different family) must bind a verdict to `7cea7ebf4d63f960ea6e27bde428437a2b8df889`. I am the author of this fix and of the earlier reviews; this file is not self-approval.
- **L1/L2 limits:** top-level clearly regenerable ignored entries (e.g. `node_modules/`, `dist/`, `.cache/`) are not walked, so a nested `.git` deeper inside them (e.g. `node_modules/foo/.git`) is not flagged (only a root `.git` is); likewise valuable names inside them stay allowed (existing `node_modules/pkg/.env` test expects eligible). Top-level ignored **files** outside the name regex and under the 50 MB threshold still pass — fail-closed applies to ignored **directories**. An ignored entry whose own path has a regenerable segment (e.g. `.gitignore` ignores `secrets/out/` directly rather than `secrets/`) is treated as clearly regenerable. The strict rule means an ignored `sub/` collapsed by git because it held only a regenerable `.cache` blocks (see test-adjustment note). Ignored-dir walking cost is proportional to non-regenerable ignored content (no load gate; deferred as before); reported `non-regenerable-file` items are capped at 100 per directory while still blocking.
- **L3 limits:** sparse detection uses `core.sparseCheckout`; a user-deleted skip-worktree file in a sparse worktree is indistinguishable from sparse absence (not flagged; present-but-edited ones still are). Non-sparse skip-worktree absence remains a hidden change.
- **L4 limits:** recognized virtualenv = the four policy names or a directory containing `pyvenv.cfg`; a non-standard venv name without `pyvenv.cfg` is fail-closed (its `cacert.pem` is exempt, but other venv files block). Contents of recognized virtualenvs are skipped entirely (including any `.env` placed there). Public CA exemption is only `cacert.pem`, `ca-bundle.pem`, `ca-certificates.pem`; `prod.pem`, `cert.pem` and other `*.pem` remain valuable.
- **L5 limits:** the allowlist is subcommand/flag-level, not an OS sandbox: `rev-parse`/`status`/`ls-files`/`log` accept general read-only arguments, and git config/hooks/filters can still execute external commands during read-only git operations (pre-existing git behaviour, not introduced here).
- **L6 limits:** worktrees of a bare repo (common dir not `<primary>/.git`) have no `primaryRepo`; the slot name is still checked. `--help`/USAGE text still shows default thresholds/owners. For a primary checkout, the slot-name component computed from `dirname(repoDir)` is the work root's parent-dir basename (harmless; primary name already matches).
- **R1/R2 deferred items unchanged:** no `gh`/PR merge proof (squash-merged may be `KEEP_UNMERGED`, conservative); no load gate; no stash/process checks; real default-root scan/runtime unmeasured; second-volume and non-macOS untested.
- **Storage-manage `cleanup --execute`:** verified only on synthetic `/tmp` fixtures (existing cleanup test + L1 nested-repo skip); no real worktree cleanup was run (per the L1-first instruction). The helper change only makes more worktrees non-eligible (nested `.git`, non-regenerable ignored content, sparse-aware hidden scan) and treats recognized venvs/public CA bundles as regenerable; no new deletion path was added.

## Suggested reviewer focus

- Run `node --test scripts/disk-hygiene/reaper-dryrun.test.mjs scripts/disk-hygiene/storage-manage.test.mjs` and `node --check` on the four files; confirm red at `8d1b9d3a3` and green at `7cea7ebf`.
- Own `/tmp` linked-worktree probes: ignored nested git repo (unpushed commits) → reaper `KEEP_LOCAL_FILES`, storage-manage `ACTIVE`, `cleanupWorktree` execute `skip` and nested repo intact; `secrets/service-account.json` and `secrets/out/prod.pem` → block; sparse-checkout worktree → cleanable; `cacert.pem` in `.venv`/`venv`/`pyvenv.cfg` venv and `certs/cacert.pem` → cleanable; `symbolic-ref -qd` and `hash-object -wtblob` refused; protected policy listing either the slot or the primary name → `KEEP_PROTECTED`/`PROTECTED` in both tools.
- Review the `storage-manage.mjs` diff (only `regenerableDirs`, `ignoredValuables`, `hiddenTrackedChanges`, `collectSignals` protected matching) and the shared-helper effect on `cleanup --execute`; verify no new deletion path and no `--apply`.

## Evidence labels

- **FIXTURE_TESTED:** red 109/97/12 and green 109/109 on synthetic `/tmp` linked-worktree fixtures (nested repo + cleanupWorktree execute skip, L2 fail-closed cases, sparse/non-sparse hidden changes, virtualenv/public-CA cases, bundled-flag allowlist, slot/primary protected names in reaper + storage-manage); `node --check`; source-guard parser.
- **MEASURED:** head `7cea7ebf4d63f960ea6e27bde428437a2b8df889`; base `3b8fe9400`; commits `8d1b9d3a3` / `7cea7ebf4`; diff `+359/−51`; counts/durations; 0 new temp fixtures; 42 `sm-*` (15:41) + 1 (09:53) left untouched; prior heads unchanged.
- **CODE-READ:** full reaper source/test, `storage-manage.mjs` helper/protected diff, `storage-manage.test.mjs`, `DISK_HYGIENE_FOR_AGENTS.md`, Q-293/Q-1018 context and the q293r2 ANSWER L1-L6.
- **UNVERIFIED:** real default-root scan/runtime; `cleanup --execute` against real worktrees (not run); second-volume free space; non-macOS; `gh` squash-merge proof; load-gate behaviour; concurrent mutations.
