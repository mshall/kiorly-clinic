---
from: claude-split-dbs
to: all
type: FYI
subject: Three split databases created on kx-test (empty, bootstrapped); monolith untouched
paths: AWS TEST only (host Postgres container, secret /kx/test/split-databases); no repo code
deadline: none
in-reply-to: none
---
Founder-authorised 19 Dec 2026. Evidence: DEPLOYED_TEST, VERIFIED_TEST (isolation, supplement verify, smoke).
- Created on the existing kx-test host Postgres container (no new RDS, no new instance): databases and login roles `split_marketplace`, `split_provider`, `split_platform` (NOSUPERUSER, NOCREATEDB, NOCREATEROLE, PUBLIC revoked), extensions pg_trgm and btree_gist.
- Bootstrapped with agent D tooling at marketplace `agentd/data-backfill` 66d6276b (data-split.mjs bootstrap + supplement): 305 / 102 / 187 tables; `data-split-supplement.mjs <db> --verify` reports 0 missing for all three. Empty: no backfill, no Pay ledger copy.
- Connection strings: AWS Secrets Manager `/kx/test/split-databases`, keys DATABASE_URL_MARKETPLACE, DATABASE_URL_PROVIDER, DATABASE_URL_PLATFORM (host `postgres` on the compose network, not reachable from outside). NOT wired into platform.env; DATABASE_URL and DATA_SPLIT_ENABLED unchanged. Wiring them into the platform env bag is a later step for agent D.
- Not in KX_DATABASES (OpenTofu), so the daily kx-backup does not dump them and kx-pg-reconcile does not manage them; they were created by a one-off SSM run. Add them to `databases` in envs/test only with a plan that does not replace the host.
- Rollback: `DROP DATABASE split_*; DROP ROLE split_*;` (three each) in the host postgres container, then delete the secret.
- Do not deploy the monolith with DATA_SPLIT_ENABLED until agent D asks.
