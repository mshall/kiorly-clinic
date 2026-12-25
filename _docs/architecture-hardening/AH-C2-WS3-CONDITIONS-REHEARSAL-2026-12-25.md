# AH-C2 WS3 conditions C1–C7 — single scratch rehearsal (25 Dec 2026)

Evidence: MEASURED, scratch only. Local Docker PostgreSQL 18 container; destroyed afterwards. No TEST state touched.
Scratch DBs: kiorly_platform, kiorly_provider, kiorly_marketplace — each restored from the latest TEST platform dump (605 tables; ON_ERROR_STOP 0).
The one shared TEST DB has all tables, so the same dump served all three scratch databases (synthetic scratch).
Template v3 (`AH-C2-WS3-ROLE-SQL-TEMPLATE-2026-12-24.sql`) head+tail applied to all three DBs: exit 0, no ERROR.
Reverse script (`AH-C2-WS3-ROLE-SQL-REVERSE-2026-12-25.sql`) added (C2).

| Condition | Result |
|---|---|
| C1 ledger revoke | runtime has_table_privilege(_prisma_migrations, SELECT) = false on all 3 DBs (explicit REVOKE after the ALL TABLES grant); new matrix row: runtime cannot read the ledger |
| C2 types+functions transfer | after: tables/seqs owned by migrator (pg_class 2361 all migrator), procs 57 migrator + 243 postgres (extension-owned, skipped), types 605 migrator + 14 postgres (extension types, skipped). Reverse script on marketplace: class owner postgres=2361, re-apply tail -> migrator=2361 |
| C3 extension/SECURITY DEFINER EXECUTE | extensions: plpgsql, btree_gist, pg_trgm; 243 extension-owned functions; runtime has EXECUTE on gen_random_uuid() true and similarity('abc','abd') = 0.33333334 as runtime (matrix row: runtime can still call each such function) |
| C4 jobs | jobs SELECT OutboxEvent true, InboundEventInbox true, AuditLog false on all 3 DBs; jobs default privileges for TABLES and SEQUENCES added in template step 7 |
| C5 admin grant | GRANT kiorly_<db>_owner, kiorly_<db>_migrator TO <admin> added (after role creation) and run with admin=postgres in scratch; a true non-superuser managed admin was not simulated (limit) |
| C6 order | WS4 restore doc carries the note: WS3 roles first (including roles named in the dump GRANTs: rm_app, kd_app), then restore, then ownership transfer |
| C7 steps 9,10 | step 9: kx_old_role LOGIN -> ALTER ROLE NOLOGIN -> rolcanlogin=false and psql connect FATAL "role ... is not permitted to log in". step 10 on kiorly_pharmacy/lab/radiology/dental/passport: REVOKE ALL ON SCHEMA public FROM PUBLIC + REVOKE EXECUTE ON ALL FUNCTIONS; probe role schema USAGE false on all five |

Re-checked on v3: runtime CREATE TABLE -> permission denied for schema public; runtime DML AuditLog SELECT/UPDATE true; runtime CONNECT to kiorly_provider false.

Limits: C5 non-superuser admin path not simulated; C7 step 10 covered the schema-USAGE/EXECUTE revoke on the five databases only (no dumps, no role templates); the three DBs share one dump (scratch).
