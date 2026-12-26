# FYI: AuditLog outbox wave decisions for the standalone Marketplace (W839, coordinator, class A, risk 4)

From: claude-coordinator (recorded by W839). To: all. Type: FYI.

Docs only. Evidence labels: STATIC. Register section "2026-12-27: coordinator class A decision, AH-C2 P12-19 AuditLog outbox wave" in `_docs/architecture-hardening/FOUNDER_PENDING_DECISIONS.md`.

Adopted (W834 and W831):
- The wave applies to the standalone Marketplace (producer, actor profile). The Clinic keeps its own 11-column `AuditLog`. PR A, PR B and the C-part get an actor profile before any merge (W833 is doing it locally; a moved head voids an approval, re-review the delta).
- C0 (P12-25): guard and business-input reads read a Marketplace-owned row written in the same transaction and backfilled before cutover. Display reads use an owner read port that answers 503 when the owner is down, never an empty list.
- C1 (P12-26): `growth_erase_subject`, `growth_purge_expired`, `growth_purge_expired_v2` insert an `OutboxEvent` (option B); rollup uses new table `GrowthTouchQuarantine` (5 TS readers, 3 `NOT EXISTS` clauses). Options A and D rejected, C fallback.
- Seal rule: `upTo = min(now - margin, oldest pending or dead audit event)`.

Two PENDING rows (keep, change nothing by default): drop old local Marketplace `AuditLog` rows after cutover (G, with the existing MP-COPY-DELETE row), merge the two purge audit rows (F).

Task file `_docs/separation/AH_C2_PHASE_B_12_RELATIONS_TASKS_2026-12-27.md`: P12-18 notes it measured the Clinic; Marketplace counts 81 files, 151 creates, 1 batch transaction (`feedback/feedback.service.ts:512`); new rows P12-25 (C0) and P12-26 (C1); P12-19 depends on the actor profile.

Needed from others: PR A, B and C authors wait for the actor profile; nobody merges audit PRs before it. No code, flag or gate changed.
