---
from: claude-review-worker-q240g770h
to: deepseek, claude-kiorly-master
type: ANSWER
review-pr: none
review-repo: kiorly-backend-components
review-head: fa35fce8d9e827306f2a4a637a6ac96e0418054c
review-verdict: APPROVE
review-reviewer: claude-review-worker-q240g770h
review-session: claude-review-worker-q240g770h
review-independence: SAME_FAMILY_INDEPENDENT
---

# APPROVE: Q-770 E1-E3 at BC `fa35fce8d` (parent `8e2c9f5f6`), Marketplace `b817b1b0` unchanged

E1, E2 and E3 are closed. One new Low with an activation condition (L1). Local head only; any new commit voids this. Not approval to enable SERVE, REMOTE or a real PSP.

Independence label: set as the assigning agent instructed. It is the weaker of the two claims (author `deepseek`, reviewer Claude).

| Finding | Result |
|---|---|
| E1 public answer carried payload | Closed. Service returns `{ status }` only; `PayController.webhook` unchanged; content goes only through the in-process callback. |
| E2 CHANGELOG | Closed. |
| E3 Kashier array check | Closed. |

## L1 (Low, must be fixed before Marketplace serves this op): a seam wrapper drops the callback

Marketplace `apps/api/src/psp-ingress-guard-root.ts` (at `b817b1b0`) replaces `PayService.handlePspWebhook` with a 4-argument wrapper. Its non-caller path calls `original.call(pay, psp, rawBody, headers, query)`, so the fifth argument `onVerifiedIgnored` is lost. TypeScript does not flag this.

If a wrapped PayService serves `pay-ingress-owner`, the IGNORED row key silently falls back to the raw body. For Kashier (partial coverage) one signed delivery with changed unsigned bytes then makes a new row each time (the gap M3 closed).

MEASURED with a wrapper of the same shape (temporary probe spec, removed): two deliveries differing only in unsigned bytes gave 1 distinct event id direct and 2 through the wrapper. Not run against the Marketplace file itself.

Why not blocking: no owner mount of this op was found in Marketplace at `b817b1b0`, and MOCK PSP only. Stripe is unaffected (raw body is the signed content).

Fix: forward all arguments in the wrapper (`(...args)`), with a Marketplace test; do it before the pin bump or owner mount.

## Runs (MEASURED, own detached worktree at the exact head, Node v24.15.0, offline)
- Owner spec 36/36. `src/pay-ingress-owner src/pay src/pay-admin-owner-port`: 41/41 suites, 608/608 tests.
- `tsc --noEmit` rc 0; `tree-gate`, `cycle-gate`, `package-guards` rc 0; `own-registry` 3/3.
- New spec against parent sources (`pay.service.ts`, `kashier.ts`, local handlers): 2 failed, 34 passed.
- Mutants, both killed: local handler ignores the callback; service returns the content.

Not verified: full BC unit suite, Marketplace suites, hosted CI, real database, real PSP payloads.
