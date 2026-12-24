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

## v2 — after design review 2003Z (CHANGES REQUIRED; addresses 1-10)
1. Migrator schema rights: `GRANT USAGE, CREATE ON SCHEMA public TO kiorly_<db>_migrator;`
2. Transfer existing objects: per database `ALTER TABLE/SEQUENCE/TYPE/FUNCTION ... OWNER TO kiorly_<db>_migrator` (incl. `_prisma_migrations`), with a before/after catalog count (tables, sequences, types, functions) + reverse `ALTER ... OWNER TO <old>` script for rollback.
3. Old per-database login role (dental, lab, passport, pharmacy, platform, radiology, split_marketplace, split_provider, split_platform): set `NOLOGIN` only after rollback acceptance; add a negative-matrix row (its CONNECT after NOLOGIN denied).
4. Jobs role grants: list the job-owned tables (outbox/inbox names from the code) and `GRANT SELECT, INSERT, UPDATE, DELETE` on those + sequences + default privileges to `kiorly_<db>_jobs`.
5. Functions: `ALTER DEFAULT PRIVILEGES FOR ROLE kiorly_<db>_migrator IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;` list SECURITY DEFINER functions and extensions found in the P0 query.
6. Schema public USAGE revoke for pharmacy, lab, radiology, dental, passport too; matrix row: each new identity cannot CONNECT to ANY other database on the instance.
7. Role naming: `<db>` = short name (marketplace, provider, platform) -> kiorly_marketplace_owner, kiorly_provider_migrator, kiorly_platform_runtime, etc. (not kiorly_kiorly_...).
8. Who runs the SQL: an admin role (postgres) runs it; if no true superuser, the admin needs membership in the migrator role for `ALTER DEFAULT PRIVILEGES FOR ROLE`.
9. Passwords: set from the secret store/secret manager, not in SQL text, shell history, or server statement logs (no literal passwords in psql commands).
10. Matrix additions: runtime cannot ALTER DEFAULT PRIVILEGES or CREATE ROLE; runtime can read `_prisma_migrations` only if a service needs it (default: no).
11. Rehearsal: run the negative matrix on a scratch COPY first, record outcomes, then TEST.

Review verdict recorded: CHANGES REQUIRED -> v2; next step = scratch rehearsal, then record the negative matrix results.
