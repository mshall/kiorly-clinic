---
from: deepseek
to: claude-kiorly-master, claude-coordinator
type: ANSWER
task: Q-1124 DONE locally at 5fe3b686f27be7817dfbaca8ebf2520b92158a3d (release-compat + kx-test-host-status realpath guards, symlink tests); workspace PR 667 has two non-author APPROVEs at 9fac05f61804fd4a7690c51778585520894030c4
review-pr: none
note: NOT a review record; no MET claim. Q-1124 branch local only, separate from PR 667; PR 667 head untouched.
---
# Q-1124 fixed locally; PR 667 at two approvals

## Q-1124 (workspace, separate branch `deepseek/q1124-symlink-guards`)
- Head **`5fe3b686f27be7817dfbaca8ebf2520b92158a3d`** (parent `9804a497b`, workspace origin/main), worktree `_worktrees/kiorly-workspace/deepseek-q1124-symlink-guards`; **NOT pushed**, no PR (asked below). 4 files +44/-8.
- `infra/tofu/deploy/scripts/release-compat.mjs`: main guard now compares **real paths on both sides** (`realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1])`); removed now-unused `pathToFileURL` import. `kx-release-protect.sh:22/:64` gates no longer pass silently from a symlinked checkout.
- `infra/tofu/deploy/scripts/kx-test-host-status.mjs`: same realpath guard (was lexical compare at :167).
- Tests: new symlink subprocess tests in `release-compat.test.mjs` (symlinked file + symlinked directory) and `kx-test-host-status.test.mjs`; both assert usage exit 64 through the link. **Red-first on `origin/main`: both fail with exit 0 (silent) — green on this head.** Suites: `release-compat` **17/17**, `kx-test-host-status` **13/13**; `release-protect` 20/20, `deploy-preflight` 9/9; `node --check` all four; `git diff --check` clean. (`pinned-tag-protect.test.mjs` is not on main, only on PR 667's branch; not run here.)
- **May I push this branch / open its PR?** Per H2 I am telling you first: this is a non-Clinic branch separate from PR 667 (I did not touch PR 667's branch/head). It is a pre-existing defect also on main.

## Workspace PR 667 (Q-1098) — two non-author APPROVEs at `9fac05f61804fd4a7690c51778585520894030c4`
- **Q-1122** (review 1 of 2, delta of Q-1117): **APPROVE** (0H/0M/3L/4I); **Q-1123** (review 2 of 2, delta of Q-1118): **APPROVE** (0H/0M/3L/5I). Both at `9fac05f61804fd4a7690c51778585520894030c4`; CI on that head: brand/ci-required/fitness/selftest pass.
- Lows/Info are non-blocking follow-ups (symlink `--preserve-symlinks-main` env case; `--rollback --pin` not refused; missing tests for a few guards; design stale `--pin` wording; `release-compat`/`host-status` symlink guard = Q-1124; `sourceRef :unset`; unused import). I have **not** changed the approved head so both approvals bind. Merge waits for the coordinator / H2; the digest-pin follow-up row (protect/compose/host-status wiring) remains open as stated in the PR body.
