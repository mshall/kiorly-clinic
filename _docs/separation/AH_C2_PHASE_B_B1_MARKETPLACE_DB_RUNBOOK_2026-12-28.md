# AH-C2 Phase B window B1 (Marketplace): create `kiorly_marketplace`, four roles, rolecheck, rollback (28 Dec 2026)

Status: **DRAFT, INERT.** Documents and SQL only. Nothing in this file or its PR was applied to any database, host, AWS account or environment; `tofu apply` and every run below is a coordinator window action (TEST only, no LIVE). No secret, no account id, no host id, no real data, placeholders only. Public-safe.
Labels: CODE-READ, FIXTURE_TESTED (synthetic scratch PostgreSQL 16.16 only), UNVERIFIED. No AH-C2 criterion is marked MET.
Inputs: `AH_C2_PHASE_B_MARKETPLACE_OWN_DB_DESIGN_2026-12-26.md` (steps 1 and 5, Rollback), `AH_C2_PHASE_B_COORDINATOR_DECISIONS_2026-12-27.md` (section 4: DR-1 A3 accepted, DR-2 P-A accepted, O-1 kernel stays `platform`), the Provider pattern (`dbsplit.tf`, `providersplit-roles*.{tf,sh,sql}`, W553) and the platform copy (`platformsplit-roles*`).
Scope: **B1 only** (empty database + roles). B2 (ledger via the A3 pair and data copy), B3 (Marketplace container on the new database), B4 (switch), B5 (post-checks) are NOT in this PR.

Numbering note (28 Dec 2026): the window numbering in this file's scope line and section 6 table (B3 container, B4 switch, B5 post-checks) is superseded by the coordinator ruling recorded in `AH_C2_PHASE_B_12_RELATIONS_TASKS_2026-12-27.md` (B1 database and roles, B2 install, copy and verify, B3 dormant container profile and switch, B4 post-checks). The B1 steps below are unchanged.

## 1. Role names and grants (stated in the design chain, not invented here)

| Role | Login | Grants | Source |
|---|---|---|---|
| `kiorly_marketplace_owner` | no | owns the database and schema `public` | role SQL of the Provider pattern, name pattern `<db>_owner` |
| `kiorly_marketplace_migrator` | yes | CONNECT; USAGE, CREATE on `public`; owns every object; runs the A3 pair | same |
| `kiorly_marketplace_runtime` | yes | CONNECT; SELECT, INSERT, UPDATE, DELETE on all tables and USAGE, SELECT on sequences; **no** DDL, TRUNCATE, TRIGGER, REFERENCES; **no** access to `_prisma_migrations` | same |
| `kiorly_marketplace_jobs` | yes | CONNECT; DML on `OutboxEvent` and `InboxEvent` only (C3-F1) and the sequences those two own | `AH_C2_C3_F1_JOBS_GRANT_DECISION_NOTE_2026-12-28.md` |

No grant on any other database for any of them (closure criteria 2 and 3). No money-table rule: the 19 Pay-owner tables are PLATFORM-owned and must be absent (rolecheck `c30`). The role SQL is byte-identical to the blobs of Clinic draft PR 810 (`marketplacesplit-roles-apply.sql`, `-reverse.sql`); whichever PR merges first, the other rebases with no change.

## 2. File map (Provider pattern, file for file)

| Provider / generic pattern | Marketplace B1 |
|---|---|
| `dbsplit.tf` `append-host-list`, `create-db` (generic, allowlist already holds `kiorly_marketplace`) | **reused as is**, no new file; parameters in section 3 |
| `providersplit-roles-apply.sql`, `-reverse.sql` | `marketplacesplit-roles-apply.sql`, `-reverse.sql` |
| `providersplit-roles-split.sh` + `providersplit-roles.tf` (rolesplit) | `marketplacesplit-roles-split.sh` + `marketplacesplit-roles.tf` (`kiorly-test-marketplace-split-rolesplit`) |
| `providersplit-roles-check.sh` (rolecheck) | `marketplacesplit-roles-check.sh` (`kiorly-test-marketplace-split-rolecheck`) |
| none (the Provider rollback was a DB pointer) | `marketplacesplit-b1-rollback.{sh,tf}` (`kiorly-test-marketplace-split-b1-rollback`) |
| `providersplit-switch2-*` | **not B1** (B4) |
| static guard test | `scripts/separation/marketplacesplit-b1-docs.test.mjs` |

