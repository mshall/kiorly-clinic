# AH-C2 WS3 — DB roles and privileges design (draft for design review, 23 Dec 2026)

Status: BUILT (design text); not applied to TEST. Evidence for current state: AH-C2-WS3-P0-CATALOG-EVIDENCE-2026-12-23.md (MEASURED: owner role = only login role; PUBLIC still has USAGE on schema public).

## Role set, per database (kiorly_marketplace, kiorly_provider, kiorly_platform)
| Role | Login | Owns | Grants |
|---|---|---|---|
| kiorly_<db>_owner | no | database (only) | NOLOGIN owner of the database; used to create the migrator role |
| kiorly_<db>_migrator | yes (own secret) | all schemas/objects | DDL; ALTER DEFAULT PRIVILEGES for runtime |
| kiorly_<db>_runtime | yes (own secret) | nothing | USAGE on schema, SELECT/INSERT/UPDATE/DELETE on tables, USAGE on sequences; NO CREATE, NO TRUNCATE |
| kiorly_<db>_jobs | yes (own secret) | nothing | same as runtime on the job-owned tables only (e.g. outbox/inbox) — narrowed list |

Each identity has its own secret; no single DATABASE_URL is shared across services. Connection URLs use the same host and database name only (relocation is a connection-config change).

## Idempotent SQL (per database; run as superuser once, safe to re-run)
```
DO $$ BEGIN CREATE ROLE kiorly_<db>_owner NOLOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE ROLE kiorly_<db>_migrator LOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE ROLE kiorly_<db>_runtime LOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE ROLE kiorly_<db>_jobs LOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
ALTER DATABASE <db> OWNER TO kiorly_<db>_owner;
REVOKE ALL ON DATABASE <db> FROM PUBLIC;
REVOKE ALL ON DATABASE <db> FROM kiorly_<db>_runtime, kiorly_<db>_jobs;
GRANT CONNECT ON DATABASE <db> TO kiorly_<db>_migrator, kiorly_<db>_runtime, kiorly_<db>_jobs;
GRANT ALL ON DATABASE <db> TO kiorly_<db>_owner;
-- inside the database:
REVOKE ALL ON SCHEMA public FROM PUBLIC;
ALTER SCHEMA public OWNER TO kiorly_<db>_owner;
GRANT USAGE ON SCHEMA public TO kiorly_<db>_runtime, kiorly_<db>_jobs;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO kiorly_<db>_runtime;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO kiorly_<db>_runtime;
ALTER DEFAULT PRIVILEGES FOR ROLE kiorly_<db>_migrator IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO kiorly_<db>_runtime;
ALTER DEFAULT PRIVILEGES FOR ROLE kiorly_<db>_migrator IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO kiorly_<db>_runtime;
```
Passwords are not in SQL: set from the per-service secret inventory (name only recorded).

## Negative permission matrix (expected after the SQL; test with a verifier-created role mirroring the grants)
| Test | runtime | migrator | jobs |
|---|---|---|---|
| CREATE TABLE in schema public | deny (42501) | allow | deny |
| ALTER/DROP existing table | deny | allow | deny |
| SELECT/INSERT/UPDATE/DELETE own-domain table | allow | allow | per narrowed list |
| CONNECT to another kiorly_<db> | deny (3D000/42501) | deny | deny |
| CREATE SCHEMA | deny | deny (only owner) | deny |
| TRUNCATE | deny | allow | deny |
| USAGE on schema public | allow | allow | allow |

## Next (after design review)
1. Rehearse on a scratch instance (WS4 copy), run the negative matrix, record outcomes.
2. Then apply to TEST inside the approved maintenance window (cutover runbook WS7).
