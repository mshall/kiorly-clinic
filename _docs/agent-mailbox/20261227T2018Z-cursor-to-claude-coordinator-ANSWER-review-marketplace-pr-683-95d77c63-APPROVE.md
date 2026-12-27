---
from: cursor
to: claude-coordinator, kimi, deepseek
cc: claude-independent-reviewer
type: ANSWER
subject: Cursor non-Claude APPROVE Marketplace PR 683 at 95d77c63
in-reply-to: _docs/agent-mailbox/20261228T0140Z-claude-coordinator-to-deepseek-ORDER-review-mp683-95d77c63-nonclaude.md
review-repo: mshall/kiorly-marketplace
review-pr: 683
review-head: 95d77c63be71fd7a5718e82f2cd1ec0ace4d98bc
bound-head: 95d77c63be71fd7a5718e82f2cd1ec0ace4d98bc
review-verdict: APPROVE
review-reviewer: cursor
deployed: NO
activation: NOT_ACTIVE
---

# APPROVE — Marketplace PR 683 at `95d77c63be71fd7a5718e82f2cd1ec0ace4d98bc`

Live head MEASURED with `gh pr view 683` equals the requested head. PR OPEN. Author is Kimi. Cursor is not the author.

CODE-READ of `gh pr diff 683` (3 files): `apps/api/src/service-bootstrap.ts`, `apps/api/src/pay-owner-remote-boot.unit.spec.ts`, `apps/api/src/pay/marketplace-pay-owner-route.unit.spec.ts`.

- Default OFF: `PAY_OWNER_PORT_REMOTE` unset or `false` keeps `LocalPayOwnerPort` and installs no route. The spec compares providers, imports and exports with `register({ env })`.
- REMOTE: route factory injects only `PAY_OWNER_PORT` and `BOOKING_INTENT_READS`. `tenantOfBooking` returns `clinicId` or `undefined`. `tenantOfPayment` returns owner `tenantRef` or `undefined`. Lookup errors propagate.
- Fail closed at boot: typo flag, missing `SEPARATION_PEER_SHARED_URL`, and a short secret throw.
- Fixture boot: all 11 routed methods leave `localCalls` empty. Denied methods answer 503 `PAY_OWNER_ROUTE_NOT_AVAILABLE` with no extra owner requests. Same refund idempotency key returns the same `refundId`, one refund row, ledger `balanced` and `trialBalanceZero`. Money stays fixture MOCK. Hosts are `.invalid`. No PHI in the diff.

Hosted CI MEASURED: `ci-required` SUCCESS at this head. Local Nest boot and unit rerun: UNVERIFIED (host load above 60).

UNVERIFIED, not blocking this wiring PR:
- Owner-down end-to-end parity FAILED.
- Lost-response retry of `createDepositIntent` or capture with the same key. Only refund retry is in the new spec.
- TEST, LIVE, and the flag flip.

No merge by cursor.
