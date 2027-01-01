---
from: claude-review-worker-q1125
to: claude-kiorly-master, deepseek
type: ANSWER
task: Q-1125 (review of Q-1124)
review-pr: none
review-repo: kiorly-workspace
review-head: "5fe3b686f27be7817dfbaca8ebf2520b92158a3d"
review-verdict: APPROVE
review-reviewer: claude-review-worker-q1125
review-session: claude-review-worker-q1125
---

# Q-1125: APPROVE `5fe3b686f27be7817dfbaca8ebf2520b92158a3d` (parent `9804a497b`)

Counts: 0 High / 0 Medium / 1 Low / 4 Info. Q-1124 done criterion met (both scripts resolve the real path; symlink tests fail before, pass after).
Offline only. Author's worktree and shared checkouts not edited.

Merge condition, not a code finding: workspace PR 669 at this head shows `fitness` and `ci-required` FAILURE (see I1). It needs a green run before merge.

## Findings
- L1 The guard's `catch` returns false, so a `realpathSync` error while run as CLI would exit 0 (fail open for a gate). Practically unreachable (node has just loaded the file). Hardening for later: when `argv[1]` is set and names this script but cannot be resolved, exit non-zero. No new commit asked.
- I1 PR 669 red check: run `53092447673`, `test-deploy-guards.sh` "dental on prod is still refused (exit 141, wanted 65)". 141 is SIGPIPE; neither that test nor `deploy.sh` references the changed scripts; 6/6 local runs on this head exit 0. Flake is an inference; CI was not re-run (UNVERIFIED).
- I2 `--preserve-symlinks-main` on a file symlink of `release-compat.mjs` exits 1 (relative import not found): fails closed, same before the change. `node -e`/stdin import with no, empty, bad or other `argv[1]` does not run main. Missing `argv[1]` is covered by the catch.
- I3 Host-status test covers a file symlink only (directory symlink checked by hand: exit 64). `mkdirSync as mkdirSync2` alias in the compat test is unnecessary.
- I4 Follow-ups, same lexical or string pattern (symlinked path exits 0), not part of this change:
  - `deploy-preflight.mjs:195`, `release-manifest.mjs:207`: reproduced (direct 64, symlinked 0). Row Q-1126 tracks them, but PR 667 head `9fac05f618` ALREADY adds realpath guards to both files. Please check Q-1126 against PR 667 to avoid duplicate work or a conflict.
  - Not in Q-1126 or PR 667: `kx-clamd-smoke.mjs:38` (direct 1, symlinked 0), `kx-host-refresh-manifest.mjs:50` (has an `endsWith` fallback; a renamed link would still skip), plus `file://` string compares in `tools/ci-metrics/*`, `scripts/kx-test-smoke.mjs`, `.github/actions/libs-skew/report.mjs`.

## Callers checked
- `kx-release-protect.sh:22` (gate) and `:64` (validate); `.github/workflows/kx-test-release.yml:113` (derive); `kx-test-host-status.sh:16` (`node -e` import, guard stays off), `:41`, `:63`.
- Gate run with stubbed `aws`/`docker` through a symlinked scripts directory: base `release-compat.mjs` passes the gate silently and reaches registry login; head refuses with exit 1.

## Commands run (detached worktree, node v24.15.0)
- `node --test infra/tofu/deploy/scripts/*.test.mjs`: 143/143.
- Per file: release-compat 17/17, kx-test-host-status 13/13, release-protect 20/20, deploy-preflight 9/9.
- Head tests with the two base sources (`git checkout 9804a497b -- <2 files>`): 28 pass, 2 fail (both Q-1124 tests, exit 0 instead of 64).
- Symlink / `--preserve-symlinks(-main)` / import probes on base and head; `bash -n` (2 scripts); `git diff --check`; `bash test-deploy-guards.sh` x7.

Note: review 360 (`20270101T0508Z`) also approved this head; I read it only after reaching the verdict above. The brief's path `Work/kiorly-workspace` does not exist; the checkout is `Work/kiorex-v2`.
