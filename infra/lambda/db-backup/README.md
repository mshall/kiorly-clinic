# db-backup Lambda image

`pg_dump` dumps any server up to its own major but not a newer one. The client major is the build argument `PG_CLIENT_MAJOR`
(default in the `Dockerfile`, mirrored in `pg-versions.json`). Default is **18**: safe for every server in use today (CI/dev 18, TEST host container 16, Clinic RDS 16).

- Guard: `node --test infra/lambda/db-backup/pg-client.test.mjs` fails when the client major is lower than any `serverMajors` entry, when the Dockerfile default differs from `clientMajor`, or when a major is hard-coded again.
- Changing a server major: raise it in `pg-versions.json` in the same PR as the engine change.
- Override for one build: `docker build --build-arg PG_CLIENT_MAJOR=17 .` (the guard checks the default, so also change `pg-versions.json`).
- Rollback: set `PG_CLIENT_MAJOR` back to 16 in the Dockerfile and `clientMajor` to 16 in `pg-versions.json` (only valid while no server is on 17 or 18), rebuild and redeploy the image; nothing else changes. No data, schema or infrastructure is touched by this change.
- Status: this image is built from `infra/lambda/db-backup` and is not referenced by the current CDK or OpenTofu stacks (pre-deploy backup is disabled, RDS automated backups remain). Verified by local build and a dump of throw-away PG 16 and PG 18 containers (MEASURED); not deployed anywhere.
