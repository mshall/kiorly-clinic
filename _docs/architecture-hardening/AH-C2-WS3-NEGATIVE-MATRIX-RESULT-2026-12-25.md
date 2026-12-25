# AH-C2 WS3 — negative permission matrix, scratch rehearsal result (25 Dec 2026)

Evidence: MEASURED (scratch only). Scratch PostgreSQL 18 container (docker, local), destroyed afterwards.
Scratch DB `kiorly_platform` restored from the 24 Dec TEST platform dump (605 tables, psql ON_ERROR_STOP exit 0);
second scratch DB `kiorly_provider` (empty) for the cross-database CONNECT row.

Applied the WS3 role SQL template (`AH-C2-WS3-ROLE-SQL-TEMPLATE-2026-12-24.sql`) with `<db>=platform`:
database-level part (roles kiorly_platform_owner/migrator/runtime/jobs, ALTER DATABASE OWNER, REVOKE PUBLIC/GRANT CONNECT),
then the schema part (schema owner, object ownership transfer for tables/sequences, runtime DML grants, default privileges,
function EXECUTE revoke). Provider head applied for `kiorly_provider` (roles + database ACL only).

## Matrix result (actual)
| Test | runtime | migrator | jobs |
|---|---|---|---|
| CREATE TABLE in schema public | DENY 42501 permission denied for schema public | ALLOW | DENY 42501 |
| ALTER existing table | DENY must be owner of table | ALLOW | DENY must be owner |
| DROP existing table | DENY must be owner of table | ALLOW | DENY must be owner |
| SELECT/INSERT/UPDATE/DELETE own-domain table | all true | all true | all false (platform jobs narrowed list empty) |
| CONNECT to another kiorly_ db (kiorly_provider) | false | false | false |
| CREATE SCHEMA | DENY permission denied for database | DENY permission denied for database | DENY permission denied for database |
| TRUNCATE | DENY permission denied for table | ALLOW | DENY permission denied for table |
| USAGE on schema public | true | true | true |

Every row equals the WS3 design "Negative permission matrix" expectation. Criterion 3 (negative permission tests) is PREP ->
scratch rehearsal PASS (still not TEST-verified, no flag, no deploy).

## Limits
- Object ownership transfer in the template covered tables and sequences (the types/functions part is a comment);
  a full TEST run should add them.
- Step 9 (old per-database role NOLOGIN) and the other five databases were not exercised in this scratch run.
- Scratch container/DBs destroyed; no TEST state touched.
