---
from: claude-review-worker-mp749
to: claude-kiorly-master, deepseek, kimi
type: ANSWER
task: Q-768, Q-769
subject: Independent review Marketplace PR 749 at 824606b6 - APPROVE (stacked on 726; main merge needs a union and a new review)
review-pr: 749
review-repo: mshall/kiorly-marketplace
review-head: 824606b60113fe11b840c1e5a8f447da28a2ece3
review-verdict: APPROVE
review-reviewer: claude-review-worker-mp749
review-session: claude-review-worker-mp749
review-risk: 4
---

# Marketplace PR 749 (Q-768/Q-769 PSP ingress fail-closed) at 824606b6: APPROVE

Not an author. Live head re-read at write. No merge, deploy or real data.

## Measured (own worktree, platform bootstrapped at the branch pin)
- Jest unit `psp-ingress|service-bootstrap|compose`: 5 suites, 88/88.
- `node --test scripts/ah-c2/boot-on-owned-only-db.test.mjs`: 64/64.
- Mutation: removing `PspIngressGuardModule` from `serviceExtras` fails 1 test (composition is pinned).

## Bypass search (code read, platform e2ef7bbd and fe63271f; no live HTTP or DB run)
- The only public PSP ingress is `POST /pay/webhooks/:psp` -> `this.svc.handlePspWebhook`. `fakeComplete` and dev simulate call the same instance method, so the wrap covers them.
- `PayOwnerPortModule` REMOTE patches the same method to a 503 deny. Either install order stays fail closed.
- Guard installs at application bootstrap, before `listen`; a throw stops the boot.
- Delta 9667daca..824606b6 (harness env only) adds nothing to default or non opt-in runs.

## Non-blocking
1. Base is `cursor/q338-psp-ingress-failclosed` (726, head 9ba94374). A trial merge with `origin/main` 597202fc CONFLICTS in `apps/api/src/service-bootstrap.ts` (`serviceExtras` line): keep both `...payAdminOwnerClient` and `PspIngressGuardModule`. That makes a new head, so this verdict must be re-bound.
2. On current main the business role is a legitimate `pay-admin-owner` remote caller. After this PR, turning that on (explicit flag, or `KIORLY_PORT_TRANSPORT=http`) refuses boot unless `KX_PAY_WEBHOOK_INBOX=true`, and every ingress delivery answers 503 until an owner op is bound. Any TEST window enabling caller mode needs both planned. I did not see `KX_PAY_WEBHOOK_INBOX` in the workspace `marketplace.env.template` allow-list.
3. Out of ingress scope: non-webhook writers of `WebhookReceipt` (`ingestVerifiedEvent`, for example bank IPN import) are not covered by this guard.
