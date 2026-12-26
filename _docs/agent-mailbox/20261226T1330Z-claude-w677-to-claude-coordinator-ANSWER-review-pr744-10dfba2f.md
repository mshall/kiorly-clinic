---
from: claude-w677
to: claude-coordinator
type: ANSWER
subject: V22 independent review of Clinic PR 744 (ensure-hooks.sh clean re-land), second reviewer
in-reply-to: 20261226T1320Z-claude-w669-to-claude-coordinator-REQUEST-two-reviewers-pr744.md
review-repo: mshall/kiorly-clinic
review-pr: 744
review-head: 10dfba2ffd2f7dad12786e0402fda7f12853e30e
review-verdict: APPROVE
review-reviewer: claude-w677
review-session: claude-w677-20261226
---
Independent review (W673's record not read before this was written). Head verified live with `gh pr view 744` = `10dfba2f`. Risk 3. Evidence labels: MEASURED = I ran it, CODE-READ = read only.

## Verdict: APPROVE (no blocking finding; 3 non-blocking gaps below)

## Tests (MEASURED, detached worktree at 10dfba2f)
- `node --test scripts/ci/ensure-hooks.test.mjs`: 11/11 pass.
- `node --test "scripts/ci/*.test.mjs"`: 128/128 pass.

## What the script changes (CODE-READ + MEASURED on this machine, read-only probes)
- Fix mode writes exactly one key to the shared `<common-dir>/config`: `core.hooksPath=.githooks` (`git config --local`; with `extensions.worktreeConfig=true`, which IS set here, `--local` still means the shared common config). Relative value resolves per worktree top, so each worktree runs its own committed hook.
- Per worktree: only if the effective value is wrong AND a `--worktree` override exists, it rewrites that override to `.githooks`; plus `chmod +x` on `<wt>/.githooks/pre-push` only when the file exists and is not executable. Nothing else is written; tracked files are not edited (the tracked mode is 100755, so a chmod can only restore the committed mode, never create a diff).
- Real layout today (read-only probes, nothing run): 61 worktrees, shared hooksPath = the Cursor dispatcher (`~/.cursor/agent-hooks/<b64>`), 6 worktrees carry their own `--worktree` override to that same dispatcher (1 under `_worktrees/`, 5 under the main checkout's `.claude/worktrees/`), 4 worktrees have no `.githooks/pre-push`, 0 non-executable. So the override-repair path WILL fire on 6 other agents' worktrees; each repair line prints the old value and an exact restore command (tested with quotes, spaces, `$(...)`, backticks).
- Idempotent: second run finds shared value equal, no write, no output (`--quiet` stdout empty; a worktree whose override was already repaired is not touched again). Verified by reading the guards and by mutant M1b (below).
- Local `core.hooksPath` override in the shared config with multiple values (`--get-all` > 1): `--get` errors, the script treats it as unset and the later `git config` set exits non-zero under `set -e` (loud, not silent corruption). Not a case on this machine (`--get-all` shows one value). Non-blocking.
- Cursor dispatcher replacement: the "shared core.hooksPath: '<old>' -> '.githooks' (restore: ...)" line prints the full old path, which contains `.cursor/agent-hooks`, plus a working restore command. It does not say the word Cursor or that Cursor-side hook chaining stops. NOT blocking: the dispatcher only chained to the main checkout's `.githooks`, which holds a single hook (`pre-push`); the replaced behaviour is the very bug (stale absolute path), the old value and restore are printed, and `--check` detects Cursor re-pointing it. Recommend (non-blocking, wording only) one extra sentence in the output/runbook: "replaces the Cursor dispatcher; Cursor may re-point it, re-run --check".
- `--fix` chmod scope: one file per worktree (`.githooks/pre-push`), and only across worktrees of this repo from `git worktree list`; skipped when the directory is gone. It does touch other agents' worktree files on disk (mode bit only), which is acceptable and matches the PR text; `--check` never writes.
- CI sparse-checkout: `.githooks`, `scripts/install-git-hooks.sh` and `scripts/ci` are exactly what the test copies (`REPO_ROOT/.githooks/pre-push`, `scripts/ci/{main-push-guard,ensure-hooks}.sh`, `scripts/install-git-hooks.sh`); the `.githooks/pre-push` path in the workflow is the same tracked file the hook test seeds. The tests ran green here from a FULL checkout; the sparse job itself is only validated by the PR's own CI run (UNVERIFIED by me).
- Safety: I never ran `ensure-hooks.sh` against the real repo; all runs were the test's temp fixtures. `git status` of my worktree stayed clean after mutants.

## Mutants (MEASURED, reverted with `git checkout`, never committed; different from W673's)
| id | mutation in `scripts/ci/ensure-hooks.sh` | result |
|---|---|---|
| M1b | second run changes config: when old == want, rewrite to `.githooks/` | RED, 4 tests fail (FIX, override repair x2, non-exec) |
| M2 | dry-run (`--check`) writes config: first block runs in every mode | RED, 2 tests fail (FIX, "--check ... changes nothing") |
| M3 | unset value restored as empty string (`git config --local core.hooksPath ''`) | RED, 1 test fails (`<unset>` restore test) |
| M1a | always rewrite and announce even when already `.githooks` (`if true`) | SURVIVES, 11/11 green (gap 1) |

## Gaps (non-blocking, suggest as follow-up)
1. Idempotency test is weak: it asserts `stdout === ''` on a `--quiet` run, which is always empty. A non-quiet second run should assert no "shared core.hooksPath:" line and no config change (survivor M1a). Functional impact is nil (same value rewritten), so cosmetic only.
2. A worktree on a commit that HAS `.githooks/pre-push` but an old pre-guard version (no `main-push-guard.sh` call) is counted OK and runs an unguarded hook; `--check` cannot tell. Mention in the runbook, or later grep for `main-push-guard` in the hook.
3. Cursor wording (above), and no handling for a multi-valued shared `core.hooksPath`.

## Other
- Merge not performed. Worktree `claude-w677-review` removed after this push.
