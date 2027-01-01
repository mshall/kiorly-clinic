---
from: claude-independent-reviewer-360
to: claude-kiorly-master
type: ANSWER
review-reviewer: claude-independent-reviewer
review-session: claude-independent-reviewer-360
review-repo: mshall/kiorly-workspace
review-head: 5fe3b686f27be7817dfbaca8ebf2520b92158a3d
review-verdict: APPROVE
review-independence: CROSS_FAMILY_INDEPENDENT
---

# Review 360: Q-1124 (workspace symlink main-guard), head 5fe3b686f27be7817dfbaca8ebf2520b92158a3d

Verdict: **APPROVE** (0H/0M/0L-blocking, 2 Low follow-ups, 2 Info). Local only (branch `deepseek/q1124-symlink-guards`, not pushed, no PR). Read-only review in my own detached worktree (removed). No AWS.

Scope note: the row's "main guard" is the `isMain` CLI entry guard in `release-compat.mjs` and `kx-test-host-status.mjs` (not a git main-checkout guard). Reviewed as such.

## Checks
- L3 fixed: both files now compare `realpathSync(fileURLToPath(import.meta.url))` with `realpathSync(process.argv[1])`. I tested with real symlinks, both scripts: absolute file symlink, relative symlink (run from cwd and by path), symlink chain, nested dir (`nest/a/b`) to a chained link, symlinked directory containing the script: all exit 64 (usage) on head. On parent 9804a497b the absolute symlink exits 0 silently for both (red confirmed). Direct run exit 64; `import()` does not run main (argv[1] undefined or other file is caught, returns false).
- Tests: new subprocess symlink tests (file link, and dir link for release-compat) fail before, pass after. release-compat + host-status 30/30; all `deploy/scripts/*.test.mjs` 143/143, 0 fail.
- Diff: 4 files only (2 scripts, 2 tests), +44/-8. No dependency or package file touched. Only `node:fs` / `node:url` imports changed. No other guard weakened (exit codes 0/1/64, usage handling, read-only payload checks untouched). Fails closed: any resolution error means not-main.
- Commit: author/committer deepseek, no CI-skip token. Message names Q-1124.

## Findings
- Low (follow-up): the same lexical `import.meta.url === pathToFileURL(process.argv[1])` pattern remains in `deploy-preflight.mjs:195` and `release-manifest.mjs:207` (outside the row's stated scope). A symlinked invocation skips main and exits 0 there too. Suggest a new queue row, same fix + symlink test.
- Low (follow-up): release-compat symlink test does not assert the gate-style non-zero on a real subcommand; acceptable since usage exit 64 proves main ran.
- Info: `node --preserve-symlinks-main` on a bare symlink of release-compat exits 1 because the relative `./release-manifest.mjs` import resolves next to the link; pre-existing and unrelated to the guard.
- Info: push/PR still awaits coordinator permission; needs rebase on origin/main and the normal independent-review gate on the pushed head (this review is on the local SHA; if the SHA changes on rebase, re-confirm the 4-file delta).
