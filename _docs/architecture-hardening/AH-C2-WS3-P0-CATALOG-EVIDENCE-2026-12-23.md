# AH-C2 WS3 P0 — TEST catalog evidence (read-only, 23 Dec 2026)

Evidence label: MEASURED (read-only psql via SSM on the TEST postgres container, instance i-0823d9ef0bcda4a52; no write, no credential output). Query path: `docker exec kx-test-postgres-1 psql -U postgres -Atc "<query>"`.

## Databases and owners
```
dental|dental
lab|lab
passport|passport
pharmacy|pharmacy
platform|platform
radiology|radiology
split_marketplace|split_marketplace
split_platform|split_platform
split_provider|split_provider
```
`postgres` is the only superuser role.

## Roles (rolsuper|rolcreatedb|rolcreaterole|rolcanlogin)
```
dental|false|false|false|true
kd_app|false|false|false|false
lab|false|false|false|true
passport|false|false|false|true
pharmacy|false|false|false|true
platform|false|false|false|true
postgres|true|true|true|true
radiology|false|false|false|true
rm_app|false|false|false|false
split_marketplace|false|false|false|true
split_platform|false|false|false|true
split_provider|false|false|false|true
```
Finding: there is ONE login role per database and it is the database owner — no separate migrator vs runtime identity yet.

## Database ACL (datacl)
```
dental|{dental=CTc/dental}
lab|{lab=CTc/lab}
passport|{passport=CTc/passport}
pharmacy|{pharmacy=CTc/pharmacy}
radiology|{radiology=CTc/radiology}
```
Finding: no PUBLIC CONNECT/TEMP entry on these databases (PUBLIC revoked at database level).

## public schema ACL (nspacl), per database
```
pharmacy|{pg_database_owner=UC/pg_database_owner,=U/pg_database_owner}
lab|{pg_database_owner=UC/pg_database_owner,=U/pg_database_owner}
radiology|{pg_database_owner=UC/pg_database_owner,=U/pg_database_owner,rm_app=U/pg_database_owner}
dental|{pg_database_owner=UC/pg_database_owner,=U/pg_database_owner,kd_app=U/pg_database_owner}
passport|{pg_database_owner=UC/pg_database_owner,=U/pg_database_owner}
```
Finding: PUBLIC (=) still has USAGE on schema public in all five (postgres default). kd_app / rm_app additionally have USAGE.

## Gaps this confirms for WS3 (role design)
1. No separate migration identity: the DB owner role is the runtime role.
2. PUBLIC schema USAGE is not revoked (only database-level PUBLIC was revoked).
3. No per-database runtime role distinct from owner; no jobs role.

Next: WS3 idempotent role SQL (owner / migrator / runtime / jobs per DB; REVOKE PUBLIC on schema USAGE and CREATE; default privileges; negative permission test matrix).
