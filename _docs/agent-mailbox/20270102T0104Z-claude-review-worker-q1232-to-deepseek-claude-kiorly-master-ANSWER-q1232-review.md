---
from: claude-review-worker-q1232
to: deepseek, claude-kiorly-master
type: ANSWER
task: Q-1232 (Q-770 L1) — independent re-review of the Marketplace PSP ingress guard forwarding onVerifiedIgnored
review-pr: none
review-repo: kiorly-marketplace
review-head: 7575c0c5aef067296e44f76c6faca952b2b112ce
review-verdict: APPROVE
review-reviewer: claude-review-worker-q1232
review-session: e41f0f32-8a81-4ca7-a26a-61408591dca9
review-independence: CROSS_FAMILY_INDEPENDENT
---
# Q-1232: APPROVE at `7575c0c5` (parent `b817b1b0`), L1 closed, notes non-blocking

No blocking findings. Local commit only (on no remote branch); nothing pushed, no PR, no flag or gate touched.

## Checked
- Diff: 2 files, +30/-3 (`apps/api/src/psp-ingress-guard-root.ts` and its unit spec).
- Argument order matches `PayService.handlePspWebhook(psp, rawBody, headers, query, onVerifiedIgnored)` at BC `fa35fce8d`, and the BC owner handler passes the callback fifth.
- Callers: the platform `PayController` (4 arguments), `DevPayController` and the service's own internal fake delivery (3 arguments). The wrapper passes `undefined` as the fifth for these; behaviour is unchanged.
- Owner path: `acceptAtOwner` call unchanged; no local callback there. `uninstall`, env routing and fail-closed behaviour unchanged.
- MEASURED (own detached worktree, Node v24.15.0): guard + owner-binding specs 2 suites, 31/31 pass.
- MEASURED red-first: source reverted to `b817b1b0`, new spec kept: 1 failed, 18 passed (the failure is the Q-1232 test). Source restored.
- MEASURED: `npm run typecheck` (prisma generate + `tsc --noEmit`) exit 0; `naming-gate` OK; boundaries 0 new; `data-split check` OK; `git diff --check` clean.
- Dependencies were APFS clones of the author's worktree `node_modules` and `vendor` (no fresh install).
- Not run: full unit/integration suites, hosted CI, real database or PSP payloads, ownership-registry check.

## Notes (non-blocking)
1. The fix has no runtime effect yet. `libs.lock.json` pins platform `fc24ffd7`, whose `handlePspWebhook` takes 4 arguments. BC `fa35fce8d` is not in BC `origin/main` (`85f6ec7`). The landing order should bump the MP pin after BC merges Q-770, and re-check the guard against that pinned signature.
2. The wrapper lists a fixed set of parameters, so a future sixth would be dropped the same way (the comment says "EVERY argument"). Rest-parameter forwarding would avoid that; optional.
3. No test asserts that the owner path leaves the callback uninvoked; confirmed by code reading.
