# AH-C2 Phase B window B4 (Marketplace): post-switch checks (Q-228, closes G9 as a written procedure, 28 Dec 2026)

Status: **PROCEDURE, DRAFT FOR REVIEW.** Docs only. Nothing here was run on TEST or LIVE. Query shapes and the idea of the hashes were exercised on the Q-147 scratch (MEASURED-SCRATCH, synthetic data); the data-only hash comparison only works after the Q-228 fix G6 (the random `\restrict` line of `pg_dump` 16.x is removed before hashing). Labels: MEASURED-SCRATCH, CODE-READ, UNVERIFIED. Four statuses: implementation BUILT (drafts merged); TEST NOT_RUN; LIVE NO; activation NOT_ACTIVE. Window numbering: B1 database and roles, B2 install, copy, verify, B3 dormant container profile and switch, **B4 post-checks** (ORDER `20261227T2346Z` item D5).

## 1. Purpose

After B3 (`write-env`, release with the profile, `switch-verify`), B4 answers one question with evidence: **is the Marketplace on its own database, owning exactly what the manifest says it owns, with the data and the migration ledger it had at the snapshot, and is the shared copy still intact as the rollback target?** B4 is read only with **one stated exception**: C9 (`b2-verify view=restore`) creates and drops the fixed scratch database `kx_b2_restore_scratch` and rewrites `restore-verify.pass`, needs the deploy lock and 8 GiB free. No check writes to `kiorly_marketplace` or `platform`; none stops a container. There is no SSM document for B4 yet (R-B4-1); every check below is a read-only command run by the window owner, each with the expected result, and the lines are recorded in the mailbox. Each check is a candidate for a later `b4-verify` document modelled on `marketplacesplit-b2-verify.sh` (views `catalog`, `counts`, `fk`, `roles`).

## 2. Preconditions

| # | Precondition | Check |
|---|---|---|
| 1 | TEST host only, host-mode database | `KX_ENV=test` |
| 2 | B3 done: `switch-verify` ended `PASS`, `snapshot.ok` present and younger than the window | the B3 state files |
| 3 | The container runs on `kiorly_marketplace` (the env file points to it) and is healthy | `docker inspect` state `running`, health as the compose file defines (UNVERIFIED value) |
| 4 | The Pay owner stays remote: `kx-test-platform-api-1` still owns the Pay ledger on the kernel database | B3 `write-env` set `PAY_OWNER_PORT_REMOTE=true` |

## 3. Checks (all read only; run as the superuser through the Postgres container; counts and hashes only, never row values)

