# AH-C2 TEST database split: repo-grounded plan (W534, 25 Dec 2026)

Author W534 (Claude, coordinator claude-coordinator). Status: **PLAN ONLY. Docs only. No AWS call was made, no database, role, secret, compose file or flag was touched, nothing was copied, dropped or deployed.** Scope: AWS TEST only. LIVE is out of scope and stays out until its own criteria and a founder decision (coordinator ruling 4, `DEPLOY_POLICY`: the AH-C2 split stays TEST-only until LIVE criteria are met and the founder approves the cutover).

Why this exists: W531 (`VERTICAL_BOOKING_P5_READINESS_2026-12-25.md`) found that on TEST the Marketplace and the Provider share ONE database (W467 MEASURED), so the P5 drop of the Marketplace `VerticalBooking` copy would delete owner data and cannot even be verified (parity script exit 3, migration guard refuses). P5 needs the Provider (and later the Marketplace) on separate databases first.

Labels: **MEASURED** (observed by an agent on TEST or a local container, source named), **CODE-READ** (read in `origin/main` at the heads below, not executed), **FIXTURE_TESTED**, **PROPOSED** (my design, not approved), **UNVERIFIED** (not observed). Public repo: no host, account id, principal, secret value or real data. Heads read: Clinic `1ae5c3cf`, workspace `origin/main` (infra under `infra/tofu`), marketplace `origin/main`, provider-services `origin/main` (all fetched 25 Dec 2026).

Sources: `AH-C2-db-independence-plan.md`, `AH-C2_INDEPENDENT_VERIFICATION_PLAN_2026-12-23.md` (the 15 criteria), `AH-C2-W267-CRITERIA-TRIAGE-2026-12-25.md` (latest state), `AH-C2-WS1..WS10` (ownership, ledger, roles, backup, outbox, CI, cutover, evidence map), `AH-C2-R1-REVIEW-2026-12-24.md`, the coordinator verdict `20261227T0710Z-...-ah-c2-design-gate-verdict`, `20271219T2000Z-claude-split-dbs-to-all` (the three empty `split_*` databases), W467/W395/W496/W531/W532 knowledge notes, marketplace `Docs/DATA_SEPARATION_PLAN.md`, workspace `infra/tofu/deploy/{compose,host}` and `infra/tofu/envs/test`.

## 0. Verdict in five lines

1. AH-C2 is **0 of 15 criteria MET**. W267 moved criterion 13 to PARTIAL (restore half) and the WS3 conditions C1 to C7 were closed on a scratch container (FIXTURE_TESTED, record `AH-C2-WS3-CONDITIONS-REHEARSAL-2026-12-25.md`); nothing exists on TEST yet.
2. **P5 only needs the Provider on its own database.** The Marketplace may keep the current shared database (`platform`) for the first cut: the P5 drop then runs against `platform`, while the owner table lives in the new Provider database, and the W531 parity script gets two different physical databases. The full three-database split (marketplace, provider, platform kernel) stays the AH-C2 target and is Phase 5 here.
3. Three empty databases `split_marketplace`, `split_provider`, `split_platform` already exist on the TEST Postgres (created 19 Dec by a one-off run, not in IaC, not backed up, MEASURED unused by W467). **They must not be reused**: they were bootstrapped from the marketplace-derived split schema (102 tables for provider), while the adopted Provider ledger (R1 review, coordinator verdict) is the five entries of `apps/api/prisma/migrations` (290 tables on a fresh database); applying one on top of the other fails with `relation already exists`. Leave them untouched; retiring them is a later, separate, founder-gated destructive step.
4. The additive first step is **create an empty Provider database plus role plus secret on the TEST host and add it to the backup list**. It is reversible and touches no existing data, **but I cannot execute it in this task** (section 8): no scoped identity that can run host-side SQL or edit the host list exists for it, and creating one needs the stage apply that earlier agents did with the long-lived standing principal, which my rules forbid. Owner and exact ask are in section 8.
5. A pure-code "dormant wiring" PR (optional env file for the Provider service, default off) is possible and safe, but it changes nothing observable until the database exists and a TEST release picks it up; I did not open it (reason in 5.3).

## 1. How TEST is wired today

| Item | Fact | Label |
|---|---|---|
| Host | ONE small ARM host runs everything with Docker Compose; `infra/tofu/deploy/compose/docker-compose.yml` plus the TEST override `compose/test/docker-compose.override.yml` (4 GB host, memory limits per service) | CODE-READ |
| Database engine | ONE PostgreSQL container (`postgres`, image `postgres:16-alpine`, data on the host volume, `max_connections=120`, `mem_limit 640m`); daily `kx-backup` dumps every name in `KX_DATABASES` to `dumps/test/<db>/<date>.sql.gz` in the backup bucket | CODE-READ |
| Databases (IaC) | `envs/test/terraform.tfvars`: `databases = ["platform","passport","pharmacy","lab","radiology","dental"]`. One role per database, equal to the database name, which is also its owner (`host/kx-pg-reconcile.sh`, idempotent on every deploy; password from the secret bag, never in tfvars) | CODE-READ |
| Databases (actual) | the six above plus `split_marketplace`, `split_provider`, `split_platform` (empty, one-row ledger copy each, not in `KX_DATABASES`, no daily dump, no `kx-pg-reconcile`) | MEASURED (W267 catalog evidence, W467, split-dbs FYI) |
| Marketplace services | `platform-api` (`KIORLY_SERVICE_ROLE=marketplace`, `JOBS_ENABLED=false`, `PRISMA_MIGRATE_ON_BOOT=true`) and `platform-jobs` (same image, `JOBS_ENABLED=true`, one instance). Both `env_file: /opt/kx/env/platform.env` | CODE-READ |
| Provider service | `platform-provider` (image `kx-test/provider`, `KIORLY_SERVICE_ROLE=provider`, `JOBS_ENABLED=true` on TEST, `PRISMA_MIGRATE_ON_BOOT=false`). **Same `env_file: /opt/kx/env/platform.env`**, therefore the same `DATABASE_URL` | CODE-READ |
| `DATABASE_URL` per service | all three containers hold `postgresql://platform:<pw>@postgres:5432/platform?schema=public` (password never printed here) | MEASURED (AH-B3 / WS3 P0, re-measured by W467 on 25 Dec: three containers, one database `platform`) |
| How the URL is built | `host/kx-render-env.sh` writes `/opt/kx/env/<product>.env` for every name in `KX_PRODUCTS` as `DATABASE_URL=postgresql://<product>:<pw>@postgres:5432/<product>?schema=public`, with the product secret bag (`/kx/test/<product>`) merged in; passwords come from the `postgres` secret (`<db>_password`, generated on the host by `host/kx-init-secrets.sh`, existing keys never changed) | CODE-READ |
| `KX_DATABASES`, `KX_PRODUCTS` | written once into `/etc/kx/host.env` by cloud-init; the host resource has `ignore_changes = [ami, user_data]`, so editing `databases` in tfvars does NOT change a running host. How `radiology` and `dental` were added on 3 Dec is not documented in the repo | CODE-READ; mechanism UNVERIFIED |
| Provider migrations | marketplace image migrates the shared ledger on boot of `platform-api` (231 migrations, 59 of them touch provider-owned tables, R1 finding 1). The Provider has `scripts/provider-migrate.mjs` (compose/deploy input `provider_migrate`, off by default): on a ledger that holds none of its names it does nothing (`SKIPPED_SHARED_LEDGER`); on an EMPTY own database it writes its five-entry ledger | CODE-READ (R1 review: MEASURED on a private PostgreSQL 18) |
| Roles of the workflow side | `kiorly-test-tofu-apply` (T-01, apply role) cannot call SSM (W467 MEASURED); `kiorly-test-backup-restore-read` (T-02, reads only `dumps/test/`); `kiorly-test-analytics-smoke` (T-05, runs only its fixed `kiorly-test-analytics-smoke-*` documents); T-06 trust updates for `kx-test-ci`. No role can run SQL or edit host files except by those fixed documents | MEASURED (W395, W467, W496) |
| Same defect, same cause | the Marketplace jobs relay drains Provider-owned outbox rows of the shared database and marks them DEAD (`no handler registered`), W467. A Provider database removes the cause for Provider rows (relay of the Provider reads only its own database) | MEASURED defect (W467), remedy (b) in its note |

Not found in any repo: the three `DATABASE_URL_*` split variables are NOT in `platform.env` ("not wired", split-dbs FYI), and `DATA_SPLIT_ENABLED` is unset (marketplace `DATA_SEPARATION_PLAN.md` section 5.1: unset means all three names resolve to `DATABASE_URL`). That marketplace switch is a single-service, three-zone mechanism; the AH-C2 and P5 need is service per database, which the Provider repo already supports with its plain `DATABASE_URL` (`apps/api/prisma.config.ts`, `provider-bootstrap.ts`: "own database (DATABASE_URL)").

## 2. Target

| Phase | Provider | Marketplace | Kernel (identity, flags, Pay ledger, audit, comms) | Criterion 1 |
|---|---|---|---|---|
| Today | `platform` | `platform` | `platform` | NOT MET |
| **Phase A (this plan, unblocks P5)** | **`kiorly_provider`**, own role | `platform` (unchanged) | `platform` (unchanged) | NOT MET (2 of 3 databases distinct is not 3) |
| Phase B (later, own design) | `kiorly_provider` | `kiorly_marketplace` | `kiorly_platform` | MET only after the verification plan's checks |

Rules for Phase A (PROPOSED, all inside the AH-C2 design already adopted):
- Same Postgres instance on TEST is acceptable. Required: separate database, separate login role and secret, own entry in the daily backup, independently restorable (WS4 restore rehearsal already shows a per-database dump restores alone).
- Names follow the verification plan: database `kiorly_provider`. Role and secret follow the host mechanism: the product name is the role name (`kiorly_provider`), so the existing scripts create `/opt/kx/env/kiorly_provider.env` and the secret key `kiorly_provider_password` without script changes (UNVERIFIED that a name with an underscore passes every script; the scripts only use it in `format('%I')`, `tr`, `jq` keys and an environment variable name, CODE-READ).
- Runtime identity: the first cut uses the owner role like every other TEST database (WS3 P0 finding: one login role per database equal to the owner). Splitting owner, migrator, runtime and jobs is the WS3 v3 template (`AH-C2-WS3-ROLE-SQL-TEMPLATE-2026-12-24.sql`, reverse script `...-REVERSE-2026-12-25.sql`) and is Phase A step 4, because the migrator needs the owner role first.
- The Provider ledger on the new database is exactly the five entries of `apps/api/prisma/migrations` (R1 verdicts 1 to 3). `prisma/split/` is a closed historical tree and is never run. No import of the 230 `platform` ledger names.

## 3. Data: what moves, what stays (by ownership)

Source of truth: marketplace `apps/api/boundaries/generated/model-databases.json` and `table-ownership.json` (declared owners), generated `table-database-map.json`. Counts by CODE-READ of `origin/main` today: **MARKETPLACE 299, PROVIDER 117, PLATFORM 170, ALL (replicated kernel) 5**. Provider schema view (WS1, MEASURED earlier on the provider schema): 116 to 117 owned, 5 kernel, 153 non-owned (all "transitional dependency" by default, 2 reclassified as accepted per-service copy: `AuditLog`, `CareFamilyGrant`).

