# AH-C2 WS4: restore timing on SYNTHETIC data (W324, 26 Dec 2026)

Status: evidence record. Synthetic data only; no real backup, bucket, host or AWS call was touched. Public repo: no account ids, ARNs, hosts or findings. Labels: MEASURED (run today), FIXTURE_TESTED, ESTIMATE, UNVERIFIED.
Why: while the read path to the real TEST dumps is gated (row D-AF), the restore procedure, its checks and its timing can still be exercised on generated data of known size, with the same tools and versions as the real TEST dumps.

## Method (reproducible, scratch only)
- Source: PostgreSQL 16.16 container with a generated schema: identity primary keys, tenant foreign key, a parent foreign key chain, jsonb payloads, btree indexes, a GIN index on every fifth table, `NOT VALID` CHECK constraints, GRANTs to an application role, a view, `pgcrypto`.
- Dump exactly like the TEST host job: `pg_dump --no-owner --format=plain | gzip -9` (pg_dump 16.16).
- Restore: plain SQL through `psql -v ON_ERROR_STOP=1` into PostgreSQL 18.7 (the cross-major path of rehearsal 2), into a fresh database each run (three runs per tier, min/median/max).
- Verify with the committed `scripts/separation/restore-verify.mjs` (dump contents versus restored database: tables, per-table COPY rows, foreign keys, NOT VALID, index validity, sequences). Negative control: one row removed, the script must fail (it did in every tier).
- Environment: arm64 workstation, Docker VM, scratch containers on loopback only, all removed afterwards (`docker ps -a` empty). The host was shared with about ten other agents (load average 30 to 90), so every number is noisy and an upper-biased view of a quiet machine. The restore container was run both with no limit and limited to 2 CPUs and 4 GB (the class of the TEST host). All containers and dumps deleted.

## Results (MEASURED)
| Tier | Restore container | Rows | Dump (MB, gz) | pg_dump + gzip (s) | Restore (s), median of 3 | Verify (s) | Verify + negative control |
|---|---|---|---|---|---|---|---|
| S (TEST-sized row count, 60 tables) | none (shared 18-CPU VM) | 120,020 | 10 | 1 | 0.5 (1 run) | 6 | pass |
| M (100 tables) | 2 CPU, 4 GB | 2,000,020 | 163 | 24 | 5.0 (4.8, 5.0, 5.8) | 11 | pass |
| M (100 tables) | none (shared 18-CPU VM) | 2,000,020 | 163 | 31 | 8.6 (7.5, 8.6, 9.7) | 12 | pass |
| L (50 tables, 10 GIN) | 2 CPU, 4 GB | 5,000,020 | 409 | 85 | 31.2 (20.3, 31.3, 36.3) | 9 | pass |

Other measurements: `gzip -t` of the dump 0.5 s (163 MB) to 4.8 s (409 MB). Earlier single runs under heavier load (same data): M 21.8 s, L 60.3 s, so a loaded host can take two to three times longer. Whole drill after the dump is in hand (integrity test + restore + verify): about 16 s for M and about 45 s for L (download time not included and not measured).

## Findings
1. **Missing application role reproduces the rehearsal 2 finding and fails late.** Restoring without the role the dump GRANTs to stops at the first GRANT with `role does not exist` (exit 3), and that statement sits at the END of the dump: the failed attempt took 5.8 s (M) and 43.7 s (L), nearly as long as the full load. With `ON_ERROR_STOP` nothing is rolled back for the already loaded data; the scratch database must be dropped and the run repeated. The restore runbook must create the application roles before loading (roles file or a pre-step). With the role present all runs exit 0 with zero errors.
2. **Version path:** 16.16 dump into 18.7 restores with zero errors on a schema with GIN indexes, identity sequences, `NOT VALID` constraints and a view (data load only; no application or performance test).
3. **Verification script holds on larger data:** counts, constraints and sequences match on 2 M and 5 M rows; the negative control fails as designed.
4. **Rough scale (ESTIMATE, not a promise):** at 2 CPU and 4 GB the restore ran at roughly 0.03 to 0.09 s per MB of gzip dump (about 130,000 to 400,000 rows per second for this row width). Linear extrapolation puts a 15 minute budget at the order of 10 GB of gzip dump on this class of host; real data (wider rows, more indexes, bigger objects) and the S3 download will differ. For the real TEST databases (about 230,000 rows in total, 605 tables in the largest) the measured restore stays in the 0.5 to 16 s range of rehearsal 2: they are schema-bound, not data-bound.

## What this does NOT prove
- Not the real dumps, not the real bucket, not a restore driven from the TEST host or by the restore role (that role does not exist yet; first real restore with it is rehearsal 3, only after the founder creates it).
- Not a production RTO: no network download, no application start, no migration, no cutover, no rollback with post-cutover writes (AH-C2 criteria 1, 3 and 13 stay as listed in the triage record).
- Targets for context: pilot RPO at most 24 h and RTO at most 8 h (SC-08), Provider Sites database proposal RTO at most 15 min (migration plan). The daily 01:36Z dump means an RPO of one day today.
