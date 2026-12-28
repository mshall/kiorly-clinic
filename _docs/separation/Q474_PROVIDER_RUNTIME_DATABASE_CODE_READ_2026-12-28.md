# Q-474: which env file and database the running `platform-provider` uses on TEST (CODE_READ, 28 Dec 2026)

Read-only analysis. No AWS, SSM, TEST contact or workflow run. Names only; no URL or credential value was read or printed. Runtime state on the host is UNVERIFIED by construction; the one MEASURED runtime line is the Q-381 `provsnap` read of 11:27Z.

## Verdict
Both facts are true, because two different env files are read by two different consumers:
- The running `platform-provider` container loads `/opt/kx/env/platform.env` first and then the optional `/opt/kx/env/provider-database.env` (later file wins), so after the 26 Dec cutover its `DATABASE_URL` names `kiorly_provider` (runtime role `kiorly_provider_runtime`).
- The Provider migrate wrapper loads ONLY `/opt/kx/env/platform.env` (database `platform`) and never `provider-database.env`. That is why the dry-run printed `database=platform ... SKIPPED_SHARED_LEDGER`.

## Evidence
| # | Statement | Source (file:line) | Label |
|---|---|---|---|
| 1 | `platform-provider` `env_file` = `platform.env` then `provider-database.env` with `required: false`; the later file wins; file absent = shared `platform` | workspace `infra/tofu/deploy/compose/docker-compose.yml` `origin/main` lines 118-129 (comment 124-125) | CODE_READ |
| 2 | `provider-database.env` is written only by the cutover helper: `DATABASE_URL` for database `kiorly_provider`, role `kiorly_provider_runtime` | workspace `infra/tofu/deploy/host/kx-provider-split-env.sh:19,28,57` | CODE_READ |
| 3 | The cutover was applied on TEST; `switch-verify` ended `role=kiorly_provider_runtime database=kiorly_provider`, `platform-api` still `platform` | `_docs/separation/AH_C2_TEST_DATABASE_SPLIT_PLAN_2026-12-25.md:330`; `AH_C2_EVIDENCE_C01_C05_2026-12-27.md:32` | MEASURED 26 Dec (historical) |
| 4 | `view=provsnap` reads the effective value from the running container (`docker exec <platform-provider> printenv DATABASE_URL`, name part only), so it is the runtime name, not a configured or intended one. Result `provider_database_name=kiorly_provider` | `infra/tofu/live/staging/frankfurt/agent-roles/dbsplit.tf:84`; result in `AH_C9_C10_TEST_SNAPSHOT_SOURCE_Q381_2026-12-28.md:85` | MEASURED 28 Dec 11:27:25Z |
| 5 | Migrate wrapper: `docker run --env-file /opt/kx/env/platform.env ... node scripts/provider-migrate.mjs`; it takes `DATABASE_URL` from that file and prints only the database name | Provider `scripts/run-provider-migrate-on-host.sh:5,23`; `scripts/provider-migrate.mjs:88-91` | CODE_READ |
| 6 | Dry-run printed `database=platform ... SKIPPED_SHARED_LEDGER` | Provider workflow run 52295434723 (coordinator note `20261228T1400Z`) | MEASURED |
| 7 | `c20` counts `pay_ledger_guard_%` triggers on hardcoded `DB=kiorly_provider` (expected 14); the rolecheck SSM document embeds that script | `infra/tofu/live/staging/frankfurt/agent-roles/providersplit-roles-check.sh:7,59`; `providersplit-roles.tf:47` | CODE_READ |
| 8 | The Provider deploy workflow only builds, pushes and runs the migrate step; it renders no env file and the host still pulls `kx-test/platform` or `kx-test/provider` by tag | Provider `.github/workflows/deploy-kx-test.yml:1-4,149-152` | CODE_READ |
| 9 | Current host env files, current container `DATABASE_URL`, current trigger count | not read today | UNVERIFIED |

## Which database each check uses
| Check | Database | Env file |
|---|---|---|
| Running Provider service | `kiorly_provider` (rows 3, 4) | `platform.env` + `provider-database.env` |
| Provider migrate wrapper (dry-run and apply) | `platform` | `platform.env` only |
| `c20` rolecheck | `kiorly_provider` (hardcoded) | psql as superuser, no env file |
| C9/C10 dump (Q-381) | `platform` (`dumps/test/platform/2026-12-28.sql.gz`); `kiorly_provider` dump exists and was not read | n/a |

## Consequences
1. **Q-466 (15th table).** The migration `20271228900001` cannot reach `kiorly_provider` through the current wrapper, in dry-run or apply: it targets `platform`, where the ledger holds none of the Provider names, so it skips. `c20 = 14` stays correct until the migration runs on `kiorly_provider`. Do not prepare the 14 to 15 PR. Fix path (Provider repo request, then a coordinator window): the wrapper must also pass `--env-file /opt/kx/env/provider-database.env` after `platform.env` (later file wins) and use the MIGRATOR role, not `kiorly_provider_runtime` (DML only, no DDL; the runtime role cannot migrate). Because the helper writes the runtime role, the migrator DATABASE_URL needs its own credential source (`kiorly_provider_migrator_password` in the `postgres` bag, named in `providersplit-switch2-preflight.sh:21`); that choice is a coordinator or Provider decision. UNVERIFIED on the host.
2. **C9/C10 BEFORE scope (Q-385).** `platform` as the dump stands. Since the Provider writes to `kiorly_provider` (row 4), Provider-owned rows written after 26 Dec 2026 exist only there; `platform` copies are frozen at the cutover. Whether the `kiorly_provider` dump must be measured is a Q-385 scope ruling; keep it unread as a possibly protected dataset. Amend the Q-381 caveat from "UNVERIFIED" to "runtime name MEASURED as `kiorly_provider` at 11:27Z; migrate wrapper reads `platform` by design of its env file".
3. **Rolecheck `c20`.** It queries the right database for the running service. The earlier "c20 and the dry-run query different databases" is correct and expected, not an inconsistency in the service.

## Window request (read only, not run here)
One coordinator-window read: SSM `kiorly-test-provider-split-rolecheck view=catalog` (print the c20 count and `current_database()`), plus `view=provsnap` again (database name only) to confirm rows 4 and 9 on the day of the Q-466 decision.