| Class | Rows move to `kiorly_provider`? | How | Notes |
|---|---|---|---|
| PROVIDER-owned (117): booking core (`BookingIntent`, `BookingEvent`, ...), `VerticalBooking` (P4 owner table), `VerticalFormReceipt`, `VerticalPlanAcceptance`, provider directory and registry, onboarding, site models, vertical backends | **YES, copy** (the shared copy stays in `platform`, no delete) | per-table verbatim copy, parents before children, idempotent (`ON CONFLICT DO NOTHING`), count plus digest verify per table | tool candidates: marketplace `scripts/data-split-backfill.mjs run --group provider` (dry-run default, `verify`, group `rollback` that truncates only the TARGET); target columns must match the source columns: R1 finding 2 says a freshly migrated Provider database differs from the derived schema in 15 tables and one column, so the copy must name columns explicitly (UNVERIFIED, decided in the scratch rehearsal, section 6 step 1) |
| Replicated kernel (5): `OutboxEvent`, `InboxEvent`, `KvState`, `ReplicaRecord` and the fifth `ALL` entry | each database keeps its own; open `OutboxEvent` rows follow their aggregate | list the distinct open `aggregateType` values BEFORE the run (marketplace plan 6.6: types that are not a model name route to PLATFORM) | closes the W467 relay defect for Provider rows |
| PLATFORM-owned (170) and MARKETPLACE-owned (299), including the 153 non-owned models that exist in the Provider schema | **NO** by default | they stay authoritative in `platform`; the Provider reaches them through owner ports | the Provider code that still reads or writes one of these tables directly will hit an EMPTY table on `kiorly_provider`. That set is the real risk of the cutover and is measured, not guessed: boot the Provider against a copy holding only owned plus kernel data and run the smoke and G06 drills (section 6 step 3); every failing read is a defect to fix first, or the table is copied as a labelled read replica with an owner and an expiry (never silently) |
| Reference data the Provider needs at boot (for example flag definitions: its readiness check reads "its own database and flag definitions", compose comment on `platform-provider`) | decided by the same measurement | copy as replica rows only if the rehearsal proves the need | UNVERIFIED which |
| Pay ledger (20 tables, PLATFORM) | NO, never in Phase A | n/a | untouched; reconciliation criterion 9 stays for Phase B |
| Marketplace copies of Provider-owned tables left in `platform` after the copy (including `VerticalBooking`) | not deleted in Phase A | P5 removes exactly one of them later (separate gates) | until they are removed criterion 5 stays NOT MET |

No drop, truncate, delete or rename happens in `platform` in this plan. Sequence values (`last_value`) of every copied table are compared to the source and set to at least the source value on the target (verification plan section 4).

## 4. Non-destructive cutover (Phase A) with snapshot first and rollback

Preconditions (all must be true, recorded in the mailbox): window granted by the coordinator (one deploy and one infra apply at a time, TEST pre-approved by the founder 25 Dec); disk guard and load gate green; the scratch rehearsal of section 6 is PASS; `provider-migrate` dry-run on the new database shows `PLANNED 5`; a verified restore point exists.

| Step | Action | Reversible by | Evidence to record |
|---|---|---|---|
| 0 | Freeze: no TEST release of marketplace or provider; announce in the mailbox | lift the announcement | mailbox file |
| 1 | Snapshot: `pg_dump` of `platform` (custom format) from the host Postgres to the backup bucket plus the previous daily dump id; record size and sha256; prove restore of THAT dump into a scratch container with `restore-verify.mjs` (roles named in the dump GRANTs must exist first, WS4 C6) | keep it | dump id, checksum, `restore-verify` summary (MEASURED label only after it ran) |
| 2 | Create `kiorly_provider` (role, database, `REVOKE ALL FROM PUBLIC`, secret, password generated on the host, backup list entry) through the section 8 path | `DROP DATABASE` and `DROP ROLE` of the new, still unused objects (no data in them yet) | `pg_database` and `pg_roles` rows for the new names only |
| 3 | `provider-migrate --apply` (KX_ENV=test, empty target) from the Provider `migrate` image target | drop and recreate the empty database | `PROVIDER_MIGRATE status=APPLIED database=kiorly_provider`, ledger of 5 rows |
| 4 | Copy the PROVIDER group and the kernel rows (dry run first, then apply, then `verify`) | group `rollback` truncates the target only | per-table count and digest, sequence check, zero orphan foreign keys |
| 5 | Stop writes: `platform-provider` stopped (a held Provider is the write freeze; `platform-api` keeps serving reads through the owner ports, a Provider-down answer is a typed 503 by the B7 design). Re-run `verify` (delta since step 4 copied idempotently) | start the container again | counts equal |
| 6 | Point the Provider at the new database: add the optional env file for `platform-provider` after `platform.env` (later file wins), `DATABASE_URL` of `kiorly_provider`; release the SAME Provider image tag that ran before. `platform-api` and `platform-jobs` are not touched | remove the file and release again: the Provider reads `platform.env` as before (single switch, no code change) | container env database NAME only (never the URL), `/health/ready` 200 |
| 7 | Smoke, parity, two-service tests (section 7). Observe 24 h (W-watch: error rate, Provider outbox lag and DEAD count, job runs) | rollback below | evidence labels |

