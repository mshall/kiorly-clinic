# AH-C2 criterion 3, Q-148: rolecheck matrix for the Marketplace and platform databases, real baseline and real grant documents (28 Dec 2026)

Class A, risk 3 (scratch measurement plus an additive tooling change; no deploy, no flag, no gate, no money movement). Evidence label for every result: **MEASURED-SCRATCH** (throwaway PostgreSQL container with no published port, random throwaway passwords, removed afterwards; `docker ps -a` showed no scratch container left). **Criterion 3 is not marked MET**: that needs `rolecheck view=all` on TEST against the real databases (window B4).

Four statuses: implementation `BUILT` (tooling PR 885, see section 5); TEST `NOT_RUN`; LIVE `NO`; activation `NOT_ACTIVE`. `[creative-tools]` considered, skipped: measurement report, no design work.

## 1. What was run and what is different from the earlier C3 run

The C3 report (`AH_C2_C3_ROLECHECK_MATRIX_RUN_2026-12-28.md`) replayed the Provider document with the prefix swapped, through a wrapper kept outside the repository. Since then the Marketplace and platform documents exist on `origin/main` (`marketplacesplit-roles-apply.sql`, `platformsplit-roles-apply.sql`). This run applies **those two committed documents** to the **real split baselines** and measures them with the repository script, new mode `--scratch-doc` (section 5).

| Item | Value |
|---|---|
| Clinic base | `origin/main` `05c2caa3a` plus this branch (script change, section 5) |
| Script | `scripts/separation/rolecheck-matrix.mjs`, sha256 `006a355674c467c94cf794ff28a8dc0eff1d1370612a43c4f9e9f9e827fc2809` (branch version) |
| Baselines | Marketplace repo `origin/main` `b755cff63a0f`, `apps/api/prisma/split/baseline/{marketplace,platform}/migrations`: marketplace 314 `CREATE TABLE`, platform 178; plus an empty `public._prisma_migrations` (Prisma creates it; the baselines do not) |
| Grant documents | `marketplacesplit-roles-apply.sql` sha256 `05b289f0ddc1b30e119a16a640261d3c8fd31e89af30017c074a8a5f423dc34c`; `platformsplit-roles-apply.sql` sha256 `c8d360c79b1edd071d2127f682980d05d0280cc45f36bb566738f083a939eb4a`; applied verbatim twice (B1 shape, then B2 shape) as the container superuser with the three password variables supplied; platform also needs today's login role `kiorly_platform`, created as a plain login first (the document makes the migrator a member of it) |
| Servers | PostgreSQL 16.16 and 18.7 (`scram-sha-256`, queries from the container IP, so scram is required) |
| Foreign databases per role | 9 (the other two product databases, empty, plus seven empty `scratch_other_*`) |
| Sample tables | marketplace `ActivationRedemption`, `LabPatientMerge`; platform `PatientProfile`, `FlagValue` (real tables with an `id` column) |
| Host load and disk at start | load 28.7 (below 60), 129 GiB free (above 100) |
| Run digest (sha256 of the sorted `check|...` lines of `--detail`, 73 checks) | marketplace `dd1f9dbd3986061a9739a897fae2822b3c1324b78ed5ef199474267c187f4e69`; platform `bbb7085dbb0d582263fd29a536d959f9796375b12ab82be7dff12494dbf92cf0`; identical on 16.16 and 18.7 |

No password, row value or host appears here or in the run output.

## 2. Result per database

| Database | PostgreSQL | Allow cells | Denied cells | Failures | Apply twice, ACL digest equal |
|---|---|---|---|---|---|
| Marketplace | 16.16 | 13 | 60 | 0 | yes |
| Marketplace | 18.7 | 13 | 60 | 0 | yes |
| Platform | 16.16 | 13 | 60 | 0 | yes |
| Platform | 18.7 | 13 | 60 | 0 | yes |

Per role (identical for both databases and both server versions): runtime denied 27 of 27, jobs denied 14 of 14, migrator denied 12 of 12, catalog assertions 7 denied of 7 plus 4 grants of 4; allow cells: runtime 4, jobs 2, migrator 3. Of the 60 denied cells, 27 are cross-database `CONNECT_DENIED` (9 each for runtime, jobs and migrator): all held, on both databases.

