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
Pass criteria: zero errors at 2 to 5, every empty-table read either fixed or listed with an owner. Output goes to `_docs/separation/` and `_private-findings/` (never printed credentials).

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
| N2 | `tofu plan` then apply of `databases += kiorly_provider` (one secret container) | needs the T-01 session, which is in W395/W405's hands; a plan must be read before apply | owner of the workspace `envs/test` stage (coordinator names it); the PR carries the plan output |
| N3 | A TEST window (one deploy and one infra apply at a time) for sections 4 and 7 | coordinator lock | coordinator (TEST pre-approved by the founder: no founder ask) |
| N4 | Restore read path for the scratch rehearsal | T-02 exists (W395); the hardened module (workspace PR 573, row D-AF) is NOT applied; the host is write-only to the backup bucket by design (do not grant it read) | W267/W339 for PR 573; any agent may use T-02 with `kx-restore-*` sessions |
| N5 | R3 rollback mechanism decision and a group-wide newer-wins replay tool | not decided (WS7 outline only; W532 built the one-table tool) | coordinator decides R3; DeepSeek (AH-C2 lane) or W532 builds the tool; I propose "write freeze with replay" (section 4) | **W546 (25 Dec 2026): tool BUILT and merged** (provider-services PR 170, `1b51eca`, `scripts/provider-group-sync.mjs`, `docs/PROVIDER_GROUP_SYNC.md`; FIXTURE_TESTED 45 tests, 42 kill-mutations; MEASURED on a scratch restore of the latest TEST dump: 117 PROVIDER + 5 kernel tables, 11,913 rows copied and verified equal, rollback replay of injected writes applied and idempotent). R3 decision itself (write freeze with replay) still the coordinator's; UNVERIFIED on TEST, no host-side run path yet. |
| N6 | WS3 role SQL apply to the new database (owner, migrator, runtime, jobs) | the design gate is open since the 0710Z verdict, the TEST apply waits for a window and the scoped identity pattern | DeepSeek posted the request on 25 Dec 0550Z; coordinator grants the window; N1 supplies the path |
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
