# ADR draft R2: RTO statement: C13 only, 300 s per TEST database, no LIVE figure

**Status: PROPOSED.** Not adopted. Restates a coordinator ruling; no new decision. Nothing here is MET. Source: `_docs/separation/COORDINATOR_RULINGS_BATCH_2026-12-28.md`, lines 75 to 92. Date of ruling: 28 Dec 2026.

## Context
Rows 9 and 10 gate data reconciliation, not restore time. The question was which RTO statement stands for the snapshot and restore work (ruling lines 75 to 79).

## Decision (as ruled)
1. C9 and C10 carry no RTO threshold; loopback restore time is recorded as a number (Q-382), not a pass or fail input (line 81).
2. The RTO that exists is C13, adopted for the TEST drill: restoring the newest daily-uploaded dump of each of the TEST databases `platform`, `kiorly_provider`, `kiorly_marketplace` into a private scratch PostgreSQL container, measured from the start of the restore to the exit of `restore-verify.mjs`, takes at most 300 seconds per TEST database; application start, migration and cutover are excluded (line 82).
3. RPO on the backup-only path is the dump interval (one day today), reported as a number, never claimed zero. RPO 0 is claimed only for the freeze-and-replay rollback method and only with the measured count (line 83).
4. 300 s already exists as `DEFAULT_RTO_MAX_SECONDS`; accepting it removes the word PROPOSAL from the row text in a later reviewed PR, with no constant or threshold change (line 84).

## Consequences
Consequences: unblocks M6 and the C13 steps. FOUNDER-ONLY and not decided here: any RTO or RPO for LIVE or production and any change of SC-08. Evidence label RULING; no real dump restore has run (UNVERIFIED).

## Evidence labels
RULING; no restore of a real dump has run (UNVERIFIED). CODE-READ as stated by the ruling. This draft adds no measurement.