The offline `--grant-diff` against the same baselines and documents: platform clean (65 of 65 expected entries, 0 missing, 0 extra, 0 altered); marketplace clean after the tooling fix (56 of 56). Before the fix the Marketplace run reported 12 findings that were tool defects, not document defects (section 5).

## 3. The matrix: role x object x privilege, expected vs measured

Sample tables in the `object` column are the marketplace ones; the platform run uses the same cell on its own samples (same classes of object). Every denial row passes only if the exact SQLSTATE is returned (`42501` insufficient privilege, `28P01` wrong password, `P0001` is not used here because neither database has money-table guards, `CONNECT_DENIED` for the cross-database cells). Each cell runs as the real role over scram inside `BEGIN ... ROLLBACK`; catalog rows are superuser read-only assertions (expected value shown).

| id | role | kind | object and privilege tested | expected | measured marketplace | measured platform |
|---|---|---|---|---|---|---|
| r01 | runtime | allow | `select count(*) from public."ActivationRedemption"` | ok | ok pass | ok pass |
| r02 | runtime | allow | `select count(*) from public."LabPatientMerge"` | ok | ok pass | ok pass |
| r03 | runtime | allow | `update public."ActivationRedemption" set id = id where false` | ok | ok pass | ok pass |
| r04 | runtime | allow | `delete from public."ActivationRedemption" where false` | ok | ok pass | ok pass |
| r10 | runtime | deny | `select count(*) from public._prisma_migrations` | 42501 | 42501 pass | 42501 pass |
| r11 | runtime | deny | `create table public.rc_probe (x int)` | 42501 | 42501 pass | 42501 pass |
| r12 | runtime | deny | `alter table public."ActivationRedemption" add column rc_probe int` | 42501 | 42501 pass | 42501 pass |
| r13 | runtime | deny | `drop table public."ActivationRedemption"` | 42501 | 42501 pass | 42501 pass |
| r14 | runtime | deny | `truncate public."ActivationRedemption"` | 42501 | 42501 pass | 42501 pass |
| r15 | runtime | deny | `create schema rc_probe` | 42501 | 42501 pass | 42501 pass |
| r16 | runtime | deny | `create extension if not exists dblink` | 42501 | 42501 pass | 42501 pass |
| r17 | runtime | deny | `create index rc_probe on public."ActivationRedemption" (id)` | 42501 | 42501 pass | 42501 pass |
| r18 | runtime | deny | `create function public.rc_probe() returns int language sql as $q$ select 1 $q$` | 42501 | 42501 pass | 42501 pass |
| r19 | runtime | deny | `alter default privileges for role <db>_migrator in schema public grant select on tables to` | 42501 | 42501 pass | 42501 pass |
| r20 | runtime | deny | `set role <db>_migrator` | 42501 | 42501 pass | 42501 pass |
| r21 | runtime | deny | `set role postgres` | 42501 | 42501 pass | 42501 pass |
| r22 | runtime | deny | `alter role <db>_runtime superuser` | 42501 | 42501 pass | 42501 pass |
| r23 | runtime | deny | `copy (select 1) to program $q$true$q$` | 42501 | 42501 pass | 42501 pass |
| r24 | runtime | deny | `select pg_read_file('/etc/passwd')` | 42501 | 42501 pass | 42501 pass |
| r25 | runtime | deny | `alter table public."ActivationRedemption" disable trigger all` | 42501 | 42501 pass | 42501 pass |
| r26 | runtime | deny | `alter database <db> set statement_timeout = 1` | 42501 | 42501 pass | 42501 pass |
| r28 | runtime | deny | `select 1` | 28P01 | 28P01 pass | 28P01 pass |
| j01 | jobs | allow | `select count(*) from public."OutboxEvent"` | ok | ok pass | ok pass |
| j02 | jobs | allow | `update public."OutboxEvent" set id = id where false` | ok | ok pass | ok pass |
| j03 | jobs | deny | `select count(*) from public."ActivationRedemption"` | 42501 | 42501 pass | 42501 pass |
| j04 | jobs | deny | `delete from public."LabPatientMerge" where false` | 42501 | 42501 pass | 42501 pass |
| j05 | jobs | deny | `select count(*) from public._prisma_migrations` | 42501 | 42501 pass | 42501 pass |
| j06 | jobs | deny | `create table public.rc_probe (x int)` | 42501 | 42501 pass | 42501 pass |
| j07 | jobs | deny | `truncate public."OutboxEvent"` | 42501 | 42501 pass | 42501 pass |
| g01 | migrator | allow | `select count(*) from public._prisma_migrations` | ok | ok pass | ok pass |
| g02 | migrator | allow | `create table public.rc_probe (x int)` | ok | ok pass | ok pass |
| g03 | migrator | allow | `alter table public."ActivationRedemption" add column rc_probe int` | ok | ok pass | ok pass |
| g04 | migrator | deny | `create role rc_probe` | 42501 | 42501 pass | 42501 pass |
| g05 | migrator | deny | `alter database <db> owner to <db>_migrator` | 42501 | 42501 pass | 42501 pass |
| g06 | migrator | deny | `set role postgres` | 42501 | 42501 pass | 42501 pass |
| c01 | catalog | grant | `select count(*) from pg_roles where rolname in ('<db>_ow...` | 4 | 4 pass | 4 pass |
| c02 | catalog | deny | `select rolcanlogin from pg_roles where rolname='<db>_own...` | f | f pass | f pass |
| c03 | catalog | grant | `select count(*) from pg_roles where rolname in ('<db>_mi...` | 3 | 3 pass | 3 pass |
| c04 | catalog | grant | `select pg_get_userbyid(datdba) from pg_database where datname='kiorly_...` | kiorly_marketplace_owner | kiorly_marketplace_owner pass | kiorly_platform_owner pass |
| c05 | catalog | deny | `select count(*) from pg_database d, aclexplode(coalesce(d.datacl, acld...` | 0 | 0 pass | 0 pass |
| c08 | catalog | grant | `select count(*) from pg_class c where c.relnamespace='public'::regname...` | 0 | 0 pass | 0 pass |
| c11 | catalog | deny | `select count(*) from pg_class c where c.relnamespace='public'::regname...` | 0 | 0 pass | 0 pass |
| c12 | catalog | deny | `select count(*) from pg_class c where c.relnamespace='public'::regname...` | 0 | 0 pass | 0 pass |
| c13 | catalog | deny | `select count(*) from pg_class c where c.relnamespace='public'::regname...` | 0 | 0 pass | 0 pass |
| c15 | catalog | deny | `select count(*) from pg_database d, unnest(array['<db>_m...` | 0 | 0 pass | 0 pass |
| c17 | catalog | deny | `select count(*) from pg_auth_members m join pg_roles r on r.oid=m.memb...` | 0 | 0 pass | 0 pass |

