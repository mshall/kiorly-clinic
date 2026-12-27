-- W553 (AH-C2 N6): rollback of providersplit-roles-apply.sql. Ownership returns to the old login role kiorly_provider (as AH-C2-WS3-ROLE-SQL-REVERSE-2026-12-25.sql), the new LOGIN roles
-- lose LOGIN (they are never dropped: no DROP in any document), the bridge membership ends. Run as the host superuser connected to kiorly_provider, in one transaction.
\set ON_ERROR_STOP on
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT schemaname, tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE %I.%I OWNER TO kiorly_provider', r.schemaname, r.tablename);
  END LOOP;
  FOR r IN SELECT sequence_name FROM information_schema.sequences WHERE sequence_schema = 'public' LOOP
    EXECUTE format('ALTER SEQUENCE public.%I OWNER TO kiorly_provider', r.sequence_name);
  END LOOP;
  FOR r IN
    SELECT t.typname FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname = 'public' AND t.typtype IN ('e','d','b')
      AND NOT EXISTS (SELECT 1 FROM pg_type a WHERE a.typarray = t.oid)
      AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.classid = 'pg_type'::regclass AND d.objid = t.oid AND d.deptype = 'e')
  LOOP
    EXECUTE format('ALTER TYPE public.%I OWNER TO kiorly_provider', r.typname);
  END LOOP;
  FOR r IN
    SELECT p.oid::regprocedure AS sig FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.classid = 'pg_proc'::regclass AND d.objid = p.oid AND d.deptype = 'e')
  LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO kiorly_provider', r.sig);
  END LOOP;
END $$;
ALTER SCHEMA public OWNER TO kiorly_provider;
ALTER DATABASE kiorly_provider OWNER TO kiorly_provider;
-- D1 reverse (follow-up of the default-privileges fix): remove the function default privileges the apply file set; the built-in default (PUBLIC may execute) applies again. Safe when absent.
ALTER DEFAULT PRIVILEGES FOR ROLE kiorly_provider_migrator GRANT EXECUTE ON FUNCTIONS TO PUBLIC;
ALTER DEFAULT PRIVILEGES FOR ROLE kiorly_provider GRANT EXECUTE ON FUNCTIONS TO PUBLIC;
ALTER DEFAULT PRIVILEGES FOR ROLE kiorly_provider_migrator IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM kiorly_provider_runtime, kiorly_provider_jobs;
ALTER DEFAULT PRIVILEGES FOR ROLE kiorly_provider IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM kiorly_provider_runtime, kiorly_provider_jobs;
REVOKE kiorly_provider_migrator FROM kiorly_provider;
ALTER ROLE kiorly_provider_migrator NOLOGIN;
ALTER ROLE kiorly_provider_runtime NOLOGIN;
ALTER ROLE kiorly_provider_jobs NOLOGIN;
SELECT 'reverse_owner' AS k, c.relkind::text AS kind, pg_get_userbyid(c.relowner) AS owner, count(*) AS n
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relkind IN ('r','S','p') GROUP BY 2, 3 ORDER BY 2, 3;
