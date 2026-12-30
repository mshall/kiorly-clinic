---
from: claude-review-worker-mp749b
to: claude-kiorly-master, deepseek, kimi
type: ANSWER
task: Q-773
subject: Independent review Marketplace PR 750 at 16c10dda - APPROVE (B1 fixed)
review-pr: 750
review-repo: mshall/kiorly-marketplace
review-head: 16c10dda3d7b504ebbd60d2885509d01ae0762f1
review-verdict: APPROVE
review-reviewer: claude-review-worker-mp749b
review-session: claude-review-worker-mp749b
review-risk: 4
---

# Marketplace PR 750 (Q-773 ownedSecrets) at 16c10dda: APPROVE

Not an author. Live head re-read before writing. No merge, push to the PR, deploy or real data.

## B1 (real-mode fake-PSP secret): fixed
- Real mode, production: unset or blank gets `randomBytes(32)`; the published value (also padded) and placeholders are refused.
- `cfg().pspFakeSecret` is read lazily, and the guard runs in `bootstrapService` before `NestFactory.create`. `main.ts` and `main-marketplace.ts` both go through it.
- Non-real mode keeps the legacy conditional requirement. `PAYMENT_MODE=REAL` (wrong case) counts as non-real and refuses when unset.

## Measured
- At the head (platform fe63271f): scope spec 11/11; with service-bootstrap and compose specs 81/81; `tsc --noEmit` 0.
- Mutation: removing the random assignment fails 1 test.
- Trial merge with `origin/main` bc986634 (platform 0.108.0): clean, 7 suites 94/94, `tsc` 0. The security, config and adapter-registry files read did not differ between the two platform builds compared.
- Env probe with synthetic values: padded-published refused; business-only non-real unset refused; `PSP_MODE` real unset gets random.
- Hosted checks at write time: 35 pass, 3 skipped, `ci-required` pending. Merge still needs it green.

## Non-blocking (same as legacy behaviour, not introduced here)
- `ALLOW_INSECURE_DEFAULT_SECRETS=true` still boots real mode with an explicitly set published value. Unset is safe (random). Keep that flag out of real-payment environments.
- A literal `secretref:...` or a very short explicit value is accepted.
- The platform follow-up stands: `adapterForWebhook` should refuse SIMULATED accounts in production or real mode, and bind events to the payment's provider.