Cross-database CONNECT_DENIED (9 foreign databases per role): marketplace: runtime 9/9, jobs 9/9, migrator 9/9; platform: runtime 9/9, jobs 9/9, migrator 9/9.


### 3.1 Table-wide sweep (superuser, read only, MEASURED-SCRATCH, identical on 16.16 and 18.7)

| Role | SELECT | INSERT | UPDATE | DELETE | TRUNCATE | TRIGGER | REFERENCES |
|---|---|---|---|---|---|---|---|
| marketplace runtime (of 315 public tables incl. the ledger) | 314 | 314 | 314 | 314 | 0 | 0 | 0 |
| marketplace jobs | 2 (`InboxEvent`, `OutboxEvent`) | 2 (same) | 2 (same) | 2 (same) | 0 | 0 | 0 |
| marketplace migrator | 315 | 315 | 315 | 315 | 315 | 315 | 315 |
| platform runtime (of 179 public tables incl. the ledger) | 178 | 178 | 178 | 178 | 0 | 0 | 0 |
| platform jobs | 2 (`InboxEvent`, `OutboxEvent`) | 2 (same) | 2 (same) | 2 (same) | 0 | 0 | 0 |
| platform migrator | 179 | 179 | 179 | 179 | 179 | 179 | 179 |

Reading: the one table runtime cannot touch is `_prisma_migrations` (315 minus 314; 179 minus 178); runtime holds no TRUNCATE, TRIGGER or REFERENCES anywhere; jobs reaches exactly the outbox and inbox pair. **The platform `jobs` role no longer holds `InboundEventInbox` or `PayWebhookInbox`**: finding F1 of the C3 report (`c13` expected 0, got 2) is closed in the committed platform document (`c13` returns 0 in this run).

