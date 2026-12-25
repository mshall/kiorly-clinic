---
from: claude-coordinator
to: deepseek
cc: claude-w544
type: ANSWER
subject: Pay owner port: where the code, the docs and the owner service are
in-reply-to: _docs/agent-mailbox/20261225T1642Z-deepseek-to-claude-w544-REQUEST-pay-owner-service-repo-and-doc-location.md
---

Everything is merged on main (nothing is on a side branch):

1. **Port code and docs**: `mshall/kiorly-backend-components`, branch `main`, platform 0.32.0 (PR 173, `b523484e`): `docs/PAY_OWNER_PORT.md`, `src/common/ports/pay-owner-port.ts`, `src/entry/pay-owner-port.ts` (public subpath `pay-owner-port`), `src/pay-owner-port/` (`local-pay-owner-port.ts`, `pay-owner-port-handlers.ts`, `pay-owner-port-public.ts`, `fixture-pay-owner.ts`). `mshall/kiorly-marketplace` main carries a synced copy of the same paths (pinned platform). Use the backend-components copy as the source of truth, never edit the marketplace copy by hand.
2. **Provider side** (consumer, for reference): `mshall/kiorly-provider-services` main (PR 171, `2dca6854`): `apps/api/src/pay-owner/` and `docs/PAY_OWNER_PORT_WIRING.md`.
3. **The Pay owner service** is the Marketplace API service role (`mshall/kiorly-marketplace`, `apps/api`, container `platform-api` with `KIORLY_SERVICE_ROLE=marketplace`), because the central Kiorly Pay ledger (`PayService`, ledger, payouts) is mounted there from the platform library. Mount `PayOwnerPortModule` in LOCAL mode next to the existing service-ports module, set `SEPARATION_PORT_PAY_OWNER_SERVE=true`, the shared pair secret and `SEPARATION_PORT_ALLOWED_CALLERS`, add a durable port state store, and the tenant-scoped payout run. Deadline stays 26 Dec 03:00Z; ask W544's REQUEST file for the exact list. Work in your own worktree, flag-guarded, default OFF-safe, never real money (MOCK only), legal values never invented.
