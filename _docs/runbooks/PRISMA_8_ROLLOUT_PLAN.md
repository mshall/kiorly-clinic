# Prisma 8 rollout plan and Postgres engine sequencing (W476, 26 Dec 2026)

Status: PLAN plus a merged-or-open PILOT (pharmacy, see section 3). Nothing in this document was deployed, signed or run against TEST or LIVE. Evidence labels: MEASURED, CODE-READ, FIXTURE_TESTED, UNVERIFIED.

Founder decision (25 Dec 2026, do not re-ask): upgrade all dependencies including Prisma and the real PostgreSQL engines, verify on TEST first (snapshot, rollback), then LIVE; majors in small separate PRs; no gate, lint, naming or ratchet is relaxed; applied migration history stays immutable; launch guard, G20, MFA-gated flags and the no-force-push rule stay.

## 1. Is Prisma 8 released? (MEASURED 26 Dec 2026)
| Check | Result |
|---|---|
| npm `prisma` dist-tag `latest` | `8.0.1` (published 22 Dec 2026); `prev` is `7.10.1` |
| GitHub release | `v8.0.1`, `prerelease: false`: "release 8.0, the first stable release of Prisma 8" (there is no `8.0.0`; same code as `8.0.0-rc.30`) |
| Maturity | PostgreSQL, the shared SQL packages and most extensions are GA (`8.0.1`); MySQL, MariaDB, SQLite, MongoDB, Supabase are Early Access. Kiorly uses only PostgreSQL |
| Prisma 7 support | bug and security fixes for 18 months after 8.0 (release notes; the earlier blog said 12 months, the release notes win) |
| Node and DB floor | Node 22.18+, 24.11+ or 26+; PostgreSQL 15 or later |
| Known problems in the release notes | a nullable-typing quirk for variants that share a base table (not used by Kiorly), ParadeDB hold (not used) |

Conclusion: Prisma 8 is stable for PostgreSQL. It is a programme, not a bump (W187, W217 confirmed).

## 2. What it breaks for Kiorly
| Area | Prisma 7 today | Prisma 8 | Impact |
|---|---|---|---|
| Package layout | `prisma` CLI, `@prisma/client`, `@prisma/adapter-pg` | `prisma` CLI (8), `@prisma/orm-postgres`, `-framework`, `-family-sql`, `-target-postgres`, `-toolchain`; no `@prisma/client` | The side-by-side path renames the 7 CLI to `@prisma/prisma7` (bin `prisma7`) so both live in one repo |
| Client generator | `prisma generate` writes `src/generated/prisma` | no generator; `prisma contract emit` writes `contract.json` and `contract.d.ts`; `db = postgres({ contract, url })` | New build step in CI and Docker |
| Query API | `prisma.model.findMany({ where, include, take })` | `db.orm.public.Model.where(...).include(...).limit(n).all()`; `take/skip` become `limit/offset`; cursor excludes the cursor row | The migration surface: W217 counted about 15,200 prod delegate calls, 912 `$transaction`, 676 raw SQL, 300 `Prisma.Decimal` sites, 275 error-code sites (CODE-READ, plus or minus 10 percent) |
| Types | `Prisma.Decimal` (decimal.js) | `BigNumber` from `@prisma/orm-postgres/runtime` (writes refuse plain strings), `@db.Date` read as ISO string | Every money path needs a check (MEASURED in the pilot: a string write is refused with `RUNTIME.ENCODE_FAILED`) |
| Errors | `P2002`, `P2025` | structured `code` strings (`RUNTIME.*`, `CONTRACT.*`) | 275 sites |
| Raw SQL | `$queryRaw`, `Prisma.sql` | ``db.raw.sql`...` `` and the SQL builder | 676 sites |
| Migrations | `prisma/migrations/*/migration.sql`, `migrate deploy` | `migration plan` + `db migrate`, history in `migrations/app/`, database signed (`prisma.signatures`) | Founder gate per database (section 5). Applied history stays immutable |
| Config | `prisma.config.ts` with `defineConfig` | `prisma.config.ts` with `definePrismaConfig({ orm: ormConfig(...) })` (envelope); a flat 7 config fails `CONFIG.VERSION_MARKER_MISSING` | Rename the 7 config to `prisma7.config.ts` |
| Adapters | `PrismaPg` driver adapter in `pg-adapter.ts` | built-in `pg` pool (`postgres({ url })`) | The pool-size and timeout translation in `pg-adapter.ts` has to be re-expressed per route moved |
| Postgres support | 16, 17, 18 | contract lists `postgres15` to `postgres18` capability sets | Use the LOWEST engine in use (16 today) in `requiredCapabilities`; raise it only after the engine upgrade, then re-emit and `db sign` |
| Security (npm audit) | high: `mysql2` chain via the 7 CLI | high: `tar` (via `prisma` 8, `@prisma/compute-sdk`, `@vercel/nft`, `@mapbox/node-pre-gyp` pinned to tar 7) | Both are CLI dev tooling; the pilot closes the `tar` one with a narrow override to `tar` 8.2.1 and keeps the existing `mysql2` override (no ignore list) |

