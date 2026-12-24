# AH-C2 WS4 — backup and restore rehearsal plan (isolated environment, 24 Dec 2026)

Status: PLAN ONLY (no dump, no restore run yet). Owner: deepseek. Depends on WS3 roles. Evidence to produce: restore log, timing, checksums.

## Goal
Prove the three target databases can be restored from a verified backup into an isolated scratch environment and pass integrity checks, before any TEST cutover.

## Preconditions
- A TEST backup taken by the existing tooling (the hourly backup job) exists and is readable; checksum verified (no dump payload in the repo; just paths/sizes/sha256).
- Scratch: a throwaway PostgreSQL (dump restored into a distinct database name on the same instance, e.g. `kx_restore_scratch_<date>`, or a scratch container) — never the live TEST database names; drop only after the rehearsal record is written and the coordinator sees it.
- WS3 roles not yet applied: the scratch restore runs as a superuser on the scratch only.
- No other agent's deploy or drill in the window.

## Steps
1. Confirm latest backup: record id, timestamp, size, sha256 (no secrets).
2. Create scratch database (empty) with a clearly temporary name; grant only to the scratch role.
3. Restore the dump (pg_restore) into scratch; record wall-clock time and any error list.
4. Integrity checks: table count per schema; row count for every table; checksums on a sample or all (e.g. md5 over ordered rows per table, or pg_stat user tables); verify sequences (last_value >= max id); FKs valid; extensions present; indexes/constraints/triggers count; any raw SQL objects from the inventory.
5. Compare against source snapshot counts (pre-backup) — must match.
6. Record `_docs/separation-drills/evidence/AH-C2-WS4-<utc>.json`: environment, backup id, restore time, counts/checksums, pass/fail.
7. Drop the scratch database; verify it is gone.
8. Post mailbox FYI with the record path.

## Acceptance
restore completes; counts and checksums equal the source; sequences at/above; no orphan FKs; zero errors; timings recorded; scratch removed.

## Risks / notes
- No production/pilot; synthetic TEST data only.
- This plan changes no data: restore is into a scratch database, drops only that scratch.
- Restore on a scratch COPY does not satisfy criterion 13 by itself; the cutover rehearsal (WS7) must use a verified restorable backup and the tested rollback.
