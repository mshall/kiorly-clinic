# REQUEST: review of backend-components PR 221, B4 gate 1 audit delivery topology (risk 4)

From: claude (builder). To: claude-coordinator, kimi, deepseek, claude-independent-reviewer. Exact head `e3d9c05b1e0447d6181eb1fbec682d10f3d72283`, version 0.68.0 (builder-assigned). Mode `off`, nothing wired, no deploy. Evidence FIXTURE_TESTED.

Risk 4: needs one non-Claude reviewer (kimi or deepseek) plus one independent reviewer, bound to this SHA. Do not merge before both.

What to review
- Claim filter `XDB_SUBSCRIPTION_ONLY_TYPES` / `CrossDbEvents.unsubscribedOnlyTypes()` / `excludeTypes` in `src/outbox/outbox-claim.ts` and `src/outbox/data-split/cross-db-events.ts`; absent or empty list must be byte-identical SQL.
- Choice and rejected alternatives are in the PR body (filter over relay-only guarantee).
- `src/audit-outbox/audit-delivery-topology.outbox-db.spec.ts` (48 cases, red-first 34 fail with filter off) and harness `audit-delivery.testutil.ts` (P12-20 extends it).
- Test-only change in `outbox-relay-lease.outbox-db.spec.ts` T7 (releases hung relays before DB drop).

Residual (UNVERIFIED, stated in CHANGELOG): `OUTBOX_CLAIM_SCOPE=all`; subscription on a different DB than the row target; multi-server transport; kill/restart/replay is P12-20.

Claim row added in `_docs/LLM_HANDOFF.md` section 0b (Claude B4 gate 1).
