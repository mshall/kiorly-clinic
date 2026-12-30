# AH-C2 Phase B window B3 (Marketplace): switch documents, pre-switch snapshot, rollback (28 Dec 2026)

Status: **DRAFT, INERT.** Documents only, stacked on Clinic draft PR 837 (B1). Nothing here was applied to any database, host, AWS account or environment; `tofu apply` and every run below is a coordinator window action (TEST only, no LIVE). No secret, account id, host id, real data. Placeholders only. Public-safe.
Labels: CODE-READ, FIXTURE_TESTED (static guard only; no scratch database run in this PR), UNVERIFIED. No AH-C2 criterion is marked MET.
Inputs: `AH_C2_PHASE_B_COORDINATOR_DECISIONS_2026-12-27.md` (DR-2 P-A: `platform-api` stays the Pay owner on the kernel database; NEW dormant container `platform-marketplace`, compose profile `marketplace-split`, port 4010, `JOBS_ENABLED=false`, `PAY_OWNER_PORT_REMOTE=true`, own `DATABASE_URL`), the B1 runbook, and the Provider pattern `providersplit-switch2-*`.
Window numbering (coordinator ruling, ORDER `20261227T2346Z` item D5, `_docs/agent-mailbox/20261227T2346Z-claude-coordinator-to-all-ORDER-standing-work-queue-never-idle.md`; recorded in the Phase B task-table refresh of Clinic PR 844): **B1** database and roles, **B2** install, copy and verify, **B3** dormant container profile and switch, **B4** post-checks. This runbook carries the B3 switch documents; the dormant container profile itself (`platform-marketplace`, compose profile `marketplace-split`, port 4010) is the workspace compose service merged in `kiorly-workspace` PR 640 (`01cca15d`), not a Clinic file.

## 1. File map (Provider `switch2-*`, file for file)

| Provider | Marketplace B3 | Difference |
|---|---|---|
| `providersplit-switch2-lib.sh` | `marketplacesplit-switch-lib.sh` | container `platform-marketplace`, state dir `/var/lib/kx-marketplace-switch`, env file `/opt/kx/env/marketplace-split.env` (the required `env_file` of the workspace compose service `platform-marketplace`; Q-421, guarded by `scripts/separation/marketplacesplit-switch-envfile.test.mjs`), catalog-driven watermark |
| `-freeze.sh` | `marketplacesplit-switch-freeze.sh` | does not stop the Pay owner; proves the shared copy is quiet instead (section 3) |
| `-write-env.sh` | `marketplacesplit-switch-write-env.sh` | no embedded helper; runtime role of `kiorly_marketplace`, port 4010, jobs off, Pay owner remote |
| `-remove-env.sh` | `marketplacesplit-switch-remove-env.sh` | adds the dump-hash check |
| `-verify.sh` | `marketplacesplit-switch-verify.sh` | |
| (restore point written by the separate `snapshot` document) | `marketplacesplit-switch-snapshot.sh` | new in this PR: dump plus three hashes, verify mode |
| `providersplit-switch2.tf` | `marketplacesplit-switch.tf` | five documents `kiorly-test-marketplace-split-switch-{snapshot,freeze,write-env,remove-env,verify}`, T-11 prefix, no IAM resource |
| `preflight` | not in this PR | the B3 pre-checks (Pay owner eight operations, flag snapshot) need the container image; open point |

## 2. Run sheet (coordinator window; one TEST apply at a time; every step `mode=dry` first)

| Step | Document | Expected |
|---|---|---|
| 1 | `switch-snapshot mode=apply` | `dump_sha256`, `data_only_sha256`, `source_schema_sha256` printed; marker `snapshot.ok`; `switch_snapshot=APPLIED` |
| 2 | `switch-snapshot mode=verify` | `snapshot_verify=MATCH` |
| 3 | `switch-freeze mode=apply` | `shared_copy_quiet PASS`, `switch_freeze=PASS`; refused (exit 9) without a snapshot younger than 4 h |
| 4 | `switch-write-env mode=apply` | needs freeze, snapshot, tables present (B2 done), runtime login; writes the 0600 file; does not start anything |
| 5 | release with profile `marketplace-split` | container up on port 4010 (compose service not in this PR) |
| 6 | `switch-verify` | `database=kiorly_marketplace role=kiorly_marketplace_runtime`, `marketplace_pay_owner_port_remote=true`, `marketplace_jobs_enabled=false`, ready 200 |

C13 sequencing note (Q-376; docs only, no threshold, gate, freeze or window rule change): B1 appended `kiorly_marketplace` to `KX_DATABASES` early (B1 run sheet step 1); a scheduled dump after B1 alone holds an empty database and does not count. The counted dump for C13 backup-count evidence (`dumpKind` `daily-uploaded`) is the **first scheduled backup run after B2 or B3** (the daily `kx-backup.timer` run of `kx-backup.sh`, reading `KX_DATABASES` from `/etc/kx/host.env` on start) after `kiorly_marketplace` holds copied rows (B2 copy, better after B3 switch). The `switch-snapshot mode=apply` dump of step 1 above is a pre-switch custom-format snapshot for switch and rollback checks, not a scheduled daily upload, so it is not the counted dump; nor is a manual/on-demand `kx-backup.sh` run or a same-UTC-day re-run that replaces the same object key (`AH_C13_KX_BACKUP_SOURCE_Q374_2026-12-28.md` section 3). Before C13-2 lists `dumps/test/kiorly_marketplace/`, C13 preflight P6 (`C13_WINDOW_RUNBOOK_2026-12-28.md` section 0, table not edited by this row) reads for Marketplace:

| # | Check | Command or proof | Stop if |
|---|---|---|---|
| P6 | Marketplace only: B1 to B3 done and `b2-verify view=restore` was green, and the counted dump from the first scheduled run after B2 or B3 has landed | wait for the next dump, then list | no new scheduled daily object after B2 or B3 yet: skip `kiorly_marketplace`, report `NOT_RUN`; never substitute an on-demand dump |

## 3. Design points

- **Freeze without stopping the Pay owner.** `platform-api` is the Pay owner and the kernel (DR-2 P-A) and must keep running. The freeze therefore stops only the dormant container and measures quietness: the newest `updatedAt` over the Marketplace-owned tables (names taken from the catalog of `kiorly_marketplace`) in the shared database must not move across two reads 10 s apart (exit 10). The edge default and `*_MARKETPLACE_SERVE=false` on the owner (decision doc risk 7) must be in force before the freeze; whether they are is UNVERIFIED.
- **Snapshot and dump hash.** One custom-format dump of `kiorly_marketplace` (0600, state directory) with its sha256; a data-only dump sha256 for comparison after the switch; a schema-only sha256 of the shared database, so the rollback can show the shared copy was never altered. The shared database is only read, never stored.
- **Rollback.** `switch-remove-env` deletes the env file; the next release without the profile leaves the Marketplace on the shared database. The shared copy is never deleted. It refuses: container running (8), pre-switch dump missing or changed (9), the container ran on `kiorly_marketplace` after the file was written without a verified replay of its rows (11). The replay document is not in this PR (open point). The empty-database rollback of B1 does not apply after data was copied.

## 4. Evidence (this PR)

| Check | Result |
|---|---|
| `tofu fmt -check`, `tofu validate` on the agent-roles directory | pass |
| `marketplacesplit-b3-docs.test.mjs` (static guard plus stubbed-docker fail-closed tests for `freeze` and `remove-env`; includes `bash -n` of all five scripts as SSM concatenates them) | 25 of 25 |
| `marketplacesplit-b1-docs.test.mjs` (stacked base) | 18 of 18 |

## 5. What remains

| Window | Remaining |
|---|---|
| B2 | A3 pair on `kiorly_marketplace`, data copy, rolesplit rerun and rolecheck with `skipped_table_absent=0`; the replay and replay-verify documents that `remove-env` consumes |
| B3 | dormant container profile `platform-marketplace` (compose profile `marketplace-split`, port 4010; workspace PR 640 `01cca15d`), host headroom measured first; scratch-database fixture run of these five documents; preflight document (Pay owner eight operations, flag snapshot); the run itself |
| B4 | post-checks: ownership catalog diff, row counts, ledger hashes, idempotency keys; the `data_only_sha256` comparison |
| open | T-11 prefix coverage check; the statement-logging question of B1; who writes the shared copy during the freeze |

## 6. Non-claims

Nothing ran against TEST, LIVE or AWS, and no scratch database was used. Four statuses: implementation BUILT (draft); TEST NOT_RUN; LIVE NO; activation NOT_ACTIVE.

## Q-228 changes after the Q-147 scratch dry-run (28 Dec 2026)

| Finding | Change | Evidence |
|---|---|---|
| G5 `snapshot` used `df -P --output=avail`, which GNU df rejects | the free disk is read with `df -Pk /` (works on GNU and BSD); an unreadable answer is a refusal (exit 8) | `marketplacesplit-b3-docs.test.mjs` with a GNU-like `df` shim, FIXTURE_TESTED |
| G6 `pg_dump` 16.x plain output carries a random `\restrict` token, so the data-only and schema hashes were not reproducible | new library function `strip_restrict` removes exactly the `\restrict` and `\unrestrict` lines before the hash; the custom-format dump hash is unchanged (not affected) | two snapshot runs give equal hashes (tested); real PostgreSQL 16 scratch: raw hashes differ, stripped hashes equal |
| G8 `remove-env` refused with exit 11 when the container is absent | an absent container (`docker inspect` says no such object) is accepted only when a read-only `pg_dump --data-only` of `kiorly_marketplace`, hashed the same way, equals `data_only_sha256` of `snapshot.ok` (nothing written since the snapshot, so nothing to replay); no recorded hash, a different hash or an unreadable dump keeps exit 11; an unreadable container state stays a refusal. The replay and replay-verify documents are still not built (open) | stub tests incl. mutants (changed data, no hash, unreadable dump, daemon error) |

The B4 post-checks procedure is `AH_C2_PHASE_B_B4_MARKETPLACE_POSTCHECKS_2026-12-28.md`; the data-only hash comparison there relies on G6.