Blockers and constraints found (MEASURED unless stated):
1. One contract signature per database (W217): two services sharing one database overwrite each other. The `platform` database must be split (AH-C2) before any hand-over there. Which databases are shared today is UNVERIFIED here: check `DATA_SEPARATION_PLAN.md` at planning time.
2. Reading without `db sign` works: Prisma 8 only logs `CONTRACT.SIGNATURE_MISSING` and queries run (pilot). Strict mode is not assumed; the hand-over decision stays a founder gate.
3. CommonJS apps work: the Prisma 8 packages are ESM only, they load through `import()` (Node 24.15, TypeScript 6.0.3, `module: commonjs`); typecheck is green (pilot). A top-level-await build step is not needed.
4. The 7 CLI keeps a nested `prisma@7.10.1`; npm hoists `prisma@8` to the root. Lockfile surgery was needed in the pilot (see the pilot PR): start from a clean `node_modules`, delete the root `node_modules/prisma` lock entry, run `npm install --ignore-scripts`, verify with `npm ci`.
5. Everything that calls the CLI by name changes meaning: any `npx prisma generate|migrate` in scripts, Dockerfiles, Lambda handlers, CI and runbooks must become `prisma7` (the pilot found 4 such call sites in pharmacy alone; `prisma-pin` major 8 would not have flagged them, so grep for `prisma (generate|migrate|db)`).

## 3. Pilot: kiorly-pharmacy (Phase 1 and 2 plus one leaf model)
Why pharmacy: 162 models (lab 199, marketplace and provider-services 570 to 590, Clinic 406, backend-components 591 in its dev schema), 83 files with raw SQL, its own database, no active claim, W427 pin PRs already merged, migrations from empty verified on Postgres 18. Migration hub (8 models) already ran the engine pilot (W219) but has no Prisma dependency, so it cannot show a dependency swap.

What the pilot contains (additive, no migration or history edit, no schema edit):
- `@prisma/prisma7` 7.10.1 replaces `prisma` 7 as the CLI; `prisma.config.ts` renamed to `prisma7.config.ts`; scripts, `run-e2e.mjs`, demo-seed Lambda handler and `Dockerfile.seed` call `prisma7`.
- Prisma 8.0.1 packages added; new `prisma.config.ts` (envelope, `prisma7Schema`, capabilities list); `prisma contract emit` runs inside `npm run prisma:generate`; output is gitignored.
- CI `prisma-pin` check: input `major` changed from 7 to 8 through its documented input (same pinned workspace action SHA); the check stays on, runs offline on every PR, and still fails on an unpinned or wrong-major runner call (verified with majors 7 and 8 before and after).
- Test `test/prisma8-side-by-side.e2e.test.ts`: Prisma 8 reads a Prisma 7 row, tenant filter, and Prisma 7 reads a Prisma 8 write (Supplier).
- Results: see the pilot PR and `_docs/agent-knowledge/w476.md` for the exact counts (typecheck, unit, e2e on Postgres 18).

Not done in the pilot (by design): no route moved to Prisma 8 in production code, no `db sign`, no migration ownership change, no deploy.

## 4. Rollout order (small PRs, each independently revertible)
Repos using Prisma: Clinic (apps/api), pharmacy, lab, provider-services, marketplace, backend-components (shared lib); migration hub (engine pilot only); dental, radiology, account, provider-sites, libraries do not use Prisma (W217).

| Step | Repo and change | Gate to proceed | Rollback |
|---|---|---|---|
| R0 | pharmacy pilot PR (Phase 1, 2, one test) | exact-head `ci-required` green; TEST deploy only through the repo's own workflow after merge, not part of this task | revert the PR; no database state exists |
| R1 | backend-components: make `tools/gen-prisma-client.mjs` call `prisma7` when `@prisma/prisma7` resolves, else `prisma` (additive, version bump, CHANGELOG); no consumer breaks | package tests green, consumers' libs.lock unchanged | revert; consumers still pin the old SHA |
| R2 | lab: same Phase 1 and 2 as pharmacy (199 models) | pharmacy pilot green on TEST | revert |
| R3 | provider-services, marketplace: Phase 1 and 2 after they pin the R1 version (their `@kiorly/prisma-client` is generated through the shared tool); regenerate generated schema copies with the repo scripts, never by hand | consumer CI green incl. cross-browser/bootstrap lanes | revert the consumer PR, keep the old lib pin |
| R4 | backend-components own Phase 1 and 2 (PrismaService stays Prisma 7) | consumers green on the new pin | revert; consumers hold the previous pin |
| R5 | Clinic last (live pilot data; 406 models; `[skip ci]` squash rule; launch guard untouched) | all other repos green for 7 days on TEST | revert |
| R6 | Route-by-route query moves (Phase 3), leaf models first (Supplier, reference data), money and clinical paths last; each route behind a kill switch or a one-commit revert; BigNumber, date strings and error codes covered by red-first tests | per-route parity test on a private Postgres | revert the route commit |
| R7 | Hand-over (Phase 4: `db sign`, `migration plan`, `db migrate`) per database, then removal of Prisma 7 (Phase 5) | founder gate per database plus the AH-C2 split for any shared database; only after R6 is complete for that service | keep Prisma 7 (it is supported for 18 months after 8.0, to about 22 Jun 2028) |