Rollback (R3, WS7: a connection switch alone is NOT enough once the Provider has written to the new database): TEST uses **write freeze with replay** (PROPOSED, the lowest-effort option of verification plan section 5 that the founder's TEST pre-approval allows): stop the Provider, replay every row of the PROVIDER group whose `updatedAt` is newer than the cutover time from `kiorly_provider` into `platform` with a newer-wins upsert, remove the env file, release the previous state. Gap: the only shipped replay tool is W532's `scripts/vertical-booking-replay.mjs` (one table, tenant-safe, guards). **A group-wide replay tool does not exist**; rollback acceptance (criterion 13 rollback half) is therefore NOT possible until one is built (owner section 8) or the coordinator accepts losing the TEST-only synthetic writes made after the cutover (a decision, not mine). The old data in `platform` is never changed, so every rollback is "go back and replay", not "rebuild".

The original shared database is never dropped, renamed or truncated in this plan (WS7 and verification plan section 3 item 10); a catalog snapshot hash before and after proves it.

## 5. Wiring changes, exactly

### 5.1 Infra (OpenTofu, workspace `infra/tofu/envs/test`)
Add `kiorly_provider` to `databases` in `terraform.tfvars`. Effect (CODE-READ): the stack module creates one more secret container (`secret_names = concat(var.databases, ["postgres","edge"])`) and passes the list to the module `database`; the running host does not change (`ignore_changes user_data`). Expected plan: small additions, 0 destroy (UNVERIFIED until a `tofu plan` under T-01 is read). **Must be read as a saved plan first; apply only under the scoped T-01 session.**

### 5.2 Host (needs a path, section 8)
`KX_DATABASES` and `KX_PRODUCTS` in `/etc/kx/host.env` must contain the new name so that `kx-init-secrets.sh` (password), `kx-pg-reconcile.sh` (role and database, `REVOKE ALL ... FROM PUBLIC`), `kx-render-env.sh` (env file) and `kx-backup.sh` (daily dump) pick it up on the next deploy. Because the host list is user-data only, someone has to append the name once on the host (idempotent, one fixed command).

### 5.3 Compose (workspace `infra/tofu/deploy/compose/docker-compose.yml`)
For `platform-provider` only: `env_file: [ /opt/kx/env/platform.env, { path: /opt/kx/env/kiorly_provider.env, required: false } ]`. The same optional-file form already exists for `platform-sites` (`required: false`). Default with no file: byte-for-byte the current behaviour (shared database). The file exists only after step 2 and is the "flag". This is the dormant wiring. **I did not open this PR** because (a) it only takes effect after step 2, which is blocked, (b) any merge to the workspace deploy tree can be picked up by the next TEST release in the shared window, and (c) the product env file would also be rendered for LIVE if the name were ever added to a LIVE list, so the PR must carry a TEST-only guard and its own negative test (`infra/tofu/deploy/scripts/test-deploy-guards.sh` pattern). It is a small follow-up once step 2 is scheduled; ask in section 8.

### 5.4 Provider code
No change needed: the Provider reads `DATABASE_URL`. The `no-copies` and Option B artifacts are untouched (immutable history).

## 6. Rehearsal first (no TEST window needed, agent-doable now)

On a scratch PostgreSQL 18 container (the WS4 pattern, delete afterwards, synthetic only):
1. Restore the latest TEST `platform` dump (T-02 read path as in `AH-C2-WS4-RESTORE-REHEARSAL-LATEST-DUMP-2026-12-25.md`); create the roles named in its GRANTs first.
2. Create an empty database, run `provider-migrate --apply` (expects 5 ledger rows, 290 tables), run the WS3 v3 template and its reverse once.
3. Copy the PROVIDER group and kernel rows from the restored `platform`; compare counts and digests; record every column mismatch.
4. Boot the Provider image against it and run: provider `scripts/smoke.mjs`, the W84 independence smoke (draft PR, NOT on provider main today: UNVERIFIED), the G06 drills, the 92-route parity smoke (AH-B3 evidence), and the two-service runbook (`docs/TWO_SERVICE_RUNBOOK.md`). List every query that touches a table that is empty there: this is the "provider read-set" of section 3.
5. Run W531's `vertical-booking-p5-parity.mjs` with source = the restored `platform`, target = the new database: it must NOT answer BLOCKED (different physical databases) and must pass.
6. Run W532's replay tool against a deliberately advanced copy to prove the one-table rollback path and size the missing group tool.
Pass criteria: zero errors at 2 to 5, every empty-table read either fixed or listed with an owner. Output goes to `_docs/separation/` and the private evidence store (never printed credentials).

## 7. Verification on TEST after the cutover (exact)

| Check | Command or evidence | Pass when | Criteria served |
|---|---|---|---|
| Distinct databases | read-only `SELECT datname, datdba::regrole FROM pg_database WHERE datname IN ('kiorly_provider','platform')` plus the database NAME (only) of each container's effective `DATABASE_URL` through a read-only document | `platform-provider` names `kiorly_provider`; `platform-api` and `platform-jobs` name `platform` | 1 (partial), 2 |
| Readiness | `/api/v1/health/ready` of each service through the edge | 200 for both, also with the other stopped (independent restart) | 11 |
| Provider ledger | `SELECT migration_name, finished_at, rolled_back_at FROM _prisma_migrations` on the new database | exactly the 5 names, checksum equals the file SHA-256, no unfinished row | 6, 7 |
| Smoke | provider `scripts/smoke.mjs`, the W84 independence smoke (draft, not on main), route parity (92 routes), G06 drills | same results as before the cutover | 11, 12 |
| Two-service tests | `docs/TWO_SERVICE_RUNBOOK.md` against the split (Provider with the Marketplace stopped, then the reverse) | typed 503 for the Marketplace-bound calls only | 11, 12 |
| Parity | `scripts/separation/vertical-booking-p5-parity.mjs --env test` (`P5_SOURCE_URL` = `platform`, `P5_TARGET_URL` = `kiorly_provider`, read-only session) | not BLOCKED, exit 0, attestation digest recorded | P5 G2 (TEST) |
| Reconciliation | `scripts/separation/restore-verify.mjs` or the section 4 methods of the verification plan over the PROVIDER group | counts, digests, sequences, zero orphan foreign keys | 8 |
| Negative permissions | the WS3 matrix against the new database (CONNECT to `platform` and to every other database denied for the new role) | every denied cell denied | 3 |
| Outbox | Provider outbox rows reach SENT, none DEAD with `no handler registered`; replay the 5 DEAD analytics rows W467 left (replay is safe by design) and re-run its smoke | count delta +3 for 3 fresh events | closes the W467 defect |
| Backup | next daily dump contains `dumps/test/kiorly_provider/`; restore of that single dump into scratch | restores alone | 13 (restore half), independence |
| Rollback | one rehearsal of section 4 rollback with synthetic post-cutover writes | no synthetic write lost | 13 (rollback half) |
| Catalog hash | before and after for `platform` | identical | non-destructive proof |

## 8. What needs permissions, owners and asks

Rules I follow: only the short-lived scoped `kiorly-test-*` identities; the founder authorised creating or adjusting such roles; never AdministratorAccess; never the default long-lived profile; never print credentials.

| # | Need | Why my task cannot do it | Owner and ask |
|---|---|---|---|
| N1 | A scoped identity that can run fixed, parameter-checked host documents for this split: `create-db` (create role and database, `REVOKE ALL FROM PUBLIC`, idempotent, refuses any name outside an allowlist of `kiorly_provider`, `kiorly_marketplace`, `kiorly_platform`), `append-host-list` (add the same names to `KX_DATABASES` and `KX_PRODUCTS`, idempotent) and `verify` (read-only catalog queries: names, owners, ACL, ledger rows, counts). No `DROP`, no arbitrary shell, no secrets. This is the T-05 pattern (W467, `analytics.tf`) as a new temporary role (for example T-08, session pattern `kx-split-*`, 3600 s, boundary, tags, review date) | T-01 cannot call SSM (MEASURED). Creating a role and its documents is an `agent-roles` stage apply, which W395, W405, W415, W467 and W496 ran with the standing principal for that one stage; I may not use it | **Coordinator or the founder**, or W467/W496 (they hold the stage state and the private `stage.sh`): either authorise one of them to add T-08 (plan read first, additive only, 0 destroy), or tell me explicitly that this one stage apply with the standing principal is allowed for me. **Founder only** if the temporary role is meant to outlive the founder's "delete afterwards" word (`delete-roles.sh`, W395) |
| N2 | `tofu plan` then apply of `databases += kiorly_provider` (one secret container) | needs the T-01 session, which is in W395/W405's hands; a plan must be read before apply | owner of the workspace `envs/test` stage (coordinator names it); the PR carries the plan output |  **W553 (26 Dec 2026): DONE on TEST, see section 15.**
| N3 | A TEST window (one deploy and one infra apply at a time) for sections 4 and 7 | coordinator lock | coordinator (TEST pre-approved by the founder: no founder ask) |
| N4 | Restore read path for the scratch rehearsal | T-02 exists (W395); the hardened module (workspace PR 573, row D-AF) is NOT applied; the host is write-only to the backup bucket by design (do not grant it read) | W267/W339 for PR 573; any agent may use T-02 with `kx-restore-*` sessions |
| N5 | R3 rollback mechanism decision and a group-wide newer-wins replay tool | not decided (WS7 outline only; W532 built the one-table tool) | coordinator decides R3; DeepSeek (AH-C2 lane) or W532 builds the tool; I propose "write freeze with replay" (section 4) | **W546 (25 Dec 2026): tool BUILT and merged** (provider-services PR 170, `1b51eca`, `scripts/provider-group-sync.mjs`, `docs/PROVIDER_GROUP_SYNC.md`; FIXTURE_TESTED 45 tests, 42 kill-mutations; MEASURED on a scratch restore of the latest TEST dump: 117 PROVIDER + 5 kernel tables, 11,913 rows copied and verified equal, rollback replay of injected writes applied and idempotent). R3 decision itself (write freeze with replay) still the coordinator's; UNVERIFIED on TEST, no host-side run path yet. |
| N6 | WS3 role SQL apply to the new database (owner, migrator, runtime, jobs) | the design gate is open since the 0710Z verdict, the TEST apply waits for a window and the scoped identity pattern | DeepSeek posted the request on 25 Dec 0550Z; coordinator grants the window; N1 supplies the path |  **W553 (26 Dec 2026): role split APPLIED on `kiorly_provider` (TEST), negative matrix MEASURED, see section 15.**
| N7 | Retire `split_*`, drop old Marketplace copies, retire the old login roles | destructive and irreversible: founder-gated (D-K style), also `P5b` | **Founder only**, later, never part of this plan |

## 9. First step decision (task part 2)

The only additive, reversible first step is "create the empty `kiorly_provider` database, role and secret on the TEST host, add it to the backup list" (sections 4 step 2, 5.1, 5.2). It needs no destructive action and touches nothing in LIVE. **It is blocked for this task by N1 and N2**, so I implemented nothing and opened no PR. The dormant compose wiring (5.3) is ready to write the moment N1 is granted; I would open it as a workspace PR with a TEST-only guard and a negative test, exact-head `ci-required`, merged before step 6 and after step 2, not earlier.

## 10. The 15 criteria: state today and the evidence needed

State is from `AH-C2-W267-CRITERIA-TRIAGE-2026-12-25.md` and the WS3 rehearsal records; nothing changed on TEST since. **MET: 0 of 15.** "A" = what Phase A (Provider split) adds; the criterion needs Phase B (all three databases) unless stated.

| # | Criterion | Today | Evidence needed (verification plan check) | Phase A adds | Blocked by |
|---|---|---|---|---|---|
| 1 | Three independent databases on TEST | **NOT MET** (6 product databases plus 3 empty unused `split_*`; since W536 also the EMPTY `kiorly_provider`, MEASURED 25 Dec, no service uses it yet) | 3 databases with distinct owners; every service names exactly its own database | 1 of the needed 3 distinct service databases | N1, N2, N3, then Phase B |
| 2 | Runtime credentials isolated | **NOT MET** (one login role per database equal to the owner; W536 added the login role and host-generated secret key for `kiorly_provider`, MEASURED; owner/migrator/runtime/jobs split not done) | per database owner, migrator, runtime, jobs roles; no service holds another database's secret | role plus secret for `kiorly_provider`; WS3 v3 apply | N1, N6 |
| 3 | Negative permission tests pass | **NOT MET** (scratch matrix equals design; FIXTURE_TESTED on PostgreSQL 18 only) | matrix run with each identity on TEST, every denied cell denied | the Provider rows of the matrix | N6 |
| 4 | All non-owned models accounted for | **NOT MET, PARTIAL** (153 non-owned classified as transitional by default; 3 contract) | independent recompute by a verifier script; every transitional model has an owner and an expiry | the "provider read-set" of section 3 gives the per-model reality | a Claude verifier (agent-doable now) |
| 5 | Zero unauthorized authoritative copies | **NOT MET** (`no-copies` ceiling 4 immutable artifacts under Option B; copies of Provider tables remain in `platform`) | catalog diff against the ownership manifest; non-owned tables empty or documented | none (copies stay until P5 and later removals) | Phase B, founder-gated removals |
| 6 | One active ledger per database | **NOT MET** (`platform` 233 rows MEASURED 25 Dec; `split_*` one-row copies; `kiorly_provider` has no ledger yet: step 3 `provider-migrate` not run) | per database one migration directory, no unfinished rows, checksums equal files | `kiorly_provider` = the 5-entry Provider ledger | N1, section 4 step 3 |
| 7 | Fresh install and upgrade pass | **NOT MET** (restore half proven locally) | on a scratch instance: fresh ledger and the restored dump plus new ledgers, `prisma migrate diff` exit 0, services boot | the Provider half (section 6 steps 1 to 4) | scratch rehearsal (agent-doable now); R1 finding 2 (15-table drift) must be explained |
| 8 | Data reconciliation passes | **NOT MET** (tool BUILT, FIXTURE_TESTED; MEASURED on six real dumps only against themselves) | pre-cutover copy versus the new databases: counts, digests, sequences, zero orphans | the PROVIDER group | N1, N3 |
| 9 | Payment ledger integrity | **NOT MET** | before and after sums, double entry, idempotency keys | none (Pay ledger stays in `platform`) | Phase B |
| 10 | Identity and consent integrity | **NOT MET** | ordered hash before and after | none | Phase B |
| 11 | Independent deployment demonstrated | **NOT MET, PARTIAL** (D01/D12/AH-C3 slice 1 merged) | each service deploys and rolls back alone, the other stays ready; database revoke test | the Provider alone and the Marketplace alone, on separate databases | N1, N3 |
| 12 | Marketplace-disabled Business E2E | **NOT MET, PARTIAL** (G06 business-level PARTIAL; W484, W510, W512 windows) | Business suite green with the Marketplace stopped and its database revoked | vertical booking with the Marketplace down (W531 G8) | N3 |
| 13 | Backup restore and rollback rehearsed | **NOT MET, PARTIAL** (restore half MEASURED on six dumps, repeated twice; `kiorly_provider` is in the daily backup list and a local dump of it works, MEASURED, but its first uploaded daily dump is UNVERIFIED) | rollback with injected post-cutover writes, RTO measured on the real host, comparison with live TEST | the Provider dump alone; rollback rehearsal | N4, N5 | **W546 update:** restore half re-MEASURED on the 25 Dec `platform` dump (3,582,593 bytes, sha256 `df7f7866...a98c`, restore 1.3 to 4.7 s on a workstation, `restore-verify` all PASS, whole drill about 6 s; workstation figure, NOT the host RTO). Rollback half: tool rehearsed on scratch only (MEASURED), NOT on TEST; criterion stays NOT MET until a TEST rollback rehearsal and a host-measured RTO. |
| 14 | CI passes without unjustified bypasses | **NOT MET, PARTIAL** (`no-copies` 4 under Option B) | every guard green at the exact head, negative controls red | none | CI owners |
| 15 | Independent verification | **PENDING** | signed report after 1 to 14 PASS | none | all above |

Phase A moves no criterion to MET by itself. What it does: makes P5 G2 (parity per environment) and G9 (independent deploy and recovery) measurable on TEST, which is why it comes first.

## 11. Residual risks (stated, not hidden)

- The Provider may read Platform- or Marketplace-owned tables directly (153 non-owned models in its schema). Until the rehearsal measures it, "own database" can break features. Mitigation: rehearsal first, typed readiness, rollback by file removal.
- R1 finding 2: the migrated Provider database differs from its derived schema in 15 tables and one column (expand-only history). A copy that assumes identical columns can fail or silently drop a column; the plan copies by explicit column list and compares.
- `host.env` editing is UNVERIFIED history (how radiology and dental were added). If the edit path differs from section 5.2, the daily backup of `kiorly_provider` would be missing: check the first dump explicitly (section 7, Backup).
- One Postgres instance still means one failure domain on TEST: acceptable for TEST by the WS7 text, not for LIVE.
- Provider and Marketplace images run different migration owners on different databases after Phase A, but the Marketplace ledger (231) still creates Provider-owned tables in `platform` (R1 finding 1) until Phase B.
- LIVE topology (are Provider and Marketplace on one database there?) is UNVERIFIED and not examined; the answer must be recorded before any LIVE step (W531 section 3.5).

Checkpoint (global operating policy): objective AH-C2 TEST split plan; state PLAN WRITTEN, no infrastructure touched; next command: coordinator answer on N1 and N2, then the section 6 rehearsal; resumable from this file.

## 12. Execution record: first additive step done (W536, 25 Dec 2026)

Labels: MEASURED = observed on TEST through the T-08 read document; FIXTURE_TESTED = scratch container or offline model; UNVERIFIED = not observed. No host, account id, principal or secret value here.

| Step | Result | Label |
|---|---|---|
| N1 role | New temporary role T-08 `kiorly-test-db-split` (session pattern `kx-split-*`, 3600 s, boundary, tags): may run ONLY `kiorly-test-db-split-{create-db,append-host-list,read}` on the one TEST host. Stage `agent-roles`: saved plan read first, 7 add / 0 change / 0 destroy, applied from the saved plan (standing principal for this one stage, W467 precedent); a second saved plan (bash shebang for the three documents) 0 add / 3 change / 0 destroy. Offline evaluator: 8 allow, 37 deny, 0 failures; widening the document pattern to `*` fails 6 deny cases | MEASURED (apply), FIXTURE_TESTED (evaluator) |
| Stop and re-plan | A first re-plan also showed an in-place change to the T-07 policy (W535 had applied its reviewed extension after my policy folder was copied); not applied, rebuilt from W535's current policy folder, re-planned: only the 3 documents changed | MEASURED |
| Host list | `KX_DATABASES` and `KX_PRODUCTS` in the host env file now list `kiorly_provider` (one timestamped backup, idempotent re-run reports "already lists"); the two lines had the expected quoted form | MEASURED |
| Database | `kiorly_provider` exists, owner role `kiorly_provider` (login, no superuser, no createdb, no createrole); ACL holds only the owner; PUBLIC grants 0; every existing product role (`platform`, `passport`, `pharmacy`, `lab`, `radiology`, `dental`) has CONNECT false on it, and the new role has CONNECT false on every product database and on the three `split_*` databases; both roles can still connect to the maintenance database `postgres` (PostgreSQL default, unchanged) | MEASURED |
| Empty | 0 user tables, 0 extra schemas, no ledger, size equals an empty database | MEASURED |
| Secret | key `kiorly_provider_password` present in the host `postgres` secret bag (key count 7 to 8, only one key added, existing keys untouched), value never read or printed. The per-product secret container `/kx/test/kiorly_provider` (plan 5.1, `databases +=` in tfvars) was NOT created: `kx-render-env.sh` tolerates its absence (empty bag) | MEASURED (key), N2 still open |
| Backup | name is in the daily backup list (timer enabled, last run success); a local `pg_dump | gzip` of the empty database works (369 bytes). The first uploaded daily dump `dumps/test/kiorly_provider/` is UNVERIFIED until the next run (the host cannot list the bucket by design) | MEASURED (list, dump), UNVERIFIED (upload) |
| Non-destructive | `platform` columns hash, table count (606) and ledger row count (233) identical before and after; `split_*` and every other database untouched | MEASURED |
| Dormant wiring | workspace PR 622: optional second env file for `platform-provider`, nothing renders it; rendered compose byte-identical with the file absent, `DATABASE_URL` moves only when the file exists (docker compose config on fixture env), offline test plus two negative controls. NOT merged at the time of writing, nothing deployed | FIXTURE_TESTED |

Still required before any cutover (none of it done): section 6 scratch rehearsal (provider read-set, column drift of 15 tables), step 1 `platform` snapshot with a proven restore, `provider-migrate --apply` on the empty database (step 3), the PROVIDER-group copy and verify (step 4), the group-wide replay tool for rollback (N5), WS3 role split (N6), the product secret container (N2), a deploy window and the 24 h watch. Creating the dormant override file is the cutover switch and is not part of this step.

Follow-up (W543, 25 Dec 2026): the snapshot variables the Provider needs on its own database, the dormant helper that renders them, and the TEST measurements (no flag credentials anywhere, no `kiorly` registration row, no service FRESH) are in `AH_C2_PROVIDER_DB_REHEARSAL_2026-12-25.md` section 11. Plan section 7 gains: Provider `flagSnapshot` FRESH after the switch.

## 13. Execution record: non-switching steps 1, 3 and 4 done on TEST (W547, 25 Dec 2026)

Labels: MEASURED = observed on the TEST host through the T-11 documents (value-free output); FIXTURE_TESTED = local container or offline evaluator; UNVERIFIED = not observed. No host, account id, principal, credential or row value here. The Provider still runs on `platform`: no `provider-database.env`, no switch, nothing dropped or changed in `platform` (catalog hash, 606 tables and 233 ledger rows identical before and after), `split_*` untouched, no flag value changed, LIVE untouched. R3 rollback decision (coordinator, routine engineering): write freeze (stop the Provider), then `provider-group-sync replay` (newer wins on `updatedAt`, conflicts exit 3 write nothing).

| Step | Result | Label |
|---|---|---|
| N1 host runner | New temporary role T-11 `kiorly-test-provider-split` (session pattern `kx-psplit-*`, 3600 s, boundary, tags; SSM only, no secret or KMS access) may run ONLY three fixed documents `kiorly-test-provider-split-{snapshot,run,read}` on the one TEST host (`providersplit.tf`). Stage `agent-roles`: saved plan read first, 7 add / 0 change / 0 destroy, applied from the saved plan (standing principal for this one stage, W467/W536/W545 precedent); seven later in-place document updates, each 0 add / 1 change / 0 destroy (tag regex fix, `pay-guard-set` action, output compaction, `kvchurn` view). Offline evaluator 8 allow / 38 deny / 0 failures; widening the document pattern to `*` fails 8 cases | MEASURED (apply), FIXTURE_TESTED (evaluator) |
| Run document guards | Fixed targets (`kiorly_provider` for migrate and `--confirm-target`, `platform` read-only source), action and tag parameter-checked (`<8 hex>-provider-migrate`), host deploy lock (refuses while a deploy runs: seen once, retried), sha256 of BOTH tool scripts inside the pulled image must equal the reviewed constants (`script_hashes=match`, else exit 6), credentials read on the host into a 0600 file in a tmpfs path deleted on exit, never printed. No `replay`, no write path into `platform`, no DROP of a product database | MEASURED |
| Image | Migrate image built and pushed by the existing `Deploy to kx-test` workflow with `release=false provider_migrate=dry-run` (run 51814871851, main `1b51eca`; its dry-run on the shared database answered `SKIPPED_SHARED_LEDGER`, writes nothing); image 664 MB compressed, removed from the host afterwards (`cleanup` action) | MEASURED |
| Step 1 snapshot | `pg_dump -Fc` of `platform` to `dumps/test/_cutover-snapshots/platform/20261225T164032Z.dump`: **5,242,777 bytes, sha256 `d1e699704339dd5353be14f9e9a784e59efdc42a7d12a56580f6b9acc2c5cb68`, 3,200 TOC entries**, dump 1.78 s. Re-read from the bucket with T-02 on the workstation: same size, same sha256, server-side encryption on, `pg_restore --list` 3,200. **Host restore (RTO) into the scratch database `kx_w547_restore_scratch` on the TEST host: 18.14 s including `CREATE DATABASE`**; 606 tables and 142,147 rows on both sides, per-table count diff empty (source before and after the dump also equal); scratch dropped. The daily dumps stay untouched (separate prefix) | MEASURED |
| Step 3 migrate | `provider-migrate` dry-run `PLANNED` pending=8; `--apply`: **ledger of 8 rows, all finished, none rolled back** (plan said 5, W538 said 7: the Provider ledger is 8 entries since W540), 293 public tables (292 plus `_prisma_migrations`), extensions `btree_gist`, `pg_trgm`, 14 pay-guard triggers. `provider-migrate` then reported `PAY_GUARD_FAILED reason=42501`: the own-database owner role may not set the custom parameter (only a superuser can; scratch rehearsals ran as superuser). Fixed by the new `pay-guard-set` action (one fixed `ALTER DATABASE kiorly_provider SET kiorly.pay_ledger_guard = 'deny'` as the host superuser); `db_settings` now shows `kiorly.pay_ledger_guard=deny`. Defect to fix in `scripts/provider-migrate.mjs` (report 42501 with this instruction, or accept a superuser URL for the guard statement) | MEASURED |
| Step 4 copy | Dry run `PLANNED` 123 tables in scope, 3 source-absent (`ProviderAvailability*`, new tables), 0 conflicts of any kind. `--apply`: **15,345 rows written** (231 PROVIDER-group rows in 12 tables, 3 kernel `OutboxEvent`, 15,111 kernel `KvState`), second dry run: 15,344 `SAME`, only live `KvState` deltas planned. Non-empty tables on `kiorly_provider` afterwards: `BookingEvent` 85, `BookingIntent` 21, `KiorlyPatientLink` 1, `KiorlyPlanPriceProposal` 19, `LabBooking` 8, `PartnerEnrolment` 2, `PartnerRegistration` 2, `PharmacyOrder` 8, `Provider` 15, `ReconciliationRun` 69, `SitePlanSetting` 1, `OutboxEvent` 3, `KvState` 15,114 | MEASURED |
| Step 4 verify | `verify --mode equal`: status `MISMATCH`, **exactly one table `KvState` (`NOT_COVERED`), every other in-scope table equal in count and digest** (119 equal, 3 source-absent). Cause is live writes on the source, not the copy: namespace `svcport` grows by a few rows per minute on `platform` (15,115 rows, 40 updated in 10 minutes) and the copy lags by the same few rows; a second copy applied 3 inserts and 1 update and verify drifted again within about two minutes. `verify --mode covered` refuses (`TARGET_TABLE_MISSING`, the three new tables do not exist in `platform`), so it is not applicable before a replay | MEASURED |

Stop-and-report note: the one mismatch is explained and bounded (live `KvState` churn), not a digest or foreign-key failure; nothing was changed to hide it. Decision needed at the switch step (coordinator, R3): either the equal gate runs after the write freeze AND a pause of the `svcport` writers (platform-api and platform-jobs also write it), or `KvState` is compared as `covered` (every target row exists in the source) and the Provider rebuilds its own nonce set from the copy; the replay of `KvState` back to `platform` on rollback is also open.

What the switch step still needs (none of it done here): W544 Pay owner port (the guard stays `deny`: money writes are hard-disabled on the own database until it lands); flag snapshot FRESH (the Provider is `UNMANAGED` on `platform`; deliver `kx-provider-split-env.sh` by a reviewed hash-checked document and verify FRESH after the switch); a `replay` document (write into `platform`, reviewed at the window, `--since` the cutover time) and its TEST rehearsal with synthetic post-cutover writes (criterion 13 rollback half); a final delta copy after stopping `platform-provider`; the `kiorly_provider.env` and `provider-database.env` file and release; the N2 secret container; WS3 role split (N6); a coordinator-granted TEST window and the 24 h watch. T-11 stays until the founder's "delete afterwards" word (`delete-roles.sh` includes it through the stage destroy).

## 14. Execution record: switch preparation on TEST (W549, 26 Dec 2026)

Nothing here switches the Provider: it still runs on `platform`, no `provider-database.env`, no flag changed. Runbook: `AH_C2_TEST_SWITCH_ROLLBACK_RUNBOOK_2026-12-26.md`. Tool: provider-services PRs 172, 173, 174 (merged, exact-head gate), main `1893cae0`; Clinic PR 686.

| Item | Label | Result |
|---|---|---|
| Documents `kiorly-test-provider-split-{delta,replay,rehearsal,env}` (T-11, no role change) | DEPLOYED, MEASURED | applied 4 add / 0 change / 0 destroy, later 3 in-place hash-constant updates; script hashes checked inside each run (`script_hashes=match`) |
| Final delta (`--as-of` freeze time, `verify equal` as of the same time) | MEASURED | rehearse: written 469 (461 insert, 1 update, 7 TOUCH), `delta_gate=PASS`, copy 2.27 s, verify 2.14 s, total 4.40 s, 15,808 rows, 123 tables |
| Provider running guard of `final` | MEASURED | refused, exit 8 (Provider not stopped) |
| Rollback replay with synthetic post-cutover rows (2 tables, `w549.synth.` keys) | MEASURED | dry: INSERT 2, UPDATE 2, KEPT_TARGET_NEWER 8 (7 are real owner-stamped `Provider` rows), conflicts 0, exit 0, 2.2 s; apply: `written 4`, 1.8 s; second apply `UP_TO_DATE written 0` (idempotent); `verify covered` `VERIFIED`; the newer-platform synthetic row was kept; catalog md5 and 233 ledger rows of `platform` unchanged; synthetic rows removed from both databases (state 0 and 0) |
| `KvState` | MEASURED | the freeze-time window removes the churn false mismatch: `verify equal --as-of` VERIFIED with `KvState` included |
| `env --check` and flag snapshot | MEASURED | helper hash match, check exit 0 (names only, nothing written); consumer probe: `cacheState=FRESH`, product `kiorly`, `refreshOk=1`, `refreshFailed=0` |
| Findings fixed on the way | MEASURED | the `Provider` table has no `updatedAt` and the owner stamps `slotIndexedAt`/`syncedAt` without a version: 7 rows were `SAME_VERSION_DIFFERENT` in a dry delta; fixed as `TOUCH` (PR 173 did not close it because the table has no version, PR 174 did) |
| `provider-migrate` pay-guard report | FIXTURE_TESTED | PR 172: names the statement a superuser must run; exit 7 unchanged |
| Tool tests | FIXTURE_TESTED | 69 tests on PostgreSQL 18, all kill-mutations killed |
| Final delta while the Provider is really stopped; real rollback R1 to R7; env file write and removal; release with the env; smoke | UNVERIFIED | the switch itself (runbook section 5: three actions are not documents yet) |
| W544 Pay owner port served by the owner | UNVERIFIED, NOT MET | CODE-READ: Marketplace main has no mount (PR 577 open) |
| N2 import of the container, N6 role split | NOT MET | owners named in the runbook |
| Pay owner variables in the helper | OPEN DECISION | the helper writes only `DATABASE_URL` and flag variables; money paths answer 503 under the guard until set |

Operational notes: the shared host dropped to 4.08 GiB free (rule: 5 GiB), the T-09 `clean` document reclaimed 8.2 GB (free 11.7 GiB afterwards). A full `agent-roles` apply from a tree without W550's open PR 685 destroyed W550's role and document; they were recreated from W550's reviewed files with a read plan (5 add, 0 destroy, then `No changes`).

## 15. Execution record: N2 secret container import and N6 role split on TEST (W553, 26 Dec 2026)

Labels: MEASURED = observed on TEST (value-free output); FIXTURE_TESTED = scratch PostgreSQL container or offline evaluator; UNVERIFIED = not observed. No host, account id, principal, credential or row value here. The Provider still runs on `platform`: no `provider-database.env`, no switch, `platform` catalog md5 (606 tables) and its 233 ledger rows identical before and after, `split_*` untouched, no flag changed, LIVE untouched.

### 15.1 N2: the per-product secret container is in OpenTofu state

| Item | Label | Result |
|---|---|---|
| Resource | MEASURED | `/kx/test/kiorly_provider` (created outside OpenTofu by W536/W545) is now `aws_secretsmanager_secret.adopted["kiorly_provider"]` in the TEST state (`envs/test`). New optional input `adopted_names` of `modules/secrets/aws` (default `[]`, no effect on any other environment): import block in `envs/test/import.tf`, `prevent_destroy`, `ignore_changes` on description, tags, recovery window and KMS (the apply role has no secret write rights and the bag was created with its own tags); there is NO `secret_version` resource, so OpenTofu never reads or writes a value. `databases` in `terraform.tfvars` now also lists `kiorly_provider` |
| Plan | MEASURED | saved plan with `-target=module.stack.module.secrets_aws` under the T-01 session: **1 to import, 0 to add, 0 to change, 0 to destroy**; every other secret resource `no-op` (no address moved); applied from the saved plan (state write only, no Secrets Manager write call); re-plan: `No changes`. State copy taken before the apply (private) |
| Code | FIXTURE_TESTED | workspace PR 627 (`tofu fmt`, `tofu validate`; CI `ci-required` on the exact head before merge) |
| Untargeted plan of `envs/test` on main | MEASURED, DEFECT (not mine) | stops with `expected length of user_data to be in the range (0 - 16384)` (the rendered host cloud-init has grown past 16 KiB); the same error appears with the ORIGINAL `databases`, so it is not caused by this change. It also lists 2 expired SNS email subscriptions and the new sites host output. Until fixed, every `envs/test` apply must be a targeted saved plan |

### 15.2 N6: role split on `kiorly_provider` (WS3 v3, applied to this one database)

Design: `providersplit-roles-apply.sql` (template v3 fixed to this database) with five deliberate adaptations, all recorded in the file: (1) the old login role `kiorly_provider` becomes a MEMBER of the migrator instead of being retired, so every W547/W549 document (they connect as it) keeps working (retire with `ALTER ROLE kiorly_provider NOLOGIN` after rollback acceptance, template step 9); (2) default privileges are also set for objects the old login creates; (3) the runtime and jobs roles get NO write privilege on the 14 guarded money tables (see the finding below); (4) job tables are granted by name only when they exist; (5) three new password keys are generated on the host in the `postgres` bag (existing keys never changed, values never printed).

| Item | Label | Result |
|---|---|---|
| Roles | MEASURED | `kiorly_provider_owner` (NOLOGIN, owns database and schema), `kiorly_provider_migrator` (owns all 293 public tables; DDL), `kiorly_provider_runtime` (DML on 278 tables, no ledger, no DDL, no TRUNCATE, 14 money tables SELECT only), `kiorly_provider_jobs` (DML on the four outbox/inbox tables only, `PayWebhookInbox` SELECT only); none superuser, createdb, createrole, replication or bypassrls; runtime and jobs are members of no role; PUBLIC has no privilege on database or schema |
| Documents | MEASURED | `kiorly-test-provider-split-rolesplit` (`dry`, `apply`, `reverse`) and `-rolecheck` (`catalog`, `negative`, `all`) in `providersplit-roles.tf` under the existing T-11 prefix: **no role or policy change**. SQL travels inside the document; sha256 constants apply `30451217...11fe2c9`, reverse `c0a2b11f...37229da82` equal the repository files and are checked on the host before anything runs (`sql_hashes=match`, else exit 6). Refuses while a deploy holds the host lock (exit 75). No DROP anywhere |
| OpenTofu | MEASURED | `agent-roles` stage, saved plan read in full: **2 add, 0 change, 0 destroy**, every other resource `no-op` (full stage plan, no `-target` needed because the tree equalled main); applied from the saved plan with the standing principal for this one stage (W395 to W549 precedent) |
| Offline IAM evaluation | FIXTURE_TESTED | T-11 policy and boundary unchanged; evaluator extended: **16 allow, 47 deny, 0 failures**; widening the document pattern to `*` in both policies fails 14 cases |
| Dry run on TEST | MEASURED | one transaction, rolled back, dummy passwords: before 293 tables owned by the old login, after 293 owned by the migrator, database owner the owner role; afterwards 0 new roles exist |
| Apply on TEST | MEASURED | `bag_keys_added` three keys (bag key count 8 to 11); ownership transfer counts as in the dry run; `platform` catalog md5 and 606 tables unchanged; `kiorly.pay_ledger_guard=deny` still the database default, 14 triggers present |
| Negative and positive tests as the REAL roles over scram login (each statement in a rolled-back transaction) | MEASURED | `rolecheck view=all`: **grants checked 26, denials checked 123, failures 0** (catalog assertions 26 of them). Denials: runtime cannot connect to `platform` or any of the other 8 databases (also migrator, jobs, old login: 4 roles x 9 databases), cannot read `_prisma_migrations`, cannot CREATE TABLE/SCHEMA/INDEX/FUNCTION/EXTENSION, ALTER or DROP a table, TRUNCATE, SET ROLE, COPY PROGRAM, read server files, change its own attributes; wrong password rejected; cannot INSERT into or DELETE from any of the 14 money tables (30 tests, 2 of them after `SET kiorly.pay_ledger_guard = 'allow'`); the 14 row triggers refuse an owner-role INSERT with P0001 (14 tests); jobs cannot read or write anything outside its tables. The maintenance database `postgres` stays connectable by PostgreSQL default (PUBLIC) and holds 0 user tables (MEASURED), unchanged by design |
| Fixture | FIXTURE_TESTED | the same documents rendered and run against PostgreSQL 16.16 (the TEST server version) and 18.7 scratch containers with the real Provider migrations: 26 grants, 103 denials (4 other databases), 0 failures; apply twice idempotent; reverse returns 293 tables to the old login and removes LOGIN; 10 kill-mutations (extra TRUNCATE, ledger SELECT, CONNECT to `platform`, money INSERT, schema CREATE, membership in a product role, disabled trigger, wide jobs grant, PUBLIC function, guard setting removed) each turn the result to FAIL; a first run found the scratch split databases open to PUBLIC and failed on them (the TEST ones are closed) |
| Old-login path after the split | MEASURED | `kiorly-test-provider-split-delta mode=dry` (W549, hash-checked image) still plans `PLANNED`, `copy_exit=0` as the old login |
| FINDING (guard is not a boundary against the runtime role) | FIXTURE_TESTED | a session can switch the custom setting off by itself: `SET kiorly.pay_ledger_guard='allow'` changed the runtime error from the guard (P0001) to a NOT NULL error, i.e. the trigger alone would let the runtime role write money tables. Mitigation applied: no write privilege on the 14 tables for runtime and jobs (the triggers remain the second layer against the owner roles). Inverse if the own database must own money again: `GRANT INSERT, UPDATE, DELETE` on the 14 tables to runtime (jobs: `PayWebhookInbox`) |

### 15.3 Criteria evidence (state after W553; nothing becomes MET from one database)

| Criterion | State | Evidence and remaining blocker |
|---|---|---|
| 2 Runtime credentials isolated | PARTIAL (was NOT MET) | owner, migrator, runtime, jobs exist on `kiorly_provider` with host-generated credentials in the `postgres` bag (MEASURED). Still open: the Provider does not use the runtime credential yet (the cutover helper writes the old login), the `provider-migrate` job still uses the old login, Marketplace and kernel databases not split |
| 3 Negative permission tests | PARTIAL (was NOT MET) | the Provider rows of the matrix are MEASURED on TEST (26 grants, 123 denials, 0 failures); the Marketplace and kernel rows need Phase B |
| 1 Three independent databases | NOT MET | unchanged |
| 13 Backup restore and rollback | PARTIAL | `reverse` of the role split rehearsed on scratch only (FIXTURE_TESTED); not run on TEST |

### 15.4 What the switch still needs (after W553)

1. P1: the Pay owner serves the port (W550/W552/W544) and a deployed owner answers a signed `pay-owner` call; P4 decision on the Pay owner variables (the guard keeps money paths at 503 until then).
2. The cutover helper `kx-provider-split-env.sh` must write the RUNTIME credential (`kiorly_provider_runtime_password`, role `kiorly_provider_runtime`) instead of the old login, and the `-env` document hash constant follows; the `provider-migrate` job should use the migrator credential. Boot of the Provider on the runtime role is UNVERIFIED (CODE-READ: the `run` image does not migrate at boot, no DDL or temporary tables in the application source).
3. The three switch actions (freeze, write-env, remove-env) are still not documents (runbook section 5).
4. Window, one deploy at a time, then the evidence gate of the runbook section 4.
5. Merge workspace PR 627 (state already holds the adopted bag: an untargeted plan from a tree without it fails safely on `prevent_destroy`); fix the `user_data` size so a full `envs/test` plan works again.


## 16. Execution record: the switch made executable (W554, 26 Dec 2026)

Not executed; the Provider still runs on `platform`. Runbook sections 5, 8 and 9 carry the commands.

| Item | Label |
|---|---|
| Cutover helper writes the runtime role and requires `--pay-owner remote|deferred`; workspace PR 628 merged (`32262be3`), `fitness` and `brand` green on the exact head; offline test with 10 negative controls | MEASURED (CI) and FIXTURE_TESTED |
| `provider-migrate` uses the migrator role; copy and verify keep the old login (rollback path) | MEASURED (`migrate-dry` `UP_TO_DATE`) |
| Five T-11 documents `switch-preflight|freeze|write-env|remove-env|verify`; five existing documents updated (markers `snapshot.ok`, `delta-final.pass`, `replay-verify.pass`, `env` check for both modes); saved plan read, 5 add, 5 change, 0 destroy, targeted apply | MEASURED |
| Offline allow/deny evaluation: new documents allowed, widened `document/*` fails 19 denies (so the pattern is what limits T-11) | CODE-READ, FIXTURE_TESTED |
| Fixture run of the rendered documents with GNU bash against stubs: 92 checks, 0 fail; 21 mutations of refusal gates all detected | FIXTURE_TESTED |
| Dry runs on the real host (runbook section 9) | MEASURED |
| Real preflight verdict today: FAIL on `disk_free_root_gib` and the Pay owner port | MEASURED |
| Apply mode of freeze, write-env and remove-env on the real host; docker-level behavior of the real Provider on stop and release; the marker timing in a real window | UNVERIFIED |
| Window duration (estimate, not measured: preflight 1 min, snapshot and reads 5 min, freeze and final delta 2 min, write-env 1 min, release 6 to 10 min, verify and smoke 5 min; Provider down roughly 10 to 15 min) | UNVERIFIED |


## 17. Execution record: the Provider switched to `kiorly_provider` on TEST (W558, 26 Dec 2026)

Labels: MEASURED = observed on the TEST host through the fixed T-11, T-09 and T-12 documents and the existing deploy workflow (value-free output); UNVERIFIED = not observed. No host, account id, principal, credential, connection string or row value here. Window granted by the coordinator (founder asleep, TEST pre-approved). TEST only: LIVE untouched, all money MOCK, `platform` untouched (catalog and ledger identical before and after), `split_*` untouched, no flag value changed by hand. Nothing here moves a criterion to MET: one database on one environment (section 10 rule).

### 17.1 Before the window

| Item | Result | Label |
|---|---|---|
| Provider redeploy before the window | `Deploy to kx-test` (provider-services `main` `1893cae0`, `release=true`, run 51844237832) success; the image carries `@kiorly/platform` 0.32.0 with the pay-owner client (`pay_owner_port_dist=true`); container recreated 20:40 UTC, healthy, `health/ready` 200; the deployed tag `1893cae0-provider-svc` equals the dispatched SHA | MEASURED |
| Pay owner e2e from the Provider image (`from=provider`, MOCK ledger, synthetic `w550*` references) | `SUMMARY pass=10 fail=0` (create pay link, same-key replay, same-key other body 409, other tenant 409, card data refused 3 ways, caller not allowed 403, wrong pair secret 401, unknown payment reads as missing). Steps 5 to 12 (payment intents) SKIPPED by the document because the Marketplace TEST does not run `PSP_MODE=sandbox-fake` (the mode exists in the repository; turning it on is a Marketplace configuration change and deploy, not done here). `requestPayout` never called | MEASURED (10 steps), UNVERIFIED (intent steps 5 to 12) |
| Host disk | 9.98 GiB free after the redeploy (below 10, no release in flight): `kiorly-test-host-triage-clean` run once, 11.60 GiB free (59%), 13 containers running | MEASURED |
| Step 1 `switch-preflight tag=1893cae0-provider-migrate` | `switch_preflight=PASS passed=25 failed=0`, including `rolecheck_all` (26 grants, 123 denials, 0 failures), `delta_dry` (`script_hashes=match`, `PLANNED`, no conflicts), `flag_snapshot_fresh`, `pay_owner_port_served` (served=yes) and all 8 `pay_owner_op.*` rows, so `payOwner=remote` was chosen | MEASURED |

### 17.2 The window (UTC, 25 Dec 2026)

| # | Step | Result | Seconds |
|---|---|---|---|
| 2 | `snapshot` | `dumps/test/_cutover-snapshots/platform/20261225T204453Z.dump`, 5,298,606 bytes, sha256 `8e32146838e768fb5df27d1d6ac2431f2a0f944dc4cec0474a7bcd6b6703ed5b`, 3,200 TOC entries; host restore into scratch including `CREATE DATABASE` 18.09 s, 606 tables and 143,962 rows on both sides, count diff empty, scratch dropped; restore point marker written | dump 1.64, restore 18.09 |
| 3 | before values | `platform` catalog md5 `8a894168e733276024c7bbf0b8eaa335`, 606 tables, 233 ledger rows, `pay_guard_setting_on_platform=0`; `kiorly_provider` ledger 8 finished rows, 293 tables, `kiorly.pay_ledger_guard=deny`, 14 guard triggers | |
| 4 | `switch-freeze` dry then apply | `DRY_READY` (restore point age 42 s), then `switch_freeze=PASS`: `freeze_utc=2026-12-25 20:46:39.171`, container finished 20:46:38.87 with exit code 137 (the Provider did not exit inside the 30 s grace, `docker stop` ended it with a kill; stated, not hidden) | apply 41 |
| 5 | final delta | `asof_utc=2026-12-25 20:46:53.129` (the cut `<cut>`), `provider_running=no`, copy `APPLIED` written 535 (527 INSERT, 1 UPDATE, 7 TOUCH) of 16,335 rows over 123 tables, verify `equal --as-of` `VERIFIED` with `bad=[]`, tables digest `f3ed134af7632108aa560fe64a384f50da1340cb7ee5448a93f6972dbba36c68`, `delta_gate=PASS` | copy 2.43, verify 2.25, total 4.67 |
| 6 | `platformhash` | md5 `8a894168e733276024c7bbf0b8eaa335`, 606 tables, 233 ledger rows: **equal to step 3** (re-read again after the release: equal) | |
| 7 | `switch-write-env payOwner=remote` dry then apply | all 9 checks PASS (delta marker age 24 s then 45 s, later than the freeze), Pay owner 8 of 8 operations answer; `DRY_READY`, then `switch_write_env=APPLIED`: file mode 0600, role `kiorly_provider_runtime`, database `kiorly_provider`, seven helper names plus `PAY_OWNER_PORT_REMOTE` and `SEPARATION_PEER_SHARED_URL` (names only) | apply about 40 |
| 8 | release of the pinned image `1893cae0-provider-svc` (`release=true image_tag=...`, run 51845953308) | run success (launch guard: allowed TEST target; release job and `Smoke suite (kx-test)` success); container started 20:49:58 | dispatch 20:48:38, completed about 20:52:04 |
| 9 | `switch-verify` | Provider `role=kiorly_provider_runtime database=kiorly_provider` healthy, `restarts=0`; `platform-api` `role=platform database=platform`, container start time unchanged by the switch (20:27, not restarted); `provider_ready_http=200`, `marketplace_ready_http=200`; flag snapshot `managed=true product=kiorly version=30 cacheState=FRESH`; `provider_pay_owner_port_remote=true`; env file present mode 600 | |
| 10 | smoke and parity | see 17.3 | |

Provider write downtime (MEASURED): container stopped 20:46:38.9, new container started 20:49:58.7 = **199.8 s**; `health/ready` 200 confirmed at 20:52:04 at the latest (the release workflow waits for `up --wait`, then its smoke suite; so the upper bound from stop to confirmed ready is 325 s). The runbook estimate of 10 to 15 minutes was too high. The pre-window redeploy of the Provider (platform database) is not counted. Whole window from `switch-preflight` start (20:43:22) to the post-release verify (20:52:04): 8 min 42 s.

### 17.3 After the switch

| Check | Result | Label |
|---|---|---|
| Consumer probe (`env action=probe`) | `cacheState=FRESH`, `refreshOk=1`, `refresh_ms=98`, helper hash match | MEASURED |
| Role split on the live database | `rolecheck view=all` again: 26 grants, 123 denials, 0 failures | MEASURED |
| Pay owner e2e on the switched Provider (`PAY_OWNER_PORT_REMOTE=true` in its container) | `SUMMARY pass=10 fail=0`; intent steps 5 to 12 still SKIPPED | MEASURED, UNVERIFIED (intents) |
| The Provider writes only its own database | `kvchurn`: `svcport` namespace on `kiorly_provider` 16,099 rows with 28 updated in the sampling window, while `platform` keeps its own churn from the other services; `FlagDefinition` 378 rows, `ControlState` 1 on `kiorly_provider` (the Provider registered its flags on its own database); `platform` catalog md5 and ledger unchanged | MEASURED |
| Re-release of the same image with the env file present (two more `Deploy to kx-test` runs, `image_tag=1893cae0-provider-svc`) | run success; the container start time stayed 20:49:58 (compose recreates nothing for an unchanged image), the env file stayed, role and database unchanged. So this is NOT a restart cycle; the three stop and start cycles of the runbook section 4 are not done | MEASURED (idempotent release), UNVERIFIED (restart cycles) |
| Provider `scripts/smoke.mjs`, route parity (92 routes), two-service runbook, `vertical-booking-p5-parity.mjs` | not run: `smoke.mjs` is a CI boot smoke (stub OIDC, local server), the parity script needs psql connections to both databases, and no fixed T-11 document runs either; adding one is a role and OpenTofu change outside this window. The release workflow's own `Smoke suite (kx-test)` passed on the switched Provider | UNVERIFIED (parity and route parity), MEASURED (release smoke suite) |
| Provider log error count over the smoke; outbox `SENT` and no `DEAD` after a burst of bookings | no read document exposes the Provider log or outbox status; `OutboxEvent` holds the 3 copied kernel rows | UNVERIFIED |
| Rollback R1 to R7 | NOT run (every step printed its expected result; no stop rule fired). Rehearsal with synthetic rows is MEASURED in section 14; the real rollback after the cut stays UNVERIFIED | UNVERIFIED |

Stop rules: none fired (every step printed its expected result, no 5xx seen, `platform` hash unchanged). Rollback status: not needed; the documented rollback is armed with the UTC cut `<cut>` = `2026-12-25T20:46:53Z` (section 8 of the runbook: freeze apply, replay dry, apply and verify with `since=<cut>`, `remove-env`, the same release, `platformhash`).

### 17.4 Criteria evidence after the switch (nothing is MET from one environment)

| Criterion | State | Evidence and what is left |
|---|---|---|
| 1 Three independent databases | PARTIAL (was NOT MET) | the Provider runs on its own database (MEASURED, step 9); `platform` still serves api and jobs; Marketplace and kernel databases (Phase B) |
| 2 Runtime credentials isolated | PARTIAL | the Provider now runs on `kiorly_provider_runtime` (MEASURED); the `provider-migrate` job uses the migrator; Marketplace and kernel not split |
| 3 Negative permission tests | PARTIAL | matrix re-run after the switch, 0 failures (MEASURED); other databases need Phase B |
| 6 One ledger per database | PARTIAL | `kiorly_provider` 8 finished rows, `platform` 233 unchanged (MEASURED) |
| 7 Fresh install and upgrade | PARTIAL | migrate on the empty database (W547) plus a real boot of the Provider on the copied database, ready 200 and FRESH (MEASURED); a boot against a restored dump is not shown |
| 8 Data reconciliation | PARTIAL | final delta `verify equal --as-of` VERIFIED, 123 tables, empty `bad` (MEASURED); the Provider group only |
| 11 Independent deployment | PARTIAL | the Provider alone stopped and released with `platform-api` untouched (container not restarted) and both ready (MEASURED); the Marketplace on its own database and the other direction not shown |
| 13 Backup restore and rollback | PARTIAL | host restore 18.09 s for 606 tables and 143,962 rows, checksum recorded (MEASURED); real rollback R1 to R7 and the first uploaded `kiorly_provider` dump restored alone: UNVERIFIED |
| Flags (F3) | MEASURED for the Provider | `cacheState=FRESH` on the switched Provider; outbox `SENT` and none `DEAD`: UNVERIFIED |
| 4, 5, 9, 10, 12, 14, 15 | unchanged | Phase B, founder-gated removals, Pay owner service ledger evidence, independent verification |

Findings: (1) the Provider did not exit inside the 30 s `docker stop` grace (exit code 137, killed): graceful shutdown is not proven; in-flight writes at the stop are not guaranteed to have committed, the final delta runs after the stop so it copies what committed; fix candidate for the provider lane (a SIGTERM handler that drains and closes). (2) A re-release of an unchanged image does not restart the container, so restart cycles need their own document. (3) The `switch-freeze` watermark skips five tables without `updatedAt` (stated by the document). (4) `not_valid_constraints=1` on `kiorly_provider` (unchanged since W547), explained in R1 finding 2 only partially: keep on the validation list.

## 18. Measurements after the switch: parity, restart cycles, logs and outbox, real rollback and re-apply (W559, 26 Dec 2026)

Labels as in section 17. TEST only, LIVE untouched, MOCK money, no real data. Three new T-11 documents (`parity`, `restart`, `logs-outbox`; Clinic PR 690; runbook section 11) closed the UNVERIFIED rows of 17.3; the documented rollback was run for real and the switch applied again (runbook section 12), so TEST ends switched. Nothing here marks an AH-C2 criterion MET: every row below stays PARTIAL or unchanged (section 10 rule: one database on one environment proves no criterion by itself).

### 18.1 Parity on the split topology

| Check | Result | Label |
|---|---|---|
| 92-route status parity, from inside each container (switched Provider, then again after the re-apply) | Provider 401 x 80, 200 x 7, 403 x 5 (equal to the 23 Dec baseline), 0 deviations; Marketplace 404 x 92, 0 deviations | MEASURED |
| `vertical-booking-p5-parity.mjs` `platform` to `kiorly_provider` (runtime role), both connections inside the host, read-only sessions | exit 0, 13 gates: column names, types and nullability equal (20 columns), unique index and primary key present, no missing id, no differing row, identities equal, no holdRef conflict, no state regression, reliability references resolve. **Both tables hold 0 rows on TEST** (attestation is the digest of the empty set), so the data gates pass vacuously: structure and the read path are proven, row equality is not | MEASURED (structure), UNVERIFIED (row equality: needs synthetic bookings through the owner API) |
| Same run after the rollback and re-apply | same result, same counts | MEASURED |

### 18.2 Restart cycles of the switched Provider (3 graceful, 3 kill, runbook section 12a)

| Check | Result | Label |
|---|---|---|
| Cycles | 6 of 6 PASS, each 8 of 8 rows: ready 200, flag snapshot FRESH, container environment, env file and marker hashes equal, effective database and role equal, Pay owner mode equal, container really restarted, `platform-api` untouched and ready | MEASURED |
| Timing | graceful: stop 0.2 to 0.3 s, ready 5.5 to 5.9 s after start, down 6.1 to 6.5 s; kill: ready 4.2 to 6.5 s after start, down 4.7 to 7.0 s | MEASURED |
| Graceful exit | with the W560 build (`cce5b387-provider-svc`) the stop ends with exit code 0 in 0.2 to 0.3 s, and the freeze stop of the rehearsal also exited 0; the previous build ended with 137 after the 30 s grace (17.2). Under in-flight load not shown | MEASURED (idle), UNVERIFIED (under load) |
| Provider log and outbox after the cycles | 500 log lines scanned: 0 error-pattern matches after filtering framework route-mapping lines, 0 relation or permission errors; outbox `kiorly_provider`: SENT 6, nothing unsent, nothing DEAD, owner-access intent backlog none; `platform` (Marketplace events, informational): SENT 73, DEAD 9 (`commission_rate` 4 `network: fetch failed`, `payout_recorded` 3, `deposit_paid` 2), all older than this change | MEASURED |

### 18.3 Real rollback R1 to R7 and re-apply

| Check | Result | Label |
|---|---|---|
| Rollback R1 to R7 after the cut `2026-12-25T20:46:53Z` | all steps printed the expected result in order; replay planned INSERT 2, UPDATE 1, TOUCH 7, no conflict; applied 10 writes, second run `UP_TO_DATE`; verify `VERIFIED` `bad=[]`; remove-env applied; release of `cce5b387-provider-svc`; `platformhash` equal (md5 `8a894168e733276024c7bbf0b8eaa335`, 606 tables, 233 ledger rows); Provider on `platform` again, ready 200 | MEASURED |
| Rollback downtime and RPO | 209.9 s stop to new container, 394 s upper bound to confirmed ready; RPO 0 for rows present at the freeze (stated limits: deletes and the three `ProviderAvailability*` tables not replayed) | MEASURED |
| Re-apply | preflight 25 of 25 PASS; freeze exit 0; final delta 264 rows written of 16,591, `verify equal` `VERIFIED`; write-env `payOwner=remote`; release; Provider back on `kiorly_provider_runtime`, FRESH, Pay owner `remote`; downtime 178.7 s (245 s upper bound); `platform` catalog and ledger equal to the original values | MEASURED |
| Armed cut for the next rollback | `2026-12-25T21:46:29Z` | MEASURED |
| Restore point | `20261225T213814Z.dump`, host restore 17.17 s, 606 tables, 144,360 rows equal both sides | MEASURED |

### 18.4 Criteria after W559 (none marked MET)

| Criterion | State | What changed |
|---|---|---|
| 11 Independent deployment | PARTIAL | the Provider alone: stopped, killed, restarted six times, rolled back and re-applied with `platform-api` never restarted and ready every time (MEASURED); the other direction (Marketplace alone restarted, Provider keeps serving) and the Marketplace on its own database not shown |
| 13 Backup restore and rollback | PARTIAL | the real rollback R1 to R7 is now MEASURED (RPO 0, 209.9 s); the first uploaded daily dump of `kiorly_provider` restored alone: UNVERIFIED |
| Flags (F3) | MEASURED for the Provider | FRESH after every restart and after the re-apply; outbox SENT, none DEAD on `kiorly_provider` now MEASURED |
| 7, 8 | PARTIAL | unchanged; the second final delta again `VERIFIED` over 123 tables |
| 1, 2, 3, 4, 5, 6, 9, 10, 12, 14, 15 | unchanged | Phase B, Pay owner service ledger evidence, founder-gated removals, independent verification |

### 18.5 What the P5 intensive validation gate (VerticalBooking readiness 7a) still needs

| Check | After W559 | Still missing |
|---|---|---|
| V3 parity | partial: script exit 0 and 92 routes on the split topology; both tables empty | synthetic bookings through the authenticated owner API (W529/W510 journey driver on TEST), then parity with rows; 1,000 recorded traces |
| V5 restarts under load | partial: 3 graceful and 3 kill restarts of the Provider, idle | the same during the V1 load, plus the Marketplace restart loop |
| V6 backup and restore drill | partial: timed restore 17.17 s (platform), rollback replay measured | the Marketplace gate backup and the newer-wins replay of `vertical-booking-replay.mjs` after P5a |
| V7 rollback drill | partial: Provider revert path (R1 to R7) measured both ways | the P5a rename back and forward |
| V9 independent deploy and recovery | partial: Provider alone restarted, killed, rolled back, re-applied | Marketplace alone redeployed and restored from the gate backup |
| V10 hidden readers | partial: log scan 0 relation errors over the restarts; outbox clean | `pg_stat_user_tables` counters across a run, `vertical-booking-p5-inventory.mjs --zero marketplace --lists` on TEST |
| V1, V2, V4, V8, V11, V12 | not covered | load and collision driver, fault injection matrix, controlled-clock jobs, tenant matrix, Business without the Marketplace on the split target |

Findings: (1) restart and kill cycles are cheap now (4 to 7 s down); the 3 to 3.5 minute downtime of a switch or rollback is the release workflow (`up --wait`, smoke), not the container start; a faster rollback path could recreate the container directly from a fixed document instead of dispatching the release, at the price of bypassing the release smoke (not done, a design choice for the coordinator). (2) The Provider keeps the switch across any release (the env file is read at recreate time), confirmed by the W560 release landing during the window. (3) `switch-verify` shows `platform-jobs-1 missing`: the container is named without the suffix (cosmetic). (4) The shared prelude leaves 0600 temp files in `/run` until reboot (runbook section 11). (5) `not_valid_constraints=1` on `kiorly_provider` is unchanged (17.4 finding 4).

## 19. P5 synthetic validation driver on TEST (W561, 26 Dec 2026; TEST only, synthetic data, mock partner, no money)

Tooling: `scripts/separation/p5-ivg-driver.mjs` (hash-checked, embedded) run by the fixed document `kiorly-test-provider-split-p5` (T-11 name pattern, no role or policy change; plan 1 add 0 destroy, offline allow/deny 13 and 72 with 0 failures, stub-host harness 64 checks, 8 of 8 mutations caught). A one-shot container from the image the TEST Provider runs starts its own copy of the Provider service (mock partner, no jobs, throwaway identity key) against the real `kiorly_provider` database and mirror, then drives the real HTTP routes with synthetic patients `p5ivg_<run>_*` (rows kept so the parity has data). Host actions are four allow-listed verbs with watchdogs. Memory is capped (the TEST host has 3.8 GB, no swap, about 650 MB available): container 450 MB, the document refuses below 600 MB available.

MEASURED on TEST (host load stayed under 4 during the runs; the Mac that dispatches them was under high load, which does not affect these host-side latencies):

| Check | Verdict | Exact numbers |
|---|---|---|
| V1 concurrency | PASS | 64 clients, 20,080 operations in 335.5 s (59.9 per s, rate-capped), 6,707 bookings, 0 lost, 0 wrong state, 0 duplicate rows, 0 duplicate holdRef, 0 double-booked slots, 0 unexpected answers; hold p50/p95/p99 31.3/401.8/937.1 ms, confirm 24.9/300.6/593.2, release 23.8/262.6/633.2 |
| V2 collisions | PASS | 2,000 collisions (1,000 different-key races of 4, 1,000 same-key storms of 6) plus 200 replays: 0 violations, 3,000 losers all 409 SLOT_UNAVAILABLE |
| V11 isolation | PASS | 3 tenants, 100 bookings each, 247 checks: 240 cross-tenant answers all 404 BOOKING_NOT_FOUND, 0 cross reads or writes, 4 auth negatives all 401 |
| V4 faults | FAIL (1 of 9) | pass 4 (provider killed during confirm: 0 acked-but-missing, ready 6.1 s; connections dropped; Marketplace stopped; Marketplace database unavailable), fail 1, not run 4 |
| V12 Marketplace outage | PARTIAL | 45 s outage, 870 holds, 870 ok, 0 errors, real Provider ready 200 throughout, Marketplace back in 14 s; the Business web smoke is NOT_RUN (needs a privileged session) |
| V8 controlled clock | PARTIAL, SIMULATED | clone clock +7, +14, +31 days: starts ready, 0 relation errors, confirmed booking stays CONFIRMED; lazy hold expiry NOT exercised (a list under a shifted clock is refused by the signed peer call with 401 STALE_TIMESTAMP, the peer replay window); Marketplace readers NOT_RUN (need a privileged step-up) |

V4 case 2 (provider database unavailable, simulated with ALLOW_CONNECTIONS off because the databases share one server): all 16 holds answered 500 INTERNAL_ERROR instead of a typed retryable 503 UNAVAILABLE; no data loss, recovery in 0.1 s without a restart. Root cause lane: provider-services (the global error mapping of database connection errors). V4 cases 6 and 7 need a synthetic signed partner registration row, case 8 needs a before and after outbox view, case 9 needs a signed Marketplace owner read: NOT_RUN.

Parity with rows (`kiorly-test-provider-split-parity`, re-run after the runs): `parity_p5=PASS`, source 9,596, owner 10,514, missing 0, differing 0, 918 owner-only rows (created while the Marketplace copy was stopped or blocked: the mirror is best effort and is not back-filled, expected). The first re-run showed a false FAIL (source 3,210, owner 2,347): the psql stand-in of the document exited before its pipe drained and cut the output at about 330 KB, so the parity compared a prefix. Fixed in `providersplit-ops-psql-shim.cjs` (exit after the flush); with an empty table this was invisible. Real Provider after the runs: restarts 0, ready 200, flag snapshot FRESH, the logs view shows 0 relation or permission errors.

`SANDBOX_PAYMENTS_ALLOWED` on the Marketplace TEST: read-only view `kiorly-test-provider-split-mpenv` shows `true` (set by the governed kx-test env template), `PAYMENT_MODE=mock`, `PSP_MODE` unset; nothing was changed.

Status: P5 and AH-C2 criteria are NOT marked MET. Still missing: V4 case 2 fix and cases 6 to 9, V8 Marketplace readers and lazy expiry under a clock the peer accepts, V12 Business smoke, V3 recorded traces, V5 under load, V6, V7, V9, V10 (other lanes), and every check again on LIVE.

## 19b. P5 intensive validation checks V6 and V9 on TEST (W565, 26 Dec 2026)

Labels as in section 17. TEST only, LIVE untouched, MOCK money, synthetic data only, no account id, host id or row value. Nothing here marks P5 or an AH-C2 criterion MET: VerticalBooking readiness 7a keeps its gates, and one database on one environment proves no criterion by itself. Two additive T-11 documents (Clinic PR 692, no role or policy change, saved targeted plans 1 add and 0 destroy each, applied): `kiorly-test-provider-split-restore-drill` (V6) and `kiorly-test-provider-split-services-state` (V9, read only). Method that worked: each document was run from its rendered plan text against a real PostgreSQL 16 (restore drill: 61 checks including 9 mutations: tampered row, missing ledger row, failed upload, write during the dump, failing `pg_restore`, stale scratch database, held deploy lock, wrong environment, less than 3 GiB free) or stubs of docker and curl (services state: 21 checks including a measured outage window); a one-byte change of either script fails the plan (sha256 precondition); offline allow/deny evaluation of the unchanged T-11 policy: 10 allow, 43 deny, 0 failures (FIXTURE_TESTED, not AWS).

### 19b.1 V6 restore drill (the document dumps read-only, restores into `kx_w565_restore_scratch` only, compares every table by row count and md5 of the sorted row texts, the migration ledger and the column catalog, and drops only the scratch database)

| Measure | `kiorly_provider` (Provider) | `platform` (Marketplace) | Label |
|---|---|---|---|
| Source at the cut | 293 tables, 26,460 rows, ledger 8 rows | 606 tables, 206,446 rows, ledger 233 rows | MEASURED |
| Dump (custom format, TOC entries) | 2,494,832 bytes, 2,172 entries, 0.97 s | 11,477,776 bytes, 3,200 entries, 2.40 s | MEASURED |
| Upload to the backup bucket (`dumps/test/_cutover-snapshots/<db>/drill-<ts>.dump`) | 1.24 s | 1.42 s | MEASURED |
| Restore on the TEST host (including `CREATE DATABASE`) | 8.30 s | 18.73 s | MEASURED |
| Verification (counts and md5 of all tables) | 0.69 s | 3.44 s | MEASURED |
| **RTO** (restore plus verification, host) | **8.98 s** | **22.17 s** | MEASURED |
| Tables, rows, content md5 per table, ledger md5, column catalog md5 equal to the source at the cut | all PASS (293 of 293, 26,460 of 26,460, ledger `8`) | all PASS (606 of 606, 206,446 of 206,446, ledger `233`) | MEASURED |
| Source unchanged during the dump (counts and md5 before and after) | yes | yes | MEASURED |
| **Data-loss window** (cut to the simulated failure, the moment the restore starts) | **3.02 s, 0 rows lost** | **6.72 s, 6 rows written after the cut and not in the restored copy** | MEASURED |
| Source catalog and ledger after the drill equal to before; scratch database dropped; source database still present | PASS | PASS | MEASURED |
| The uploaded object read back with T-02 | same size, same sha256 as the document printed, server-side encryption on | not read back | MEASURED |
| The same uploaded object restored on the workstation | 4.12 s, 293 tables, ledger 8 rows with the same md5 (workstation figure, not the host RTO) | not done | MEASURED |

RPO of the scheduled backup (read-only listing with T-02): `dumps/test/platform/` holds one daily dump (about 01:36 UTC) for each of 20 to 25 Dec, intervals of 24 h, so the daily backup RPO is up to 24 h; the drill above is an on-demand backup whose loss window is the seconds between the cut and the failure (it is not a substitute for a point-in-time log). **`dumps/test/kiorly_provider/` holds no daily dump yet** (the database joined the list after the last run): first uploaded daily dump of `kiorly_provider` UNVERIFIED; the first scheduled run after the list change is the next about 01:36 UTC. Not covered by V6 here: the Marketplace gate backup taken immediately before P5a and the newer-wins replay of `vertical-booking-replay.mjs` (needs the P5a document of W566 and a Marketplace on its own database; VerticalBooking is empty on both sides so a parity pass would be vacuous).

### 19b.3 Window A re-run on the split topology (W565, 26 Dec 2026, TEST only, MEASURED)

Same document, same sha256, Provider and Marketplace idle (W561 released, no other TEST apply or deploy running). Window B (V9, four releases) was NOT started: see 19b.4.

| Measure | `kiorly_provider` | `platform` | Label |
|---|---|---|---|
| Source at the cut | 293 tables, 27,505 rows, ledger 8 | 606 tables, 208,076 rows, ledger 233 | MEASURED |
| Dump / upload | 0.95 s (2,582,259 bytes) / 1.25 s | 2.52 s (11,557,209 bytes) / 1.48 s | MEASURED |
| Restore including `CREATE DATABASE` / verification | 8.40 s / 0.68 s | 18.41 s / 3.16 s | MEASURED |
| **RTO** (restore plus verification) | **9.08 s** | **21.58 s** | MEASURED |
| **Data-loss window** (cut to failure) | **3.01 s, 0 rows after the cut** | **6.92 s, 2 rows written after the cut and absent from the restored copy** | MEASURED |
| Tables, rows, per-table md5, ledger, catalog equal; source stable; scratch dropped; source present | 10 of 10 rows PASS | 10 of 10 rows PASS | MEASURED |

Containers before and after window A: identical ids, image tags and health (Marketplace API `platform:9b0dc9e5`, Provider `provider:cce5b387-provider-svc`, both ready 200). The first scheduled daily dump of `kiorly_provider` was not read back (the bucket name is not listable with the T-02 role): UNVERIFIED.

### 19b.4 Window B precondition not met (W565, 26 Dec 2026)

Root disk free on the TEST host: 5.73 GiB at the start, 6.47 GiB after the one safe clean that was possible (`passport:fd93d13b` removed; every other unused image is a retained rollback tag or the pinned tool image). The shared release preflight prunes below 8 GiB with `image prune -af`, which would remove the pinned tool image the T-11 documents need. Window B therefore waits for 8 GiB free (root volume expansion, a founder class E item, or an explicit coordinator decision to accept the prune and re-pull the tool image). Nothing of V9 is MET. Note for the run: the Marketplace on TEST is `9b0dc9e5` (aa3a4ac7 plus a UI-only commit, no migration), so the planned return target of the Marketplace release pair is `9b0dc9e5`, not `aa3a4ac7` (deviation, recorded).
