# AH-C2 Phase B window B3 (Marketplace): switch documents, pre-switch snapshot, rollback (28 Dec 2026)

Status: **DRAFT, INERT.** Documents only, stacked on Clinic draft PR 837 (B1). Nothing here was applied to any database, host, AWS account or environment; `tofu apply` and every run below is a coordinator window action (TEST only, no LIVE). No secret, account id, host id, real data. Placeholders only. Public-safe.
Labels: CODE-READ, FIXTURE_TESTED (static guard only; no scratch database run in this PR), UNVERIFIED. No AH-C2 criterion is marked MET.
Inputs: `AH_C2_PHASE_B_COORDINATOR_DECISIONS_2026-12-27.md` (DR-2 P-A: `platform-api` stays the Pay owner on the kernel database; NEW dormant container `platform-marketplace`, compose profile `marketplace-split`, port 4010, `JOBS_ENABLED=false`, `PAY_OWNER_PORT_REMOTE=true`, own `DATABASE_URL`), the B1 runbook, and the Provider pattern `providersplit-switch2-*`.
Window numbering (coordinator ruling, ORDER `20261227T2346Z` item D5, `_docs/agent-mailbox/20261227T2346Z-claude-coordinator-to-all-ORDER-standing-work-queue-never-idle.md`; recorded in the Phase B task-table refresh of Clinic PR 844): **B1** database and roles, **B2** install, copy and verify, **B3** dormant container profile and switch, **B4** post-checks. This runbook carries the B3 switch documents; the dormant container profile itself (`platform-marketplace`, compose profile `marketplace-split`, port 4010) is the workspace compose service merged in `kiorly-workspace` PR 640 (`01cca15d`), not a Clinic file.

## 1. File map (Provider `switch2-*`, file for file)

| Provider | Marketplace B3 | Difference |
|---|---|---|
| `providersplit-switch2-lib.sh` | `marketplacesplit-switch-lib.sh` | container `platform-marketplace`, state dir `/var/lib/kx-marketplace-switch`, env file `marketplace-database.env`, catalog-driven watermark |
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
