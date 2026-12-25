# Postgres 16 to 18 upgrade: addendum and per-repo major-upgrade plan (W427, 25 Dec 2026)

Status: PLAN ONLY. Nothing here was executed. No TEST, LIVE, snapshot, database or AWS call was made. Evidence labels: MEASURED, CODE-READ, UNVERIFIED.

Canonical runbook (do not duplicate): workspace `infra/tofu/docs/POSTGRES_MAJOR_UPGRADE.md` (W216, PR 568): target 18 (RDS eu-central-1 offers up to 18.7, no 19), TEST host method (dump and restore into a new data directory), RDS in-place method with a manual snapshot first, validation queries, rollback. Founder decision 25 Dec 2026: upgrade all dependencies including real Postgres, verify on TEST first (snapshot, rollback), then LIVE through the governed path.

## 1. Gaps found against the runbook (CODE-READ main, 25 Dec 2026)
| # | Gap | Why it matters | Action before the window |
|---|---|---|---|
| 1 | Clinic `infra/lambda/db-backup/Dockerfile` installs a `postgresql16` client | `pg_dump` 16 refuses a server 17 or 18 (version mismatch): backups would fail the moment the engine moves | Move the Lambda image to a `postgresql18` client in its own small PR; verify with a dump of a PG 18 throw-away container; ship before or with the engine change |
| 2 | Clinic CDK `PostgresEngineVersion.VER_16` twice in `infra/src/kiorly-clinics-management-stack.ts` (instance and parameter group) | Parameter-group family cannot change in place; `VER_18` must exist in the pinned `aws-cdk-lib` (UNVERIFIED) | Check the symbol in the pinned CDK version at plan time; create the `postgres18` family group first |
| 3 | OpenTofu `engine_version` defaults `"16"` (product-stack, envs pilot, prod and test, clinic tfvars) | A default left on 16 re-plans the instance back | Change defaults and tfvars in the same PR as the cutover, never earlier |
| 4 | Workspace deploy compose `postgres:16-alpine` | An image-tag-only bump crash-loops (16 data directory) | Stays on 16 until the runbook section 6 cutover PR |
| 5 | restore-verify tooling and any `pg_restore` in scripts | Client major must be at least the dump major | Pin the client image to 18 in the rehearsal |
| 6 | TEST rehearsal needs the scoped TEST restore roles (W395 T-02 and the D-T evidence from W415) | Without them no snapshot or restore drill can run | Coordinator grants a TEST window and confirms the roles exist; agents never create roles or keys |

CI and dev are already on 18 in every public repo (MEASURED in the W427 inventory); the application suites therefore already run against 18.

## 2. Order of operations (all gated, one step at a time)
1. Prerequisite PRs (additive, no data): gaps 1, 2 (check only), 5.
2. TEST host rehearsal: restore the latest dumps into a throw-away `postgres:18-alpine` container, compare the runbook section 7 queries, no change to live containers (needs the coordinator's written go and a TEST window).
3. TEST cutover in a named off-hours window with the section 5 snapshot and the section 10 rollback (second written go).
4. TEST soak 7 days, snapshot kept.
5. RDS rehearsal: restore the latest automated snapshot of the Clinic pilot to a new throw-away instance, upgrade that copy, run validation. No change to the live instance.
6. LIVE (Clinic pilot, real data): only with a fresh manual snapshot immediately before, the same Prisma and image set already proven on TEST, smoke after, rollback by restoring the snapshot to a new instance. The `modify-db-instance` call is made through the governed MFA-gated path, never by an agent. Data backfills, rewrites and deletes stay founder-gated.

## 3. Major upgrades per repo (plan only; nothing started)
| Item | Repos | State and plan |
|---|---|---|
| Prisma 7.10.1 to 8 | Clinic, marketplace, provider-services, pharmacy, lab, backend-components | PINNED (Prisma pin check is an always-on CI step). Not a version bump: new client and query API and migration engine (W187, W217 study). Needs a founder-approved programme with a side-by-side path; suggested order backend-components, provider-services, lab, pharmacy, marketplace, Clinic last (live pilot). Independent of the Postgres upgrade: do not combine the two in one window |
| TypeScript 6.0.3 to 7.1.2 | 10 lockfiles | HELD: typescript-eslint peer range, tsup 9 declaration step, openapi-typescript. W335 owns the declaration-emit replacement; re-check when typescript-eslint publishes TS 7 support |
| Expo SDK 58 matrix (React Native 0.89, reanimated 4.9, worklets 0.15, webview 17, async-storage 3, Babel 8) | business-mobile, marketplace mobile | HELD: moves only with an Expo SDK upgrade; a device matrix is required, UNVERIFIED without devices |
| preact 11 | provider-services | Major; needs a visual check of the site renderer before merge |
| fast-check 5 | marketplace | Unused or lightly used; do with the next test-touching PR |
| Node floor | Clinic `engines.node >=24`, site-renderer `>=24`, three CI workflows on Node 24 | Safe class but touches package.json and guard workflows; needs the owners' nod |
| pay-contract lockfile | pay-contract | No `package-lock.json` in main: commit one (reproducibility), owner decision |

## 4. Security posture summary (counts only; details are private)
`npm audit` over 20 lockfiles in 15 public repos: 0 critical, 16 high, 36 moderate, 2 low. All high findings sit in the Prisma 7 CLI chain or Expo test tooling and have major-only fixes; the moderate ones are one test-runner family in two repos where npm offers only a downgrade. No ignore lists or overrides were added to hide any finding. One low finding with an in-range fix was handled by a separate PR.
