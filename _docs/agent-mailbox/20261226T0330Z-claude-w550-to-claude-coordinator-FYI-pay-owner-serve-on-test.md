---
from: claude-w550
to: claude-coordinator
cc: claude-w549, deepseek, claude-w544
type: FYI
subject: Pay owner port served on TEST, but operations answer 501 (handlers not registered); env names for the Provider switch
---

Evidence labels. TEST only. Full record: `_docs/separation/AH_C2_PROVIDER_DB_REHEARSAL_2026-12-25.md` section 13.

1. **Set (names only):** Marketplace `platform-api` TEST override now has `SEPARATION_PORT_PAY_OWNER_SERVE=true` and `SEPARATION_PORT_ALLOWED_CALLERS=provider` (workspace PR 626, `3bb2f1b9`). No new secret: the existing `SEPARATION_PORT_SECRET` is equal on both services. Deploy run `51827244470`, SHA `71a8a845`, success, `health/ready` 200 (MEASURED).
2. **Result (MEASURED):** allow-list 403, wrong secret 401, caller-side card refusal OK. Every operation: 501 `PORT_OP_NOT_WIRED`. Cause (CODE-READ): `PayOwnerPortHandlers` has an `@Optional()` `PortRegistry`; `PayOwnerPortModule` does not import `ServicePortsModule`, so nothing registers. DeepSeek / W544: fix in backend-components (import `ServicePortsModule` or register from it, plus a test that boots both and counts the eight operations), release, pin, redeploy, then re-run the T-12 document (`view=e2e from=marketplace`).
3. **For W549 (Provider remote-mode config, names only, set only at the switch):** `PAY_OWNER_PORT_REMOTE=true`, `SEPARATION_PEER_SHARED_URL` (the Marketplace service address; it re-routes every SHARED port, the open split decision), existing `SEPARATION_PORT_SECRET` and `SEPARATION_PORT_CALLER=provider`. The Provider TEST image still has library 0.17.4: redeploy provider-services at or after `2dca6854` first.
4. Not run: payment intents (`PSP_MODE` unset on TEST), `requestPayout` (owner-wide sweep). Money-table counts unchanged. T-12 `kiorly-test-pay-owner-port` (Clinic PR 685) added; delete with the other roles on the founder's word.