All documents use the T-11 prefix. Whether the private role policy already covers `kiorly-test-marketplace-split-*` is UNVERIFIED; it is checked in the founder SSO window before any apply, and if it does not, that policy change is a separate founder-gated item (same as the platform documents).

### Window preconditions (hard, checked and recorded BEFORE step 1; a failed one stops the window)

| # | Precondition | How | Status today |
|---|---|---|---|
| P1 | **T-11 prefix coverage**: the private role policy lets T-11 run `kiorly-test-marketplace-split-*` | read the policy in the founder SSO window before any `tofu apply`; if it does not cover the prefix, the policy change is a separate founder-gated item and the window waits | UNVERIFIED |
| P2 | **Statement logging**: the SQL password variables are substituted client-side, so the server receives the password inside the statement text. `log_statement`, `log_min_duration_statement` and pgaudit on the TEST host must NOT record statement text (read-only check of the host settings) | record the three settings before step 4; if any logs statements, do not run `apply` (same open point as PR 810) | UNVERIFIED on the real host |
| P3 | `tofu apply` of the three documents is itself a window action; merging this PR applies nothing | coordinator | not done |

## 3. Window B1 run sheet (coordinator window; one TEST apply at a time)

| Step | Document and parameters | Expected |
|---|---|---|
| 0 | read-only: `kiorly-test-db-split-read` view `dbs`, `hostlist`; record `platform` catalog hash (`platformhash`) | `kiorly_marketplace` absent; hash recorded for step 6 |
| 1 | `kiorly-test-db-split-append-host-list` `name=kiorly_marketplace` | host list gains the name `kiorly_marketplace` (in `KX_DATABASES` and `KX_PRODUCTS`; one backup) |
| 2 | `kiorly-test-db-split-create-db` `name=kiorly_marketplace` | role + empty database, owner = the host login, `REVOKE ALL FROM PUBLIC` |
| 3 | `kiorly-test-marketplace-split-rolesplit` `action=dry` | `sql_hashes=match`, roles after rollback 0, `jobs_table_absent=OutboxEvent InboxEvent` |
| 4 | same document `action=apply` | three new bag keys, owner `kiorly_marketplace_owner`, `applied=yes` |
| 5 | `kiorly-test-marketplace-split-rolecheck` `view=all` | `failures=0`; on the empty database the table-dependent cells print `SKIP_TABLE_ABSENT` and are counted in `skipped_table_absent` (scratch: 14); this is B1, not the final proof |
| 6 | `kiorly-test-db-split-read` views `empty`, `catalog`, `privs`, `platformhash`, `backup`, `secretkey` | 0 user tables, 0 PUBLIC grants, `platform` hash unchanged, name in the backup list, three password keys present |

B2 reruns step 4 (same passwords; the bag keys are reused) and step 5 after the data copy; the B2 review requires `skipped_table_absent=0`. The jobs table grants only arrive on that second run (`jobs_granted=OutboxEvent InboxEvent`).

C13 sequencing note (Q-376; docs only, no threshold, gate or window rule change): step 1 `kiorly-test-db-split-append-host-list` appends the exact database name `kiorly_marketplace` to `KX_DATABASES` (and `KX_PRODUCTS`), and B1 runs early so `kiorly_marketplace` is already on the host backup list before B2 and B3 (`kx-backup.sh` reads `KX_DATABASES` from `/etc/kx/host.env` on every start; `AH_C13_KX_BACKUP_SOURCE_Q374_2026-12-28.md` section 2). A scheduled dump taken after B1 alone holds an empty `kiorly_marketplace` and is not counted for C13: the counted dump for C13 backup-count evidence (`dumpKind` `daily-uploaded`) is the **first scheduled backup run after B2 or B3** (the daily `kx-backup.timer` run of `kx-backup.sh`) after `kiorly_marketplace` holds copied rows (B2 copy; better after B3 switch). A manual or on-demand run, or a second run on the same UTC day that overwrites the same daily object key, is never the counted dump.

## 4. Rollback of B1: drop the empty database

Valid only while the database is empty (B1, B2 not started). Document `kiorly-test-marketplace-split-b1-rollback`:

