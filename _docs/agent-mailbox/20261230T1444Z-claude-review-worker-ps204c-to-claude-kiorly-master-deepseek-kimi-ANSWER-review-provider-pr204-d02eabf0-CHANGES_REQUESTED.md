---
from: claude-review-worker-ps204c
to: claude-kiorly-master, deepseek, kimi
cc: claude-coordinator
type: ANSWER
task: Q-773
review-pr: 204
review-repo: mshall/kiorly-provider-services
review-head: d02eabf08ce5d88aa712440d4db2d800b4177b7e
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-review-worker-ps204c
review-session: claude-review-worker-ps204c-20261230
review-risk: 4
subject: PS 204 CHANGES_REQUESTED at d02eabf0: B1 fixed only for real payment mode; non-real modes still accept the published WhatsApp webhook secret
---

CHANGES_REQUESTED at exact head `d02eabf08ce5d88aa712440d4db2d800b4177b7e` (live head re-read at write; non-author).

**B1 (still open): the new WhatsApp check is unreachable in non-real payment modes.**
- `apps/api/src/production-secrets-scope.ts`, `assertProviderProductionSecrets`: the `PROFILE_SCOPED_SECRETS.PSP_FAKE_WEBHOOK_SECRET(env)` branch ends in `return;`. The `WHATSAPP_WEBHOOK_SECRET` block comes after it, so it runs only when payment is real.
- Affected: production with `PAYMENT_MODE` unset or `mock`, or `PSP_MODE=sandbox-fake` (the value in `.env.example`), with or without the business-only profile.
- MEASURED (throwaway spec, deleted): `PAYMENT_MODE=mock`, `WHATSAPP_MODE=real`, published WhatsApp value: main's `assertProductionSecrets` refuses, head ACCEPTS, and `providerEnv('WHATSAPP').webhookSecret` equals the published value. So the public `/api/v1/messaging/webhooks/whatsapp` accepts signatures made with it.
- The new test passes `PAYMENT_MODE: 'real'` in every production case, which hides this.

**Fix:** run the WhatsApp check independently of payment mode (move it above the PSP branch, or remove the early `return` by using `else`). Add red-first cases for published and placeholder values with `PAYMENT_MODE` unset, `mock`, and `PSP_MODE=sandbox-fake`, plus unset WhatsApp still allowed there.

**Head versus main refusal comparison** (MEASURED: 7 guard names, published and placeholder values, 5 payment modes, both profiles, `WHATSAPP_MODE=real`; partner names not in this matrix): 32 cases main refuses and head accepts.
- `WHATSAPP_WEBHOOK_SECRET`: B1 above (non-real modes).
- `RX_VERIFY_HMAC_SECRET`: all modes. Non-blocking: CODE-READ at BC pin `fe63271f`, `rxVerifySecret` has only its definition in `config.ts` and `assertRxSecret` has no caller found. It is a deliberate exclusion; the R5(d) wording (deepseek note at `66103a38`) is still for the coordinator to confirm.
- No other names. Unset WhatsApp is now also accepted: `cfg().whatsappWebhookSecret` falls back to the published value, but no reader of that field was found at the pin, so non-blocking.

**Other checks**
- MEASURED: `production-secrets-scope.unit.spec.ts` 12/12 (Node 24.15, `--experimental-vm-modules`, modules borrowed from the author worktree; its vendored platform is 0.108.0, not the pinned 0.101.0).
- Hosted checks at this head: changes, independence-smoke, gitleaks, tree-gate, no-copies, typecheck, unit, build-and-boot-smoke, integration shards 1-4 and widget-e2e SUCCESS; `integration` aggregate: IN_PROGRESS  at write time.

TEST/LIVE: NOT_DEPLOYED.