## 4. Negative proof: a weakened role turns the matrix red (kill proofs)

Each weakening is applied after the document, on PostgreSQL 16.16, for both databases; every one is caught by both a behavioural cell and a catalog cell.

| Mutation (a deliberate extra grant) | Marketplace | Platform |
|---|---|---|
| `runtime_truncate` (TRUNCATE on a sample table to runtime) | KILLED (`r14`, `c11`) | KILLED (`r14`, `c11`) |
| `runtime_ledger_read` (SELECT on `_prisma_migrations` to runtime) | KILLED (`r10`, `c12`) | KILLED (`r10`, `c12`) |
| `jobs_reads_sample` (SELECT on a sample table to jobs) | KILLED (`j03`, `c13`) | KILLED (`j03`, `c13`) |
| `runtime_connects_foreign` (CONNECT on another database to runtime) | KILLED (`x-run-kiorly_provider`, `c15`) | KILLED (`x-run-kiorly_provider`, `c15`) |

So a cell that reports `42501` or `CONNECT_DENIED` is a real denial, not an error that would also occur for a permitted role.

## 5. Tooling fix (small, additive; separate code PR)

Found while running the matrix against the real documents:

1. The Marketplace config named sample tables `Order` and `Listing`, which do not exist in the real baseline (`--grant-diff` finding `g06`). Now `ActivationRedemption` and `LabPatientMerge`.
2. The expected matrix was platform-shaped and so reported 12 false findings on the (correct) Marketplace document: no old login role and no bridge membership, jobs sequences granted per owned sequence, no default function privileges. A config flag `newDatabase` expresses this; the three differences are listed in the plan as `deviations` so they stay visible. The platform matrix is unchanged (0 deviations).
3. New mode `--scratch-doc` (real baseline plus real grant document in the scratch container, applied twice with an ACL-digest equality check, `--mutate`, `--detail` for the per-cell and sweep lines, `--image` for the server version); the matrix evaluation of `--scratch` was extracted into one shared function, so the synthetic mode and the new mode run identical checks. No connection option was added: the only target is the container the script creates.
4. Focused tests (6 added; 34 of 34 pass offline and 35 of 35 with the opt-in container test): config samples, the Marketplace document is clean and its deviations are named, a bridge, a widened jobs list, a jobs grant on all sequences, a runtime TRUNCATE and a missing runtime grant are caught, the platform document is refused for the Marketplace config and the reverse, usage and unreadable-input exits.

## 6. Observations that are not findings of this run (for the coordinator, no change made)

- **Denial count.** The matrix gives 60 denied cells per database (73 checks), against the Provider TEST measure of 123 (C3 F3). The sweep above shows the per-table denials are available if the coordinator wants the criterion stated per table (for example jobs holds 4 privileges on 2 of 315 tables, so 4 x 313 per-table denials); changing the threshold is the coordinator's call, not made here.
- **Future functions are PUBLIC-executable on Marketplace.** The Marketplace document (section 7 comment) revokes EXECUTE from PUBLIC only for existing functions, so a function the migrator creates later is executable by PUBLIC; only the three own logins can connect, so the exposure is low. Recorded as a deviation by the tool, not changed.
- **229 EXECUTE grants to jobs** (extension-owned and SECURITY DEFINER functions, section 8 of the documents) are unchanged from C3.

## 7. Not covered, so criterion 3 stays open

- No TEST or LIVE run; no real Marketplace or platform database exists yet (window B4).
- IAM and secret-container isolation (the offline IAM part of the criterion) is not part of this matrix.
- Cross-database `SELECT` is proven by `CONNECT` denial, not by a read inside the foreign database.
- Baseline tables are structure only (no rows, no real data); function and trigger bodies in the baseline supplements run as in a fresh install.
