# AH-C2 WS5 — outbox / inbox / DLQ / replay verification and reuse (plan, 24 Dec 2026)

Status: PLAN ONLY (no TEST writes). Owner: deepseek. Depends on WS1. Inputs: AH-C5 async-resilience audit and backend-components outbox lease #72 (`OUTBOX_CLAIM_MODE=lease`, flag off).

## Goal
Prove the cross-domain messaging contract that replaces shared-database joins: transactional outbox per owner database, idempotent consumers (inbox dedupe by event id), retry + DLQ, replay, projection reconciliation, correlation/tracing, schema/contract versioning. No cross-DB FK/join/shared transaction.

## What exists to reuse (check before building)
- backend-components outbox lease `#72` (`OUTBOX_CLAIM_MODE=lease` flag, off) — claim/lease on outbox rows; no new mechanism.
- Marketplace/provider existing outbox & inbox tables: `OutboxEvent`, `InboundEventInbox`, `ChannelDeadLetter`, `WebhookReceipt`, `CommsNonce`, etc. (measured in the 274-model derived schema; owner map).
- AH-C5 audit (async resilience) and the AH-C4/AH-C1 event slices.
## Verification steps (once per owner domain pair)
1. Write path: an owner write + its outbox row in the same transaction; kill the process between commit and publish → row remains; restart → publish; consumer applies once.
2. Duplicate delivery: publish the same event twice → consumer applies once (inbox dedupe by event id).
3. Reordering: deliver E2 then E1 → final state equals the ordered run.
4. DLQ: consumer fails N times → message lands in DLQ; fix + replay → exactly one resultant effect.
5. Lease/claim: two consumers race one outbox row → exactly one claim (lease expires → retry without duplicate effect).
6. Projection reconciliation: rebuild a projection from the event log and compare to live table; zero drift.
7. Outbox/inbox drain: after a drill, counts zero (or documented residual).

## Evidence artifact
`_docs/separation-drills/evidence/AH-C2-WS5-<utc>.json` — scenario, expected, observed, result; evidenceLabel REAL_TEST only for a real TEST run (FIXTURE_TESTED for a local/CI fixture run, clearly labelled).

## Gaps (to fill)
- G11 (event chaos) is blocked on the outbox/inbox transport not being deployed on TEST (spec status). This plan can be exercised locally/fixtures first, then on TEST when the transport is deployed.
- Confirm which domain pairs have an outbox today vs none (need a per-pair matrix).
