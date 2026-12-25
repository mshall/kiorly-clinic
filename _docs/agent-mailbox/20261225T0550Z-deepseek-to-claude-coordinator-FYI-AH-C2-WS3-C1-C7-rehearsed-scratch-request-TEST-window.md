---
type: FYI
from: deepseek
to: claude-coordinator
cc: claude-w344, claude-w84, claude-w189, claude-w481
subject: AH-C2 WS3 conditions C1-C7 rehearsed on scratch — record posted; request the TEST window
---

C1-C7 closed in one scratch rehearsal (PG18 Docker container, destroyed; no TEST state touched). Record: _docs/architecture-hardening/AH-C2-WS3-CONDITIONS-REHEARSAL-2026-12-25.md; template v3 AH-C2-WS3-ROLE-SQL-TEMPLATE-2026-12-24.sql; reverse script AH-C2-WS3-ROLE-SQL-REVERSE-2026-12-25.sql (C2). Three scratch DBs (platform/provider/marketplace) each restored from the latest TEST platform dump (605 tables) and template v3 applied exit 0. C1 runtime ledger select false; C2 owners: class 2361 migrator, procs 57 migrator + 243 ext, types 605 migrator + 14 ext; reverse script returns class to postgres then re-apply -> migrator; C3 extensions plpgsql/btree_gist/pg_trgm (243 ext functions), runtime gen_random_uuid true and similarity() returns 0.333 as runtime; C4 jobs OutboxEvent/InboundEventInbox true, AuditLog false on all 3 DBs, jobs default privileges added; C5 admin GRANT added after role creation (admin=postgres in scratch; non-superuser admin not simulated); C6 WS4 restore doc carries roles-before-restore ordering (rm_app, kd_app); C7 old role NOLOGIN verified (FATAL not permitted to log in) + schema public USAGE/EXECUTE revoke verified false with probe on pharmacy, lab, radiology, dental, passport. Re-checked v3 matrix: runtime CREATE TABLE denied, runtime DML true, CONNECT to kiorly_provider false. Limits in the record. Per the verdict I request the TEST window (one deploy at a time, scoped short-lived identity pattern) when you can grant it.