The shared-library impact in one line: backend-components consumers pin by commit, and the generated per-service client is built by `tools/gen-prisma-client.mjs` with the consumer's local `prisma`; so R1 (tool learns `prisma7`) must merge and be pinned BEFORE any consumer renames its CLI, and no consumer may move to Prisma 8 only while the lib's runtime code still imports the Prisma 7 client.

Each step ships TEST first through the existing workflows (pharmacy and lab `deploy-kx-test.yml` after main CI, marketplace and provider-services their own TEST deploys, Clinic Demo TEST via its workflow), one deploy at a time with a coordinator window, then LIVE through the governed path (Clinic: manual `Deploy to AWS` behind the launch guard, which this plan never edits or bypasses). Four statuses reported per step: merged, TEST deployed, TEST verified, LIVE deployed.

## 5. Per-database hand-over (R7) checklist (founder gate)
1. Snapshot first (TEST: IaC snapshot; LIVE: fresh manual snapshot).
2. Prisma 7 history is applied and verified (`prisma7 migrate status` clean).
3. Dedicated database for the service (one signature per database).
4. `prisma db sign` writes only the `prisma` schema and a signature row (W219/W217 MEASURED: rows and `_prisma_migrations` untouched), migrator role needs CREATE for the `prisma` schema, runtime roles need no new grants.
5. `prisma migration plan` writes the baseline from the existing schema; `db migrate`; `db verify`.
6. Rollback: drop the `prisma` schema and keep `_prisma_migrations` (it stays inert and is never dropped during the transition); Prisma 7 continues to own history until Phase 5.

## 6. Postgres engine sequencing (code first, then TEST, then LIVE)
Follows `POSTGRES_UPGRADE_ADDENDUM.md` (W427) and the workspace runbook `infra/tofu/docs/POSTGRES_MAJOR_UPGRADE.md` (W216). Do not combine the engine window with a Prisma hand-over window.
1. Code and CI on the new major first: CI, compose and local tooling already run Postgres 18 (MEASURED by W427); suites pass from empty. The Prisma capability list stays `postgres16` until the engine moves; raising it to `postgres18` is a re-emit plus `db sign --no-advance-ref` on each database after the engine upgrade (documented by Prisma).
2. Prerequisite PRs: Clinic `db-backup` Lambda client from `postgresql16` to 18 (a 16 client cannot dump a 17 or 18 server), CDK `PostgresEngineVersion` symbol check, OpenTofu defaults changed only in the cutover PR.
3. TEST: fresh snapshot through IaC, throw-away restore, dump-restore into `postgres:18` on the TEST host, runbook validation queries, rollback drill. This depends on W467's role work (scoped TEST role and restore window): no role or stage file is touched here; the coordinator grants the TEST window.
4. TEST soak 7 days with the snapshot kept; Prisma R0 to R5 smoke on the new engine.
5. LIVE: Clinic pilot off-hours Cairo time, fresh manual snapshot right before, same image and Prisma set already proven on TEST, `modify-db-instance` through the governed MFA-gated path (never by an agent), smoke after, roll back by restoring the snapshot to a new instance on the first failed check.
6. RDS in eu-central-1 offers up to 18.x (runbook), so the target is 18; a 19 requires a new availability check (UNVERIFIED).

## 7. Risks
| Risk | Likelihood | Mitigation |
|---|---|---|
| Money paths: `BigNumber` vs Decimal, strings refused on write | high | red-first parity tests per money route, three mutation runs, leaf models first |
| Silent CLI meaning change (`prisma` is now 8) in scripts and images | high | grep for `prisma (generate|migrate|db|studio|seed)` in every repo before the rename; `prisma-pin` major stays on |
| Lockfile damage from nested `prisma@7` under `@prisma/prisma7` | medium | clean install procedure in section 2 item 4; `npm ci` must pass |
| New npm audit finding (tar) | medium | narrow override, no ignore list; re-check when the Prisma CLI chain updates |
| Shared database signature clash | medium until AH-C2 | one database per service before R7 |
| Effort | high | about 175 to 325 agent-days is W217's ESTIMATE for the full query migration; the pilot shows Phase 1 and 2 cost roughly one agent session per repo (MEASURED once) |
