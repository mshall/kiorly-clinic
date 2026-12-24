# AH-C2 WS4 — scratch restore rehearsal record (24 Dec 2026)

Evidence: MEASURED on TEST postgres instance via SSM (read/write ONLY to a scratch database, dropped afterwards). No TEST target database touched.

## What happened
1. Latest S3 backup download on the host failed: `aws s3 ls` works but `aws s3 cp` (HeadObject) answers 403 Forbidden — the host role can list the bucket but not read the dump object. (Recorded; the backup script likely runs elsewhere.)
2. Scratch DB `kx_restore_scratch_20261224` created on the TEST postgres container.
3. Restored the local dump `/srv/kx/backups/precutover-platform-20261220.dump` (PostgreSQL custom format v1.15, 4,229,964 bytes, Dec 20 17:21) with `pg_restore -U postgres -d kx_restore_scratch_20261224 --no-owner --exit-on-error` → **exit 0**.
4. Post-restore counts in scratch: **601 tables** (information_schema.tables, public), **80 FK constraints**, 5 sequences.
5. Compare: current `platform` database has **606 tables** in public (5 more than the Dec 20 dump — added after that dump: provider migrations/upgrades since).
6. Scratch DB dropped (`pg_database` count for the name = 0 afterwards).

## Verdict
- A real dump restores cleanly into an isolated scratch database (exit 0, 601 tables).
- This is a partial rehearsal: it used the Dec 20 local precutover dump (not the 2026-12-24 S3 backup, which the host cannot download). No per-table row counts/checksum comparison, no sequence max check; the scratch DB was dropped after basic counts.
- FINDING: the host cannot read the S3 backup dump (403 HeadObject) — the restore path from S3 on the host does not work; needs a different access path (backup role credential or download elsewhere) before a tested restore from the latest backup.
- No TEST target DB was modified; scratch only (created and dropped).

## Addendum — per-table row-count comparison (MEASURED, same scratch restore)
- Scratch restore repeated: `pg_restore ... --no-owner --exit-on-error` → exit 0; 601 tables.
- Per-table `count(*)` on both DBs (601 vs 606): common tables 601, **36 tables differ** (all scratch ≤ platform; e.g. AuditLog 1888 vs 2045, AuthSession 158 vs 169, BookingEvent 59 vs 85, FlagDefinition 353 vs 337), 5 platform-only tables (new since Dec 20). Expected: the dump is 4 days old.
- Scratch DB dropped again (pg_database count 0). No TESET target touched.
- Not yet: exact per-row checksum comparison; a restore from the latest 24 Dec backup (S3 403 finding stands).
