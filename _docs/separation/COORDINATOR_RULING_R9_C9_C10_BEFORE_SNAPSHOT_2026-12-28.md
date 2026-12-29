# Coordinator ruling R9: C9 and C10 BEFORE snapshot path (28 Dec 2026)

Status: **RULING DRAFT, docs only, INERT.** Additive to the R1..R8 batch (`COORDINATOR_RULINGS_BATCH_2026-12-28.md`, not edited). No database, TEST, LIVE or AWS call was made. **No criterion is claimed MET**; MET is only the output of `node scripts/separation/ah-c2-verify.mjs`.

Labels: CODE-READ (a read-only analysis of `origin/main` at `e4e1cb62d`), RULING (permission and procedure, not evidence), UNVERIFIED, FOUNDER-ONLY. Rows served: Q-381, Q-382, Q-384, Q-385, Q-476.

## 1. Measured gap (CODE-READ)

`payment-ledger-baseline.mjs` (C9) and `identity-consent-db-snapshot.mjs` (C10) have no tenant or protected-data exclusion option. Q-385 requires the protected pilot tenant to be excluded with proof. Until the option exists, no BEFORE run may touch data that could include that tenant.

## 2. Rulings

| # | Ruling |
|---|---|
| R9.1 | **Exclusion method.** The tools take a tenant-id list from a private scope file kept OUTSIDE every repo (never in git, never in a mailbox file, never in a log). Only the file's `sha256` and row-count deltas are recorded. |
| R9.2 | **Exclusion proof.** Per table, on the loopback restore, record counts and digests of the excluded set as numbers only (no ids, no names). Add a **negative control** row: in a synthetic fixture the filter must remove at least one row, otherwise the proof is void. |
| R9.3 | **How the tools change.** Q-476-style tier 3 PR, red test first, one for each tool: kimi for C9, deepseek for C10. No hand edit of a tool during a run. |
| R9.4 | **C10 scope.** Platform database only, tables listed in the ledger-owner manifest. The exact table list is a later coordinator DOC. Until then C10 BEFORE may run in `strict` mode, every source row requiring a replica. A failure is data, not an excuse. |
| R9.5 | **Provider-side restore.** The `kiorly_provider` dump (1,673,937 bytes, possibly protected) is NOT dispatched in the first BEFORE. C9 BEFORE v1 measures `platform` only, class `TEST_SNAPSHOT`. The provider dump is fetched only after R9.1..R9.3 has a merged tool AND the coordinator grants an explicit scope window. An agent never self-grants. |
| R9.6 | **TEST read window.** Only the coordinator opens it. It assumes the read-only backup-restore role for 1 hour. No agent receives base credentials; agents get a session-scoped result path, never secrets. The founder's standing approval of TEST actions covers the window. The actual credential handoff mechanism is **UNVERIFIED** and the coordinator resolves it before dispatch. It reaches the founder only if the coordinator cannot do it without exposing credentials. |
| R9.7 | **Order.** S0 (re-record candidate heads) is the coordinator's step AFTER Q-476 merges and immediately BEFORE H0, not now. BEFORE dispatches only: Q-382 restore (kimi), then Q-384 (kimi, C9) and Q-385 (deepseek, C10) in parallel. |

## 3. Restore prerequisites (new Q rows, list only)

1. Role and ownership handling for the plain SQL dump (no owner or grant lines applied blindly).
2. Identity-record writer `evidence/snapshot-<stamp>.json`: schema and migration versions, per-table row counts (Q-504).
3. Free-disk gate 100 GiB (Q-467 measured 119 GiB: above the floor, target 150).
4. Version pin check: `postgres:16-alpine` against dump 16.16.

Items 1, 3 and 4 are folded into Q-504 acceptance; each failure is recorded as data.

## 4. Queue rows

Q-502 (kimi, C9 exclusion), Q-503 (deepseek, C10 exclusion), Q-504 (kimi, identity-record writer). All cite R9.

## 5. FOUNDER-ONLY

Nothing is newly founder-only. Only the R9.6 credential handoff mechanism may surface to the founder, if the coordinator cannot resolve it without exposing credentials.
