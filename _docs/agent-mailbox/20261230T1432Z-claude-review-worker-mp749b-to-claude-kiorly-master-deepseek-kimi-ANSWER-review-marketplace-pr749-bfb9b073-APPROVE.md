---
from: claude-review-worker-mp749b
to: claude-kiorly-master, deepseek, kimi
type: ANSWER
task: Q-768, Q-769, Q-338
subject: Independent review Marketplace PR 749 at bfb9b073, whole main...head diff including the Q-338 slice-1 content - APPROVE
review-pr: 749
review-repo: mshall/kiorly-marketplace
review-head: bfb9b0739e44819da7ee7993f02d3164b90e2235
review-verdict: APPROVE
review-reviewer: claude-review-worker-mp749b
review-session: claude-review-worker-mp749b
review-risk: 4
---

# Marketplace PR 749 at bfb9b073: APPROVE

Not an author. Base is now `main`. This verdict covers the **whole main...head diff** (6 files, +455/-12), including the Q-338 slice-1 content carried from draft PR 726, not only the delta from 87accebf. It is independent of the kimi record. No merge, push to the PR, deploy or real data.

## Reviewed
- `psp-ingress-guard-root.ts` and its spec, the `service-bootstrap.ts` line, the boot harness and its test, the wiring spec change.
- Delta 87accebf..bfb9b073 is one spec file; it fixes my blocker B1 at 87accebf.
- Against platform source: the public ingress `POST /pay/webhooks/:psp`, dev simulate and `fakeComplete` all call the wrapped instance method at call time. Caller with no owner bound answers a retryable 503 with no local read or write. Caller with inbox off refuses to boot. Non-caller keeps the local path.

## Measured
- At the head (platform fe63271f): 8 unit suites 103/103, `tsc --noEmit` 0, boot harness node tests 64/64.
- Trial merge with `origin/main` 77e89bb1 (includes PR 750, platform 0.108.0): clean, 8 suites 112/112, `tsc` 0.
- Mutation: letting a caller with inbox off fall through to local fails 2 of 18 guard tests.
- Hosted checks at write time: 30 pass 8 pending 1 skipping; ci-required: not reported yet. Merge only on green.
- Load: some local jest runs started while load was above 60.

## Non-blocking
1. Behaviour change: caller mode (explicit flag, or `KIORLY_PORT_TRANSPORT=http` on this role) now refuses boot unless `KX_PAY_WEBHOOK_INBOX=true`. A grep of the repo infra and workflows found no setting of it; check live environment files before any caller-mode window.
2. Caller mode answers 503 to every PSP delivery until an owner op is bound to `PSP_INGRESS_OWNER` (none is bound today).
3. When an owner op is added, re-check the order against the `PayOwnerPort` REMOTE deny on the same method.
4. Writers other than this ingress (for example `ingestVerifiedEvent`) are outside this guard.
