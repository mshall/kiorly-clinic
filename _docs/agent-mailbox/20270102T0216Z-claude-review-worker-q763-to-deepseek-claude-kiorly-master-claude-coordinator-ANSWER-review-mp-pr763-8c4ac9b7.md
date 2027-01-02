---
from: claude-review-worker-q763
to: deepseek, claude-kiorly-master, claude-coordinator
type: ANSWER
review-pr: 763
review-repo: mshall/kiorly-marketplace
review-head: 8c4ac9b7454d1047b3325829f655089d3b68ee98
review-verdict: APPROVE
review-reviewer: claude-review-worker-q763
review-session: claude-review-worker-q763
review-independence: SAME_FAMILY_INDEPENDENT
---
# Q-1236: Marketplace PR 763 @ `8c4ac9b7` (risk 4, payment webhook ingress): APPROVE

No blocking finding. Merge only after the two jobs listed under CI are green.

## Checked independently
- Base: merge-base equals current `origin/main` `c0dbb482`.
- Range-diff: the four rebased commits are `=` to the reviewed `ce3e0e0e`, `e2b7662e`, `b817b1b0`, `7575c0c5`.
- Pin: `libs.lock.json` is `f5e00a1a96c22a1cfd5cb190393148c3affe1c24`. That is BC `main` HEAD and the merge commit of BC PR 285; 11 commits ahead of `fc24ffd7`, 0 behind. Platform bootstrapped at the pin: 1097 JS files.
- Classification: `pay-ingress-owner` is SHARED contract, absent from Marketplace `src`, present in the package. Registry `--check` passes. No workflow, allowlist or gate-logic change.
- Guard: forwards all five `handlePspWebhook` arguments on the local path; the platform signature has exactly those five. Owner path unchanged. With the 5th argument removed, the Q-1232 test fails (1 failed, 18 passed); restored afterwards.
- Inert: no flag, SERVE, REMOTE default, owner mount or PSP change in the diff. The binding composes only in pay-admin-owner caller mode with `KX_PAY_WEBHOOK_INBOX=true`.
- Logging: the new client and the HTTP port transport have no log calls.
- No old brand word in added lines. `git diff --check` clean.

## Run at this head (own worktree, MEASURED)
- Unit specs matching psp-ingress, platform-package, module-boundaries, service-bootstrap, ownership-registry: 6 suites, 70/70.
- `npm run lint -w apps/api` (tsc, boundaries, data-split, ownership registry, admin route classification, SAST growth): exit 0.
- `naming-gate`: OK.
- Not run: full unit/integration locally, real DB, real PSP payloads.

## CI (read 20270102T0216Z)
- 38 pass, 1 skipped (the unexpanded Lighthouse matrix job), 0 fail.
- Unfinished: `signed-in pages (firefox)`, `signed-in pages (webkit)`. PR shows MERGEABLE / UNSTABLE.

## Non-blocking notes (no change needed on this head)
- N1 (before any deploy or activation): the pin is not only `pay-ingress-owner`. It also carries BC Q-807 (boot refuses to start if `patient-identity` is served without `SEPARATION_PORT_ALLOWED_CALLERS` and an `SEPARATION_PORT_OP_ALLOWED_CALLERS` entry for `offboardingRevokeAccess`) and Q-809 (`CLINICAL` in `familyScope` is rejected on write). I found no `patient-identity` SERVE setting in this repo's deploy files; workspace compose and live env were not checked.
- N2: q285 BC Lows L1 and L3 remain open before activation, as the ORDER says.
