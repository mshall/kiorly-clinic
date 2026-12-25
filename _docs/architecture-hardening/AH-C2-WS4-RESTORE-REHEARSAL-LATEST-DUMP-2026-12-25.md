# AH-C2 WS4 — latest TEST dump restore rehearsal (25 Dec 2026, TEST only)

Evidence: MEASURED / REAL_TEST. Scratch database only; dropped afterwards.

- Credential path (new): TEST agent role `kiorly-test-backup-restore-read` (T-02), session `kx-restore-deepseek-ws4-latestdump`, assumed via `w395-aws-roles/assume.sh restore ...`; session file removed after.
- Direct host `aws s3 cp` still failed: 403 HeadObject (same as 24 Dec). Host `aws s3 ls` works.
- Workaround: generated a presigned GET URL (1800 s) under the assumed role locally; the host `curl`ed it → HTTP 200, 3,278,112 bytes, sha256 `13c1d36b37c3618c52ce060ed3f50816788acf471ddd10789ca2645fc2a57d25` (matches the recorded 24 Dec value). gzip -t OK; 605 CREATE TABLE statements.
- Scratch DB `kx_restore_scratch_ws4_20261225` created on TEST postgres (kx-test-postgres-1).
- Restore: `gzip -dc dump | docker exec -i kx-test-postgres-1 psql -U postgres -d kx_restore_scratch_ws4_20261225 -v ON_ERROR_STOP=1` → EXIT=0.
- Counts after restore: 605 tables, 80 FKs, 5 sequences (public schema).
- Compared with `platform`: 606 tables → only platform has `ProviderIntakeNonce`; only scratch = none (605 common).
- Scratch dropped (DROP DATABASE) and host dump/log files removed; session file removed.
- Labels: BUILT not claimed; this is a restore rehearsal (REAL_TEST). No LIVE data touched.
- Next: per-table row-count diff vs platform if a review wants it (not done here); pre-cutover dump (601 tables) had 36 differences, this latest dump differs by 1 table only.


## C6 (AH-C2 WS3 conditions, 25 Dec 2026): roles before restore
Order: WS3 roles first — including the roles named in the dump GRANTs (rm_app, kd_app for Radiology and Dental) — then restore, then the ownership transfer. The WS3 role SQL template must run before any data restore. Rehearsal record: AH-C2-WS3-CONDITIONS-REHEARSAL-2026-12-25.md.
