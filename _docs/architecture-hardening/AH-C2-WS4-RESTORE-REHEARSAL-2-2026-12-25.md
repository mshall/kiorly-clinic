# AH-C2 WS4: restore rehearsal 2 and the backup-read 403 (W267, 25 Dec 2026)

Status: evidence record. Nothing was deployed, applied, or changed on TEST. Public repo: no account ids, ARNs, version ids or hosts (private detail is in `_private-findings/w267-2026-12-25/`).
Labels: MEASURED (run by W267 today), CODE-READ, BUILT, FIXTURE_TESTED, UNVERIFIED. Nothing here is VERIFIED ON TEST for a gate.

## 1. Why the TEST host got 403 on the latest dump (MEASURED, read-only AWS calls on TEST)
| Question | Answer | Evidence |
|---|---|---|
| Which principal is denied? | The EC2 host role (`kx-test-host`) | `iam simulate-principal-policy` for `s3:GetObject` on the 24 Dec dump key: `implicitDeny` |
| What policy does it have on the backup bucket? | Inline policy `backup-write` only: `s3:PutObject` on `dumps/*` and `s3:ListBucket` on the bucket (this is why `ls` works and `cp`/HeadObject answers 403) | `iam get-role-policy`; same text as `modules/database/aws/main.tf` (`backup_write`) |
| Does the bucket policy deny it? | No. The bucket policy has one statement, `DenyInsecureTransport` (TLS only) | `s3api get-bucket-policy` |
| KMS, ownership, public access, object lock? | None involved: SSE is AES256 (no key policy), ownership `BucketOwnerEnforced`, public access fully blocked | `get-bucket-encryption`, `get-bucket-ownership-controls`, `get-public-access-block` |
| Is another role able to read? | The CI role has no backup statement either (`implicitDeny`). Only an administrator principal can read today (that is how the 24 Dec integrity check and today's rehearsal downloaded the dumps) | simulate for `kx-test-ci`; successful `get-object` by the operator profile |
| Is it a bug? | **No: the write-only host is by design** (`platform/ops/kxtest-restore-drill.sh` header: the host can write the backup bucket but not read it, so a compromised host cannot read or exfiltrate older dumps). The documented drill reads through a presigned URL minted by an operator | CODE-READ |

Least-privilege change needed: **none on the host role.** Adding `s3:GetObject` to the host is rejected (it would let a compromised host read every dump kept for 30 days). What is missing is a documented, reviewable operator read path. Prepared as `mshall/kiorly-workspace` PR 573 (OpenTofu, plan only, NOT applied): optional role `<prefix>-backup-restore-read`, `s3:GetObject`/`GetObjectVersion` on `dumps/<env>/*`, `ListBucket`/`ListBucketVersions` limited to that prefix, no write or delete, named principals only (empty list = nothing created), MFA required, 1 h sessions. Plan (TEST state, read only): baseline 2 add + 1 change + 0 destroy (pre-existing drift), with one principal 4 add + 1 change + 0 destroy: exactly the two new resources. `tofu test` 2 of 2 pass (default creates nothing). Apply is a privileged IAM change: founder gate, Pending row D-AE.

## 2. Rehearsal 2: latest dump (24 Dec 01:36Z) into a private PostgreSQL 18.7 container (MEASURED)
Setup: scratch container on loopback only, deleted afterwards (container, volumes and downloaded dumps removed; `docker ps -a` shows none). Dumps downloaded by the operator profile, sha256 recorded (platform `13c1d36b...2d57`, equal to the 24 Dec integrity record). The dumps were made by `pg_dump` 16.16 and restored into PostgreSQL 18.7: a cross-major restore with zero errors. Plain SQL, no owners.

| Database | Restore (psql, ON_ERROR_STOP) | Tables dump / restored | Rows dump / restored | FKs dump / restored | Sequences checked, behind |
|---|---|---|---|---|---|
| platform | exit 0, 6.3 s (16 s on the repeat) | 605 / 605 | 125,571 / 125,571 | 80 / 80 | 5, 0 |
| passport | exit 0, 0.5 s | 61 / 61 | 9,379 / 9,379 | 11 / 11 | 7, 0 |
| pharmacy | exit 0, 1.3 s | 171 / 171 | 6,244 / 6,244 | 47 / 47 | 1, 0 |
| lab | exit 0, 2.3 s | 203 / 203 | 37,948 / 37,948 | 88 / 88 | 1, 0 |
| radiology | exit 0 after pre-creating role `rm_app` | 109 / 109 | 52 / 52 | 39 / 39 | 10, 0 |
| dental | exit 0 after pre-creating role `kd_app` | 72 / 72 | 24 / 24 | 47 / 47 | 9, 0 |

Method: the check compares what the DUMP FILE contains (per-table `COPY` row counts, `CREATE TABLE`, FK statements, `setval` positions, `NOT VALID` declarations) with what the restored database holds (`information_schema`, per-table `count(*)`, `pg_constraint`, `pg_index`, sequence last value versus `max(column)`). It needs no access to the source database. Repeated twice (once with an ad hoc script, once with the committed `scripts/separation/restore-verify.mjs`): identical counts both times, so the end state is reproducible. A seeded violation (one row removed) makes the script fail (negative control, MEASURED).
Notes: (a) 3 CHECK constraints are not validated (platform 1, pharmacy 1, radiology 1); each is declared `NOT VALID` in the dump itself, so the restore is faithful; (b) `invalid indexes = 0` in all six; (c) restored index counts exceed `CREATE INDEX` counts because primary key and unique constraints create indexes implicitly (not a difference).

## 3. Findings for the design review
1. **Radiology and Dental dumps carry GRANTs to application roles that are not in the dump** (plain `pg_dump` without globals). A restore fails at the first GRANT until `rm_app` / `kd_app` exist. The restore runbook and WS3 role design must create roles before the data load (or ship a roles file with each backup). Finding for DeepSeek and the coordinator.
2. Source dumps are PostgreSQL 16.16; restoring into 18.7 worked without errors for six databases: a useful data point for the approved dependency/Postgres upgrade decision (data load only; no application, extension-behaviour or performance test was run).
3. RPO today is one day (daily 01:36Z dump); measured restore time for the whole platform database in a container is 6 to 16 s (data is small TEST data: this is not a production RTO).
4. Compared with the 24 Dec first rehearsal: that one used the 20 Dec custom-format dump from the host disk and `pg_restore`; this one restores the latest daily dump from the bucket. Both pass.

## 4. What this does NOT prove (labels)
- Not a restore on the TEST host or from the bucket by the host (the host still cannot read; the reader role is not applied).
- No comparison with the live TEST databases (they moved since the dump; no TEST window was granted) and no row-content checksum (counts, constraints, sequences only).
- No rollback with post-cutover writes, no cutover rehearsal, no three-database split (AH-C2 criteria 1, 3, 13 stay open as listed in the triage doc).
- G17 stays IMPLEMENTED: restore is now PARTIAL-MEASURED; load and accessibility were not part of this task and were not run.
