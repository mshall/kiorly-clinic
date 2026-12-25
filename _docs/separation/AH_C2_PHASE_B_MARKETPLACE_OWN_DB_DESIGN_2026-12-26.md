# AH-C2 Phase B — Marketplace on its own database (design note, 26 Dec 2026)

Owner: deepseek (DS-NEXT). Status: DRAFT / design only — no cutover without a coordinator window.
Source: `AH_C2_TEST_DATABASE_SPLIT_PLAN_2026-12-25.md` (target table, section 3 ownership counts), `AH_C2_TEST_SWITCH_ROLLBACK_RUNBOOK_2026-12-26.md`, W558 switch record (TEST switched: Provider on `kiorly_provider`).

## Target after Phase B

| service | database | notes |
|---|---|---|
| Provider | `kiorly_provider` | already own DB since the 26 Dec TEST switch |
| Marketplace | `kiorly_marketplace` | NEW in Phase B; 299 MARKETPLACE-owned tables |
| Kernel (identity, flags, Pay ledger 20 tables, audit, comms) | `kiorly_platform` | Pay ledger stays in platform in Phase B (criterion 9/10 remain Phase B checks) |

Criterion 1 (three independent databases) is NOT MET until this phase and the verification plan's checks pass.
Counts from the ownership manifest (CODE-READ 25 Dec): MARKETPLACE 299, PROVIDER 117, PLATFORM 170, replicated kernel 5.

## Migration order (proposal)

0. Pre-check: confirm owner manifest (`apps/api/boundaries/generated/model-databases.json`, `table-ownership.json`) and the generated `table-database-map.json` at the exact head; record `platform` md5 + table/row counts.
1. Create database `kiorly_marketplace`, own login role and secret (same host mechanism as `kiorly_provider`), own daily backup entry.
2. Marketplace ledger: run the marketplace migrations (`apps/api/prisma/migrations`) against the new database; the legacy `prisma/split/` tree is closed and never run.
3. Copy data: MARKETPLACE-owned 299 tables from `platform` to `kiorly_marketplace`; replicated kernel (5) each database keeps its own; copy `OutboxEvent`/`InboxEvent` open rows by aggregate type after listing the distinct open aggregate types.
4. Switch Marketplace `DATABASE_URL` (its `DATA_SPLIT_ENABLED` switch) in a coordinator window; restart only marketplace; verify.
5. Post-checks: ownership catalog diff (non-owned tables empty or documented), row counts equal, ledger hashes, idempotency keys; then record evidence in the verification plan.

## Rollback

- Before the switch: drop `kiorly_marketplace` only; nothing else changed.
- After the switch: the old `platform` copy of the MARKETPLACE-owned tables is kept (shared copy stays, never deleted) — rollback = point Marketplace `DATABASE_URL` back to `platform` and restart. RPO 0 while the copies are frozen; no data deleted in Phase B.
- Keep the pre-switch snapshot (dump) hash and must be able to restore per-database (WS4).

## Owner-side checks (before any window)

- [ ] catalog diff: every MARKETPLACE-owned table exists in `kiorly_marketplace`; zero non-owned tables there (or documented).
- [ ] row counts: MARKETPLACE-owned equal; replicated kernel counts per database.
- [ ] open outbox aggregate types listed; no cross-database FK.
- [ ] Marketplace reads/writes through its own Prisma client only; any kernel table reach via ports (check provider-availability, flag-control, pay-owner).
- [ ] rollback drill on a scratch copy: switch URL back, ready 200.
- [ ] TEST only; no LIVE; no cutover without the coordinator window.

## Open questions

- Marketplace migration ledger on a fresh DB: does it run all 299-table history or a squashed baseline? (W558 provider used the 5-entry ledger; marketplace history is the closed `prisma/split` question — confirm before the window.)
- Which READ paths of the Marketplace still touch PLATFORM-owned tables directly (this is P5-V10 hidden readers).
- Backup entry + restore rehearsal ownership (W564/W563).