| # | Check | Command shape | Expected |
|---|---|---|---|
| C1 | Ownership catalog diff | `select r.rolname, count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace join pg_roles r on r.oid=c.relowner where n.nspname='public' and c.relkind in ('r','p') group by r.rolname` on `kiorly_marketplace`, plus `b2-verify view=catalog` | every user table owned by **`kiorly_marketplace_migrator`** (the B1 SQL transfers table ownership to it; `b2-verify` asserts `tables_not_owned_by_migrator=0`): 315 rows with the ledger `_prisma_migrations`, i.e. 314 user tables = 308 listed + 6 replicated, `installed_tables=314`, `table_set_differences=0` (the catalog view excludes the ledger). Role attributes for reference: `kiorly_marketplace_owner` NOLOGIN (owns the database and schema), migrator, runtime and jobs LOGIN |
| C2 | Roles and grants | `rolecheck view=all` | `failures=0`, `skipped_table_absent=0` |
| C3 | Ledger | baseline: `b2-verify view=catalog` prints `ledger_entries_ok=2` and `ledger_rows=2` (two committed entries, finished, none rolled back). The md5 form `select md5(string_agg(migration_name \|\| checksum, ',' order by migration_name)) from public._prisma_migrations` is **contingent on R-B4-2**: no value is recorded at B2 install today, so it cannot PASS or FAIL yet | baseline: 2 and 2. md5: record it now as the first value (UNVERIFIED as a comparison) |
| C4 | Row counts | **before the first write on the new database only**: `b2-verify view=counts` (it compares the target with the live source and with `copy.state`; any `target_ahead` or a changed target is `FAIL` by design, which makes it a pre-switch gate). `snapshot.ok` holds only `target_tables` and the approximate `approx_rows`, no per-table counts. After writes: check only `target_tables` equals the snapshot value and record the per-table counts read now (R-B4-5: capture exact per-table counts in `snapshot.ok`) | before writes: `b2_verify_counts=PASS`; after writes: table count equal, counts recorded, no claim of equality |
| C5 | Data-only hash, only while no write happened since the snapshot | `pg_dump -U postgres -d kiorly_marketplace --data-only --no-owner \| sed -E '/^\\(un)?restrict( \|$)/d' \| sha256sum` | equals `data_only_sha256` of `snapshot.ok` (valid only before the first write on the new database; after writes it must differ, and that difference is itself the proof the switch is live) |
| C6 | Shared copy intact | `pg_dump -U postgres -d platform --schema-only --no-owner \| <same sed> \| sha256sum` | equals `source_schema_sha256` of `snapshot.ok`. Do not use `view=counts` here: after writes on the target it ends `FAIL` even when the shared copy is intact |
| C7 | Foreign keys | `b2-verify view=fk` | 0 orphans |
| C8 | Idempotency keys and outbox | `select count(*) from public."OutboxEvent" where "sentAt" is null` on both databases; the open aggregate types of the **shared** database from `b2-copy action=outbox-types` (Q-228 fix G4; it reads the source only, so the target's open types need the same query run by hand on `kiorly_marketplace`, R-B4-4) | the same outbox row id open on both sides at once would be delivered twice: compare the open ids (ids only, never values); numbers recorded for the coordinator decision R-B2-2 |
| C9 | Restore proof still true (the one non-read-only check, see section 1) | `b2-verify view=restore` while the container is quiet or its writes are known: it restores a dump of the live target and compares counts with the live target, so a write in between makes a false difference | `PASS`, scratch dropped; any other result: stop and re-run once the container is quiet, do not continue |
| C10 | The runtime is on the right database | the container env file `DATABASE_URL` database name only, never the URL | `kiorly_marketplace` |
| C11 | Dormant by default elsewhere | the other products' env and the edge default are unchanged | no other product pointed at `kiorly_marketplace` |

## 4. Result and what follows

| Result | Next |
|---|---|
| C1 to C11 all as expected | record `b4_postchecks=PASS` with the UTC time and the numbers in the mailbox; B4 is closed for TEST; nothing is activated |
| C5 differs while no write is known | stop: compare C4 and the container log counts; owner decision; rollback is the B3 pointer rollback (`switch-remove-env`, which now accepts an absent container only when the data hash still equals the snapshot) |
| C6 differs | the shared copy was altered: stop everything, owner decision, do not roll back by pointer until understood |
| any other check differs | stop and do not continue to the next window; the rollback is the B3 pointer (`switch-remove-env`), which refuses with exit 11 while writes on `kiorly_marketplace` are not replayed |

## 5. Timings (MEASURED-SCRATCH, small to 1.83M synthetic rows)

MEASURED-SCRATCH, ad hoc, not run as a set: ownership counts 0.07 s, ledger hash 0.07 s, data-only hash 2.26 s (1.83M rows), `view=counts` 0.9 to 1.5 s, `view=restore` 28.9 s. ESTIMATED (not measured): `rolecheck` about 3 s, `view=fk` and `view=catalog` about 1 s each, C6 about 1 s, C8 about 1 s. The sum is an estimate of about 40 s; the host will differ.

## 6. Open points

| Id | Point |
|---|---|
| R-B4-1 | an executable `b4-verify` document (read only, same fail-closed rules as `b2-verify`), with a real PostgreSQL test |
| R-B4-2 | the expected ledger hash must be recorded at B2 install time into the B2 state file so C3 has a stored value (today the value is read from the catalog at B2 only) |
| R-B4-3 | host facts the scratch cannot give: host `pg_dump` and coreutils versions, health definition of the container, real data size and timings |
| R-B4-4 | idempotency key definition for C8 and a target-side open-types query (the open-outbox definition is UNVERIFIED, see R-B2-2) |
| R-B4-5 | `snapshot.ok` stores no per-table row counts; add exact counts at snapshot time so C4 can compare after writes |

## 7. Non-claims

Procedure only. No window opened, no TEST or LIVE command, no AWS call, no flag, no gate changed, no AH-C2 criterion MET.
