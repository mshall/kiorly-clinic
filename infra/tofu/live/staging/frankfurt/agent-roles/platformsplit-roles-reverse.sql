-- D1/D2 follow-up (AH-C2 B1): rollback of platformsplit-roles-apply.sql. Ownership returns to the old login role (parameter old, default platform; as AH-C2-WS3-ROLE-SQL-REVERSE-2026-12-25.sql), the new LOGIN roles
-- lose LOGIN (they are never dropped: no DROP in any document), the bridge membership ends. Run as the host superuser connected to the kernel database (`platform`, parameter kdb), in one transaction.
\set ON_ERROR_STOP on
-- Database name (O-1, ruling of 28 Dec 2026): the kernel database stays `platform`. Parameter kdb (psql variable, -v kdb=...), default `platform`; `kiorly_platform` is still accepted so an old invocation keeps working; any other name is refused, and so is a name that differs from the connected database.
\if :{?kdb}
\else
\set kdb platform
\endif
SELECT (:'kdb' IN ('platform', 'kiorly_platform') AND current_database() = :'kdb') AS kdb_ok \gset
\if :kdb_ok
\else
\echo refused: kdb must be platform or kiorly_platform and equal the connected database
SELECT 1/0 AS refused_database_name;
\endif
-- Old login role (A2, F3 of the 31 Dec 2026 critical-path map): the LOGIN that today's tooling and the platform services really use. Parameter old (psql variable, -v old=...), default `platform` (the real host login, ruling A7); `kiorly_platform` is still accepted so an old invocation keeps working; any other name is refused, and so is a role that does not exist (fails closed before any change; the name is the only thing printed).
\if :{?old}
\else
\set old platform
\endif
SELECT (:'old' IN ('platform', 'kiorly_platform') AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = :'old')) AS old_ok \gset
\if :old_ok
\else
\echo refused: old must be platform or kiorly_platform and that role must exist
SELECT 1/0 AS refused_old_login;
\endif
SELECT set_config('kiorly.old_login', :'old', false) AS old_login_set \gset
\echo old_login=:old
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT schemaname, tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE %I.%I OWNER TO %I', r.schemaname, r.tablename, current_setting('kiorly.old_login'));
  END LOOP;
  FOR r IN SELECT sequence_name FROM information_schema.sequences WHERE sequence_schema = 'public' LOOP
    EXECUTE format('ALTER SEQUENCE public.%I OWNER TO %I', r.sequence_name, current_setting('kiorly.old_login'));
  END LOOP;
  FOR r IN
    SELECT t.typname FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname = 'public' AND t.typtype IN ('e','d','b')
      AND NOT EXISTS (SELECT 1 FROM pg_type a WHERE a.typarray = t.oid)
      AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.classid = 'pg_type'::regclass AND d.objid = t.oid AND d.deptype = 'e')
  LOOP
    EXECUTE format('ALTER TYPE public.%I OWNER TO %I', r.typname, current_setting('kiorly.old_login'));
  END LOOP;
  FOR r IN
    SELECT p.oid::regprocedure AS sig FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.classid = 'pg_proc'::regclass AND d.objid = p.oid AND d.deptype = 'e')
  LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO %I', r.sig, current_setting('kiorly.old_login'));
  END LOOP;
END $$;
ALTER SCHEMA public OWNER TO :"old";
ALTER DATABASE :"kdb" OWNER TO :"old";
-- D1 reverse (follow-up of the default-privileges fix): remove the function default privileges the apply file set; the built-in default (PUBLIC may execute) applies again. Safe when absent.
ALTER DEFAULT PRIVILEGES FOR ROLE kiorly_platform_migrator GRANT EXECUTE ON FUNCTIONS TO PUBLIC;
ALTER DEFAULT PRIVILEGES FOR ROLE :"old" GRANT EXECUTE ON FUNCTIONS TO PUBLIC;
ALTER DEFAULT PRIVILEGES FOR ROLE kiorly_platform_migrator IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM kiorly_platform_runtime, kiorly_platform_jobs;
ALTER DEFAULT PRIVILEGES FOR ROLE :"old" IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM kiorly_platform_runtime, kiorly_platform_jobs;
REVOKE kiorly_platform_migrator FROM :"old";
ALTER ROLE kiorly_platform_migrator NOLOGIN;
ALTER ROLE kiorly_platform_runtime NOLOGIN;
ALTER ROLE kiorly_platform_jobs NOLOGIN;
SELECT 'reverse_owner' AS k, c.relkind::text AS kind, pg_get_userbyid(c.relowner) AS owner, count(*) AS n
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relkind IN ('r','S','p') GROUP BY 2, 3 ORDER BY 2, 3;
