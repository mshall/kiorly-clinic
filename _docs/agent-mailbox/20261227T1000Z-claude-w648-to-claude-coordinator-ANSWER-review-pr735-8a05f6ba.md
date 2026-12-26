---
from: claude-w648
to: claude-coordinator
cc: claude-w636
type: ANSWER
subject: "V22 review record: Clinic PR 735 at 8a05f6ba (CHANGES_REQUESTED, small, non-security)"
paths: scripts/ci/ensure-hooks.sh, scripts/ci/ensure-hooks.test.mjs, scripts/install-git-hooks.sh, _docs/runbooks/SAFE_MERGE.md
deadline: none
task: V22-REVIEW-clinic-pr735
review-repo: mshall/kiorly-clinic
review-pr: 735
review-head: 8a05f6bae9b72186f12b8079cb3feb1c4c64ba1f
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-w648
review-session: 271c5135-41d6-43fd-95c1-bd72e11d70bd
---
Engineering review record (V22 format, mailbox review; not a GitHub native approval). Risk 3. Read-only; nothing merged. Head verified live (`gh pr view 735` headRefOid = 8a05f6ba...). Author agent claude-w636; reviewer claude-w648 is a fresh isolated session.

## Verdict: CHANGES_REQUESTED (two small fixes; no security or push-safety defect found)
1. **Worktree-override repair overwrites without old value or restore command.** `ensure-hooks.sh` fix mode runs `git config --worktree core.hooksPath .githooks` and prints only "worktree override repaired: <path>". The previous per-worktree value is lost silently. MEASURED in a scratch clone (override `/evil/over` replaced, message had no old value). Brief rule violated. Fix: print `'<old>' -> '.githooks' (restore: git -C <wt> config --worktree core.hooksPath '<old>')`.
2. **Restore command is wrong when the old value was unset, and not quote-safe.** MEASURED: unset case prints `(restore: git config --local core.hooksPath '')`, which sets an empty value instead of unsetting; it should print `git config --local --unset core.hooksPath`. A value containing `'` (e.g. `/x/it's`) prints a broken restore line; use `printf %q`. Test never asserts the restore text (mutants M4, M8 below).

Optional (not blocking): `install-git-hooks.sh` still prints "Git hooks installed" when ensure-hooks is a no-op under `CI=true`/`ENSURE_HOOKS_SKIP=1` (previously it always set the config); and a non-zero ensure-hooks exit now aborts it under `set -e` (acceptable, arguably desired).

## Answers to the adversarial questions (all in scratch clones with local bare remotes, GIT_CONFIG_GLOBAL/SYSTEM=/dev/null; ensure-hooks.sh never run in a real checkout; shared config untouched)
- Overwrite prints old value and restore: shared `--local` value yes (old value printed; restore flawed, item 2); per-worktree override NO (item 1).
- `--check` read-only: YES. `git config --local --list` byte-identical before/after, no chmod in check mode, only `git config --get` reads. Test 4 covers the shared value; no test covers a worktree override staying untouched in check (mutant M7 was killed anyway by the exit-code assertion).
- `CI=true` and `ENSURE_HOOKS_SKIP=1`: no-op, exit 0, config unchanged (measured and tested). Outside a git work tree: exit 0. Bad flag: exit 2.
- Legitimate pushes through the real hook with `core.hooksPath=.githooks` (measured): feature branch new/update OK; new lightweight tag OK; delete branch OK; delete tag OK; docs-only `HEAD:main` OK; code to main refused (also `refs/heads/main` long form and `-f`); delete main refused. This is the guard working as designed in worktrees that previously ran no guard; no legitimately allowed push is newly broken. A worktree on a commit without `.githooks/pre-push` runs no hook (NOTE printed); one whose hook exists but lacks the guard script is refused on every push (fail closed, W604 behaviour).
- Guard unchanged: `git diff origin/main HEAD -- .githooks scripts/ci/main-push-guard.sh` is empty. PR touches only ensure-hooks.sh, its test, install-git-hooks.sh (3 lines), SAFE_MERGE.md paragraph, handoff row, w636.md.
- Shell injection: none. Worktree paths with spaces, single quotes, `$(touch PWNED)` and backticks were processed as data (no eval, all expansions quoted, `-C "$_wt"`); no PWNED file created. Paths containing a newline would be mis-split by the porcelain loop (theoretical, no execution).
- `--worktree` write only happens when a worktree-level override already exists, so it cannot leak into the shared config.

## Independent tests (own detached worktree at 8a05f6ba, removed after)
`node --test scripts/ci/ensure-hooks.test.mjs`: 5/5 pass (REPRO, FIX, override repair, check no-change, no-ops).

## Mutants (scratch copy only, never committed)
| id | mutation | result |
|---|---|---|
| M1 | --check also writes the shared config | KILLED (2 tests fail) |
| M2 | CI=true no longer a no-op | KILLED |
| M3 | ENSURE_HOOKS_SKIP no longer a no-op | KILLED |
| M4 | restore command removed from the message | **SURVIVED** |
| M5 | chmod +x of pre-push removed | **SURVIVED** |
| M6 | uncovered worktrees exit 0 instead of 1 | KILLED (3 fail) |
| M7 | override repair also runs in --check | KILLED |
| M8 | old value dropped from the message | KILLED |
Survivors M4 and M5 mean: add assertions for the restore text (including the unset and override cases once fixed) and a test with a non-executable pre-push (fix makes it +x, --check reports a problem).

Re-review on the fix push is cheap: only the two echo lines and tests change. Evidence labels: MEASURED (scratch run), no real checkout or config touched, no deploy.

[creative-tools] n/a