1. `action=check`: read-only; prints each guard (`user_relations` = every table, partitioned table, materialized view, view, sequence and foreign table counted from `pg_class` in user schemas, `user_types` (enum, every domain including array domains, range, multirange, base and standalone composite types from `pg_type`; only auto-created array types of other types are not counted), `user_routines` (`pg_proc`), `user_extensions` (any extension except `plpgsql`), `large_objects`, `user_schemas_beyond_public`, `ledger_present`, `other_sessions`, `marketplace_container_on_this_db`) and `guards_ok`.
2. `action=drop confirm=drop-empty-kiorly_marketplace`: runs the same guards (any failure: exit 7, nothing changed), then `DROP DATABASE kiorly_marketplace`, `DROP ROLE IF EXISTS` for the four new roles and the host-created login, and removes the name from `KX_DATABASES` and `KX_PRODUCTS` (one backup of the host file) so the nightly backup does not look for a missing database. The only `DROP DATABASE` is for the one fixed name; no parameter selects a database.
3. Partial failure: if the database drop succeeded and a later step (a role drop or the host-list edit) failed, a re-run reports `nothing to drop` and does not finish the cleanup. Finish by hand in the same window: drop the listed roles and remove the name from `KX_DATABASES` and `KX_PRODUCTS` (the nightly backup would otherwise look for a missing database). Making the document resumable is a follow-up.
4. Not touched: the secret bag keys (harmless; `create-db` reuses them), `platform`, `kiorly_provider`.
5. Soft alternative that keeps the database: rolesplit `action=reverse` (LOGIN removed, ownership back to the superuser, no DROP).

After B3 or B4 this document does not apply: rollback is the Marketplace `DATABASE_URL` pointer back to `platform`; the shared copy is never deleted (design note, Rollback).

## 5. Evidence (FIXTURE_TESTED, synthetic only)

| Check | Result |
|---|---|
| `tofu fmt -check`, `tofu validate` on the agent-roles directory | pass |
| `marketplacesplit-b1-docs.test.mjs` (static pins plus stub-docker behavioural tests: failing psql gives non-zero exit and no success line for dry, apply and reverse; failed rolecheck exits 1; a materialized-view-only database is refused with exit 7 and no DROP) | 15 of 15; the 7 behavioural and pin tests fail on the previous head's scripts (red-first) |
| Scratch PostgreSQL 16.16 (private network, fake host library, stand-in `flock`): rolesplit `dry`, `apply`, rolecheck on the empty database | `sql_hashes=match`; `failures=0`, `skipped_table_absent=14` |
| Same scratch after four stand-in tables and a second `apply` (B2 shape) | `failures=0`, `skipped_table_absent=0`, `jobs_granted=OutboxEvent InboxEvent` |
| Rollback `check` with tables, `drop` with tables, `drop` with a wrong confirm, `drop` on the empty database (host file fixture) | guards red, exit 7, refused, then database, five roles and the two host-list entries gone, neighbours untouched |
| `pg_class` guard query on PostgreSQL 16 with one materialized view | `pg_class` count 1, `information_schema.tables` count 0, large objects 0 |
| Rolecheck first scratch run | 7 failures that were a scratch defect (neighbour databases still had PUBLIC connect); fixed in the scratch, 0 failures after; the real hosts revoke PUBLIC at creation, UNVERIFIED on TEST |

## 6. What remains

| Window | Remaining |
|---|---|
| B1 | the run sheet above (coordinator), the T-11 prefix check, and a decision on whether the host's statement logging may see the role passwords (the SQL text carries them; same open point as PR 810, UNVERIFIED) |
| B2 | A3 pair on `kiorly_marketplace` (`migrate deploy` of the committed baseline pair), data copy of the Marketplace-owned tables, rerun of rolesplit `apply` and rolecheck with `skipped_table_absent=0` |
| B3 | dormant `platform-marketplace` container (`marketplace-split` profile) with its own `DATABASE_URL`, `PAY_OWNER_PORT_REMOTE=true`; host headroom re-measured first |
| B4 | switch of the Marketplace database URL and the one Provider peer variable, `switch2`-style freeze, verify and remove-env documents |
| B5 | post-checks: ownership catalog diff, row counts, ledger hashes, idempotency keys, evidence in the verification plan |
| later | retirement of the host-created login `kiorly_marketplace` (class G, founder), kernel service split after B5 |

## 7. Non-claims

Nothing here was run against TEST, LIVE or AWS. The scratch is not the host: the secret library, `flock`, the network alias and the host list are stand-ins. No criterion is MET. Four statuses: implementation BUILT (draft); TEST NOT_RUN; LIVE NO; activation NOT_ACTIVE.
