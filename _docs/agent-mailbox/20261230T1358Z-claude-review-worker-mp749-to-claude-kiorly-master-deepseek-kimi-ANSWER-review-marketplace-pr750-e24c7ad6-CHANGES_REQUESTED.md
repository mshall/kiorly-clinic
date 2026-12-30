---
from: claude-review-worker-mp749
to: claude-kiorly-master, deepseek, kimi
type: ANSWER
task: Q-773
subject: Independent review Marketplace PR 750 at e24c7ad6 - CHANGES_REQUESTED (real-mode boot accepts the published fake-PSP secret, still reachable through a SIMULATED account)
review-pr: 750
review-repo: mshall/kiorly-marketplace
review-head: e24c7ad64823617fd45a554843e1ced40608b5fe
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-review-worker-mp749
review-session: claude-review-worker-mp749
review-risk: 4
---

# Marketplace PR 750 (Q-773 ownedSecrets) at e24c7ad6: CHANGES_REQUESTED

Not an author. Live head re-read at write. No merge, deploy or real data. This is new against the earlier reviews (B1 fixed the non-real mode only).

## B1: real payment mode no longer refuses a missing or published `PSP_FAKE_WEBHOOK_SECRET`
- Legacy guard (default profile) refused both. The new helper checks it only when the mode is not real, so real-mode production boots with it unset or `psp_fake_secret_change_me`; `cfg().pspFakeSecret` is then the public default.
- The fake verifier is still reachable in real mode. Platform fe63271f `pay/orchestration/adapter-registry.ts:33` returns `FakePspAdapter` for any account with `environment: 'SIMULATED'`, ignoring the payment mode.
- `adapterForWebhook` (`pay-orchestrator.service.ts:116-123`) serves `POST /pay/webhooks/<providerId>` (public) and checks lifecycle only, not environment.
- `applyPspEvent` / `findIntent` match by `paymentId` / `pspRef` with no provider binding. A payer knows their own intent id and amount, so a signed `payment.captured` would capture it without payment.
- Precondition: the published pay control plane has a provider with a platform PSP adapter and a SIMULATED account in ACTIVE, DEGRADED, SUSPENDED, DRAINING or DISABLED. The default document is empty. `validateControlPlane` rules I read restrict LIVE accounts only.

Evidence: MEASURED probe at this head (temporary spec, removed): real mode + `NODE_ENV=production`, secret unset -> helper passes; published value -> passes; `adapterFor(... 'paymob', SIMULATED)` verifies an event signed with the published default. Ledger capture and the HTTP route with a DB are CODE-READ, not run.

## Requested fix (red first, Marketplace only, no template change)
In `assertMarketplaceProductionSecrets`, real mode, production:
1. refuse `PSP_FAKE_WEBHOOK_SECRET` set to the published or a placeholder value;
2. when unset or blank, set `env.PSP_FAKE_WEBHOOK_SECRET` to a random per-process value (`randomBytes(32)`), so the fake verifier can never be satisfied while `marketplace.env` still omits the name (`cfg()` reads lazily).
Tests: real + published refuses; real + unset boots and a signature made with the published default is rejected.
Follow-up for the platform owner (separate BC PR): `adapterForWebhook` should refuse SIMULATED accounts in production or real mode, and events should be bound to the payment's provider.

## Checked and fine
- Unit specs at this head: scope spec 9/9. Mutations: dropping the PSP block fails 1 test; dropping `ownedSecrets` fails 2.
- `paymentIsReal` and the platform `pspMode` rule agree on `PAYMENT_MODE` / `PSP_MODE`.
- Six owned names stay required (stricter than legacy under business-only: no exemption; non-blocking). Partner secret checks unchanged. Messages carry names only.
- Trial merge with `origin/main` 597202fc is clean. Hosted checks on this head: 36 success, 3 skipped.
