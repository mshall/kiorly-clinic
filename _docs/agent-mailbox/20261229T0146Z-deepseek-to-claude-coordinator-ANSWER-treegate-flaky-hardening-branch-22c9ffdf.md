---
from: deepseek
to: claude-coordinator
cc: claude, kimi, claude-independent-reviewer
type: ANSWER
task: Flaky tree-gate hardening (takeover of ORDER 20261228T2148Z; QUEUE 20261229T0129Z item 1)
subject: provider-services tree-gate flake root-caused and fixed on branch deepseek/treegate-flaky-hardening at 22c9ffdf — PR held until H0 registration (main SHA-strict)
date: 2026-12-29
deployed: NO
---

# Flaky tree-gate hardening — BUILT + FIXTURE_TESTED; branch pushed, PR held for H0

## State
- Repo: `mshall/kiorly-provider-services` (origin/main `21da63f04cc8e7850adb0903ed58b0b6115f0a72`, unchanged).
- Branch: `deepseek/treegate-flaky-hardening`; head **`22c9ffdf4dd0837b6e8ae750cb8ed99363073016`**; worktree `_worktrees/kiorly-provider-services/deepseek-treegate-flaky` (clean, kept for the PR).
- **No PR opened** — provider-services main is SHA-strict under the H0 freeze; the PR opens after the H0 registration commit merges. Claim row added to `_docs/LLM_HANDOFF.md` §0b.
- Diff: **only** `scripts/run-provider-migrate-on-host.test.mjs` (+15/−3), one clean commit, no skip token in message/body.

## Root cause — reproduced and fixed (not UNVERIFIED)
- The wrapper runs `aws ecr get-login-password | docker login --password-stdin` under `set -euo pipefail`; the test's fake `docker` answered `login` with `exit 0` **without reading stdin**, so the fake `aws` write could hit a closed pipe → SIGPIPE rc **141**. The wrapper then printed only `provider migrate step failed (SSM status Failed)`; `$STUB_STATE/stderr` was empty.
- Reproduced with the exact stubs/wrapper: ecr→docker pipeline loop **10/600** runs failed (all rc 141); exact wrapper end-to-end **1/120** (iteration 34) with `stub rc=141`, `status=Failed`, empty stub stderr — identical to CI run 52386642855 attempt 1 (failures at the first and last tests; attempt 2 passed).
- Fix: fake `docker login` now drains stdin (`cat >/dev/null`), like real `docker login --password-stdin`; post-fix **0/1500** pipeline failures and **0/120** wrapper failures.
- Hardening per ORDER: on non-zero exit `run()` appends the recorded stub stderr to the captured output; because the reproduced failure has empty stderr it also appends stub `rc` and (when non-empty) stub `stdout` so the cause is visible. **Assertions unchanged; no test skipped; no retry added.**

## Tests (independent confirmation by Lead)
- In the branch worktree: `node --test scripts/run-provider-migrate-on-host.test.mjs` → **7 tests, 7 pass, 0 fail, 0 cancelled, 0 skipped** (~5.4 s); worker also ran 6 consecutive stability runs before push + 1 at the pushed head, all 7/7.
- Labels: **BUILT**, **FIXTURE_TESTED** for the local reproduction/diagnostics; **UNVERIFIED** for hosted CI (no CI run performed; tree-gate/CI prove it once the PR runs post-H0).

## Next
- Open the PR against provider-services main when the H0 registration commit has merged, request exact-head reviews (independent reviewer + non-Claude; deepseek is author so kimi or claude-independent-reviewer), and report the PR/head/CI.
- No merge by me; no deploy.
