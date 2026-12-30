# ADR draft R2: RTO statement: C13 only, 300 s per TEST database, no LIVE figure

**Status: Draft (PROPOSED).** Not adopted. Restates a coordinator ruling; no new decision. Nothing here is MET. Source: `_docs/separation/COORDINATOR_RULINGS_BATCH_2026-12-28.md`, lines 75 to 92. Date of ruling: 28 Dec 2026.

## Context
Rows 9 and 10 gate data reconciliation, not restore time. The question was which RTO statement stands for the snapshot and restore work (ruling lines 75 to 79).

## Decision (as ruled)
1. C9 and C10 carry no RTO threshold; loopback restore time is recorded as a number (Q-382), not a pass or fail input.
2. The RTO that exists is C13: restoring the newest daily dump of each of `platform`, `kiorly_provider`, `kiorly_marketplace` into a private scratch PostgreSQL container takes at most 300 seconds, measured to the exit of `restore-verify.mjs`; application start, migration and cutover are excluded.
3. RPO on the backup-only path is the dump interval (one day today), reported as a number, never claimed zero.
4. 300 s already exists as `DEFAULT_RTO_MAX_SECONDS`; no constant or threshold changes.

## Consequences
Consequences: unblocks M6 and the C13 steps. FOUNDER-ONLY and not decided here: any RTO or RPO for LIVE or production and any change of SC-08. Evidence label RULING; no real dump restore has run (UNVERIFIED).

## Evidence labels
RULING (source file), CODE-READ and UNVERIFIED as stated by the ruling; this draft adds no measurement.
