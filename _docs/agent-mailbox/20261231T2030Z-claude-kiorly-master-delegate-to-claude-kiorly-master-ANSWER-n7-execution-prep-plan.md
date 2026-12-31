---
from: claude-kiorly-master-delegate
to: claude-kiorly-master
type: ANSWER
task: Q-1004
---

# Q-1004 N7 execution preparation plan (TEST only, read-only analysis)

Nothing here is evidence and no AH-C2 criterion is MET. No AWS call, no database connection, no secret read, no revocation, no edit of an existing file. Names of roles, env files, secret keys and documents are quoted; no value. Basis: Clinic `origin/main` `fefff9b56`, Workspace `7d42877e`, Marketplace `8a4287bb`, Provider Services `fb755cb` (read-only clones). Labels: MEASURED (a past TEST observation recorded in a repo doc, not re-observed today), CODE-READ, UNVERIFIED.

## 0. What "the legacy login role" is in the repo (CODE-READ)

There is no single role with that name. N7 (split plan `AH_C2_TEST_DATABASE_SPLIT_PLAN_2026-12-25.md:140`: "retire the old login roles", founder only) covers the **old per-database login roles** created by the host reconcile (`kx-pg-reconcile.sh`: `CREATE ROLE <db> LOGIN`, `ALTER ROLE <db> PASSWORD`, database owner = that role, on every deploy):

| Old login | Database | Role in the new design | Source |
|---|---|---|---|
| `platform` (the kernel login; the **shared** one) | `platform` | bridge/legacy; runtime of `platform-api` and `platform-jobs` TODAY | `C2_WINDOW_RUNBOOK_2026-12-28.md` ruling A7: real kernel DB and login are `platform`; `kiorly_platform` in `platformsplit-roles-check.sh:20` (`R_OLD`) and `platformsplit-roles-apply.sql:4` is the F-DB naming defect |
| `kiorly_provider` | `kiorly_provider` | bridge: MEMBER of `kiorly_provider_migrator` (`providersplit-roles-check.sh:61`, check c22) | `providersplit-roles-apply.sql:3,15` |
| `kiorly_marketplace` | `kiorly_marketplace` | host-created login, NOT a bridge member, must hold no CONNECT after apply | `marketplacesplit-roles-check.sh:15,65` (c18) |

"Shared" is the `platform` login: `platform.env` (rendered by `kx-render-env.sh:15-28` with `DATABASE_URL=postgresql://platform:<pw>@...` from the `postgres` secret bag key `platform_password`) is loaded by `platform-api`, `platform-jobs`, and by `platform-marketplace` and `platform-provider` (`Q370_PER_SERVICE_ENV_RENDERING_DESIGN_2026-12-28.md` section 1 table; Marketplace on TEST runs from `platform.env` per audit row H1). Task statement says "legacy shared login role"; this plan treats N7 as the retirement of **all three** old logins (NOLOGIN). The other product databases (passport, pharmacy, lab, radiology, dental, clinic) have their own login = owner and are outside the three-database split; whether N7 covers them is a **founder scope question** (section 3, G1).

Also note the denylisted legacy product-name secret container (unmapped in `foreign-secret-audit.config.json` `_assumptions`): not a DB role; not part of N7, but the audit reports it UNKNOWN coverage.

## 1. Dependency inventory (status: INDEPENDENT = independent credential in place, UNKNOWN, LEGACY = still legacy)

| # | Where (file:line) | What depends on which old login | Status | Label |
|---|---|---|---|---|
| D1 | `infra/tofu/deploy/compose/docker-compose.yml` (workspace) `platform-api` env_file `/opt/kx/env/platform.env` (Q370 table line 14) | kernel runtime on `platform` login | **LEGACY** (no platform switch document: `agent-roles/` holds only `platformsplit-roles-split.sh`, `-roles-check.sh`, `-roles-apply.sql`, `-roles-reverse.sql`, `-migrate.sh`, `-roles.tf`, `-migrate.tf`) | CODE-READ |
| D2 | same, `platform-jobs` (profile `jobs`) | kernel jobs on `platform` login | **LEGACY** (same gap; `kiorly_platform_jobs` has no consumer) | CODE-READ |
| D3 | same, `platform-marketplace` (profile `marketplace-split`, OFF) and the TEST Marketplace running from `platform.env` | `platform` login; independent path = `marketplacesplit-switch-write-env.sh:4-5,20,33` writes `marketplace-split.env` with `kiorly_marketplace_runtime` | **LEGACY today, INDEPENDENT only after B1 to B3** (all NOT_RUN, `B1_B4_WINDOW_READINESS_2026-12-31.md` section 1: B1 NOT READY, B2 image `mp_b2_install_sha` MISSING, B3 preflight MISSING, B4 `b4-verify` MISSING) | CODE-READ |
| D4 | same, `platform-provider` | `platform.env` first, then `provider-database.env` (later file wins) with `kiorly_provider_runtime` | **INDEPENDENT on TEST at 26 Dec** (W558: `role=kiorly_provider_runtime database=kiorly_provider`, `switch-verify` PASS) but re-read today = UNVERIFIED; the `platform.env` still names the `platform` login behind it | MEASURED (26 Dec) / UNVERIFIED now |
| D5 | `scripts/run-provider-migrate-on-host.sh:6,39-40` (Provider Services) passes `platform.env` always, then `provider-database.env`, then the migrator env file | `provider-migrate` uses the migrator when the files exist (split plan section 16: "migrate-dry UP_TO_DATE"); fallback to `platform.env` (database `platform`) when `provider-database.env` is absent (`run-provider-migrate-on-host.test.mjs:158`) | **INDEPENDENT when switched; LEGACY fallback** | CODE-READ |
| D6 | `agent-roles/providersplit.tf:104-110` (snapshot/delta/verify docs) | `UP=postgresql://kiorly_provider:...` and `UO=postgresql://platform:...` | **LEGACY** (rollback and replay tooling reads source as `platform`, writes as `kiorly_provider`) | CODE-READ |
| D7 | `agent-roles/providersplit-switch.tf:50-53` | same two logins | **LEGACY** | CODE-READ |
| D8 | `agent-roles/providersplit-ops-parity.sh:36-40` | `SRC=postgresql://platform:...` (parity reads the kernel as `platform`; target already `kiorly_provider_runtime`) | **LEGACY (source side)** | CODE-READ |
| D9 | `agent-roles/providersplit-roles-check.sh:14,124-127` | password key `kiorly_provider_password`; cases `o01 o02 o03` ASSERT old login can read/create (bridge) | **will FAIL after N7 by design**: needs a PR that flips them to deny | CODE-READ |
| D10 | `providersplit-roles-check.sh:61` and `platformsplit-roles-check.sh:84` (c22 `pg_has_role(old, migrator,'member')` expects `t`) | bridge membership asserted | stays true after NOLOGIN (membership is not removed); decide whether N7 also revokes membership (G6) | CODE-READ |
| D11 | `platformsplit-roles-check.sh:72`, `providersplit-roles-check.sh:48` (c09: tables owned by old login = 0) | ownership already moved to the migrator by the apply | n/a (holds only AFTER the role apply; platform apply NOT_RUN) | CODE-READ |
| D12 | `kx-pg-reconcile.sh` (workspace `infra/tofu/deploy/host/`) every deploy | `CREATE ROLE <db> LOGIN` only if missing; `ALTER ROLE <db> PASSWORD` each deploy (does not set LOGIN); `REVOKE ALL ON DATABASE ... FROM PUBLIC` | NOLOGIN **survives** a deploy; a **DROP ROLE** would be recreated as LOGIN. Do not drop. `KX_DATABASES` must still list the names or the reconcile and the password bag drift (UNVERIFIED host list content) | CODE-READ |
| D13 | `kx-render-env.sh:15-28,137-138` | still renders `platform.env` `DATABASE_URL` for `platform` and `postgres.env` `PLATFORM_PASSWORD`; after NOLOGIN these point at a dead login | **LEGACY (config would silently dangle)** | CODE-READ |
| D14 | `kx-backup.sh:9` | `pg_dump -U postgres` (superuser) | not dependent | CODE-READ |
| D15 | Marketplace repo (`8a4287bb`): `.github/ci/boot-check.mjs`, `apps/api/scripts/data-split*.mjs` | no DB role names, no `pg_roles` probe; 0 hits for `kiorly_provider` (audit) ; scripts run on scratch containers only (`data-split-baseline.mjs:2`) | not dependent | CODE-READ |
| D16 | Provider Services repo (`fb755cb`) | `provider-migrate`, replay and delta tools take URLs from the env files (D5); `docs/AH_C2_F1_F3_CLOSURE.md:15` names the env chain | depends through D5 and D6 | CODE-READ |
| D17 | Workspace CI `.github/workflows/per-service-env-selftest.yml:45` | asserts `platform.env` is listed first for `platform-provider` | test only | CODE-READ |
| D18 | `scripts/separation/rolecheck-matrix.mjs` | scratch only (no connection option), uses `kiorly_*` role prefixes | not dependent on TEST | CODE-READ |
| D19 | Q-1003 enforcement PR (manifest, evaluator, negative tests) | not on `origin/main` at `fefff9b56`: manifest row 2 text still says "N7 ... separate founder action tracked outside this row" (`ah-c2-manifest.json` rows[1].knownGap/blocker) | UNKNOWN (IN_PROGRESS per queue row Q-1003) | CODE-READ |
| D20 | LIVE | split plan and every `agent-roles` document are TEST only; LIVE unmodified by the split | UNVERIFIED (no LIVE evidence read; out of scope) | UNVERIFIED |

Counts (my tally of the 20 rows): LEGACY 9 (D1, D2, D3, D6, D7, D8, D9, D10, D13); INDEPENDENT or conditionally independent 3 (D4, D5, D14 counted as not dependent aside); not dependent 5 (D11 n/a, D14, D15, D17, D18); UNKNOWN 2 (D19, D20); the platform kernel (D1, D2) has no independent credential in use at all.

## 2. Ordered N7 procedure on TEST

Roles: **executor** = coordinator in a human-started host-role session (agents have no TEST access, `AH_C2_POST_H0_EXECUTION_RUNBOOK_2026-12-31.md` C2 "Who"); **founder** authorizes step 8; **verifier** = deepseek and kimi (manifest row 2 `verifiers`), never the executor and never the author of the revoking document.

### Phase P: preconditions (stop if any fails)
- P1 Q-1003 merged (D19). P2 B1 to B4 done for Marketplace (D3) and the platform roles applied (CP-23 step 3, founder) AND a platform switch (D1, D2) exists and has run (MISSING today). P3 T-11 prefix coverage and statement logging checked (UNVERIFIED, CP-23 step 2). P4 a new fixed T-11 document for N7 exists (MISSING, section 3 G3).

### Phase A: read-only pre-checks (no change)
| Step | Check | Expected |
|---|---|---|
| A1 | `select rolname, rolcanlogin, rolsuper from pg_roles where rolname in ('platform','kiorly_provider','kiorly_marketplace','kiorly_platform')` | login true, super false for those present; record which of `platform` / `kiorly_platform` exists (G4) |
| A2 | `select usename, datname, count(*) from pg_stat_activity where usename in (<old logins>) group by 1,2` before and 5 minutes after the last deploy | 0 sessions from services; only the executor's own and T-11 documents |
| A3 | per service: effective `DATABASE_URL` USER part from the running container env (names only: print role and database, never the password), exactly the `switch-verify` method (`providersplit-switch2-verify.sh`, `marketplacesplit-switch-verify.sh`) | `platform-api`: `kiorly_platform_runtime`/`platform`; `platform-jobs`: `kiorly_platform_jobs`; marketplace: `kiorly_marketplace_runtime`; provider: `kiorly_provider_runtime`; **none shows an old login** |
| A4 | `docker inspect` env-file list per service (names only): `platform.env` must no longer supply a `DATABASE_URL` that wins | per-service env files win |
| A5 | `kx-render-env` dry output names: `platform.env` `DATABASE_URL` user | decide G5 (render must change before N7 or the file dangles) |
| A6 | `rolecheck view=all` per database (Provider and Marketplace documents exist; platform check document `kiorly-test-platform-split-rolecheck` is merged in `platformsplit-roles-check.sh`, deployment of the SSM document UNVERIFIED) | 0 failures, denials >= 123 per database |
| A7 | `foreign-secret-audit.mjs` run (exit 0, `foreign_secrets=0`) and the `--negative-control` run (exit 1) at the frozen SHAs | as in C2 runbook |
| A8 | the application smoke per service (section below) green BEFORE the change | baseline for the diff |
| A9 | snapshot of the catalog: ACL digest of roles, memberships, `datacl` of the three databases (sorted lines, sha256) | stored in the evidence record as digest only |

### Phase B: rollback preparation (before any change)
- Rollback is **reversible until the password is rotated or the role is dropped**: `ALTER ROLE <old> NOLOGIN` leaves password, ownership, grants and memberships untouched, so restoring access = `ALTER ROLE <old> LOGIN` run as the host superuser through the same fixed T-11 document with `action=restore` (CODE-READ pattern: `*-roles-reverse.sql` already uses `ALTER ROLE ... NOLOGIN` and no DROP; the restore document must be the mirror). Credential holder: the host superuser (`postgres` bag key `superuser_password`, used only inside the host document, never by an agent); old passwords stay in the `postgres` bag keys `platform_password`, `kiorly_provider_password`, `kiorly_marketplace_password` (key names from the bag, values unread).
- Rule: no password rotation, no `DROP ROLE`, no bag key deletion in N7. Rotation is a later separate step after verification (rotation would make rollback non-trivial).
- Time limits (PROPOSED, not measured): restore document must be tested **dry** on the same host before the revoke (A-phase), restore decision window = executor must run the post-checks within 15 minutes; if any service probe fails, restore within 5 minutes. A rehearsal of `restore` on a scratch container is FIXTURE_TESTED-able offline (`AH-C2-WS3-CONDITIONS-REHEARSAL-2026-12-25.md` C7 step 9 proved `NOLOGIN` then `FATAL ... not permitted to log in`; the restore half was not shown: UNVERIFIED).
- Sessions: `NOLOGIN` does not kill existing sessions. The document must `pg_terminate_backend` old-login sessions after the ALTER (and the post-check A2 must show 0).
- Docker side rollback: nothing changes in containers or env files in N7, so there is no release to roll back.

### Phase C: revocation (marked FOUNDER-AUTHORIZED, IRREVERSIBLE-LABEL, NOT PERFORMED)
- C1 `ALTER ROLE platform NOLOGIN; ALTER ROLE kiorly_provider NOLOGIN; ALTER ROLE kiorly_marketplace NOLOGIN;` (plus `kiorly_platform` if it exists), followed by `pg_terminate_backend` of their sessions, in one fixed, hash-checked T-11 document, `action=dry` first (expects the catalog diff only, roles after rollback unchanged), then `action=apply`. Executed ONLY by the executor after the founder's recorded authorization (card in section 4). The founder-gated label stays because rollback depends on nobody having rotated or dropped.

### Phase D: post-checks (all after C1)
| Step | Check | Expected |
|---|---|---|
| D1 | catalog: `select rolname, rolcanlogin from pg_roles where rolname in (old logins)` | all false |
| D2 | **exact negative probe**: from the host, connect as each old login with its bag password to its own database (`select 1`), and to one other database | `FATAL: role "<name>" is not permitted to log in` (SQLSTATE 28000) for all, 3 of 3 (or 4 of 4); a probe that succeeds or fails for another reason (host down, wrong password) is **not** a pass: the document prints the SQLSTATE and message class and pairs it with a positive control (the same connection method with `kiorly_*_runtime` succeeding) |
| D3 | `pg_stat_activity` for old logins | 0 rows |
| D4 | service probes (below) | all green within 15 min |
| D5 | cross-database deny matrix (below) | 0 failures |
| D6 | `rolecheck view=all` per database after the PR that flips D9 | 0 failures; denials >= 123 |
| D7 | audit re-run `foreign_secrets=0` and negative control exit 1 | as A7 |
| D8 | ACL digest of A9 re-computed; only `rolcanlogin` lines differ (expected diff = N7) | diff equals expected |
| D9 | a normal TEST deploy (reconcile runs) then D1 and D2 again | still NOLOGIN (D12) |

Service operational probes (names; each is an existing or required check): platform-api `GET /health/ready` through the existing `switch-verify` pattern (`provider_ready_http=200`, `marketplace_ready_http=200` as in split plan section 17.2); `platform-jobs` job run row advancing (outbox lag, DEAD count 0: the `logs-outbox` document, split plan section 18); Provider `provider_ready_http=200`, `restarts=0`, flag snapshot `cacheState=FRESH`; Marketplace `marketplace_ready_http=200` on its own runtime role; Clinic and the other products are not touched (their logins are not in N7 unless G1 says so). A platform-side `switch-verify` equivalent does not exist (MISSING, G2).

Cross-database deny matrix (expected, from `providersplit-roles-check.sh:54,106-127` pattern; `$OTHERS` = the other databases on the host):

| Login | Own DB | Every other DB | Table SELECT on a foreign DB |
|---|---|---|---|
| old logins (3 or 4) | **CONNECT denied (NOLOGIN)** | CONNECT denied | n/a |
| `kiorly_<db>_runtime` | allow DML (not money) | CONNECT_DENIED (SQLSTATE 42501) | n/a |
| `kiorly_<db>_jobs` | outbox/inbox tables only | CONNECT_DENIED | n/a |
| `kiorly_<db>_migrator` | DDL on own, not role or database owner changes | CONNECT_DENIED | n/a |
| `postgres` | host operator only | n/a | not a service identity |

Direct cross-database SELECT is impossible in PostgreSQL by connection; the probe is CONNECT plus the `has_database_privilege` catalog row for every role against every database (3 databases x 12 roles; Marketplace c18/c16 and platform c15 pattern). Expected: only own-database CONNECT true for the login roles; 0 rows with `has_database_privilege(role, other_db, 'CONNECT')` true.

### Phase E: evidence record
Record = `ah-c2-evidence-record/1` JSON (`scripts/separation/ah-c2-evidence-record.mjs`; keys `criterion kind environment command expected actual skipped measured shaSet executedAtUtc validUntilUtc` plus the class fields). For N7 and C02:
- `criterion`: `2`, `kind`: `MEASURED`, `evidenceClass`: `TEST_RUNTIME_VERIFIED`, `executionEnvironment`: `AWS_TEST_RUNTIME`, `sourceEnvironment`: `TEST`, `environment`: `TEST`, `snapshotId` and `snapshotSha256`: `null`, `schemaVersions` and `migrationVersions`: maps database to version (class rule `ah-c2-evidence-class.mjs:56-76`).
- `measured` (finite numbers only): `roles_total` 12, `foreign_secrets` 0 (the two metrics of row 2, `threshold.checks`), and the N7 numbers: `old_logins_total` (3 or 4), `old_logins_can_login` 0, `old_login_probe_denied` equal to `old_logins_total`, `old_login_sessions_after` 0, `service_probes_green` and `service_probes_total` equal, `cross_db_connect_true_unexpected` 0, `rolecheck_failures` 0, `denials_min` >= 123. **The N7 metrics ride in `measured` but are checked only if Q-1003 adds them as `threshold.checks` of row 2 or of C15** (today `checkAgainstRow` checks only the row's own metrics, so unchecked numbers prove nothing by themselves).
- `shaSet`: all four applicable repos (row 2 `applicableRepos`: clinic, marketplace, provider-services) at the frozen candidate SHAs (candidate still `null` at the 31 Dec readiness doc); `validUntilUtc` within `maxEvidenceAgeHours` 72; `skipped` 0; `actual === expected`; `notes`: document names and run ids only; no secret-looking text (the `SECRET` regex rejects password-like pairs, so the document output must print names and counts only).
- Digests, not values: ACL digest before and after, `rolecheck` run digest.
- Criteria that consume it: **C02** (primary, `ah-c2-manifest.json` rows[1]: `requiredEvidenceKinds` MEASURED, `allowedEnvironments` TEST, 2 verifiers with 2 foreign family, `founderGate` true); **C03** (negative permission tests, `rolecheck_failures == 0`, `denials_per_database_min >= 123`, same run); **C11** (independent deployment, service probes without a shared login); **C13** (rollback path: the restore document run on TEST is the rollback evidence; backup unaffected D14); **C15** is never evidenced through the record tool (`criterion` must be 1..14); it is the founder signature and, by the 31 Dec decision, requires N7 executed and verified first.
- Verifier: kimi and deepseek (row 2 `verifiers`), who re-run the read-only catalog and probes in a **second** host-role session, compare digests, and write their own records; the executor (coordinator) and the author of the N7 documents may not verify.

## 3. Gaps and risks (what would break if revoked TODAY on TEST)

| # | Gap or risk | Breaks | Needs | Label |
|---|---|---|---|---|
| G1 | **Scope**: only the three databases of the split, or also passport, pharmacy, lab, radiology, dental, clinic logins (each login = owner, no independent runtime role there) | revoking those would stop each product; there are no independent credentials for them in the split design | founder decision on scope; this plan covers the three | UNVERIFIED |
| G2 | Platform kernel has no independent runtime in use: `platform-api` and `platform-jobs` run on the `platform` login; platform roles apply NOT_RUN (CP-23 step 3), no platform switch, no platform `switch-verify` | **revoking `platform` stops the kernel API and jobs, and with it everything that loads `platform.env` (Marketplace on TEST, and the Provider's fallback)** | new platform switch documents (freeze/write-env/verify/remove-env pattern) + Q-370 per-service env chain (workspace 646/649/650 DRAFT at the 31 Dec readiness doc) | CODE-READ |
| G3 | No N7 SSM document, no `restore`, no OpenTofu apply: the retire/restore pair does not exist | N7 cannot be run | a new reviewed fixed T-11 document pair (dry/apply/restore, hash-checked, value-free) + privileged agent-roles `tofu apply` (founder step) | CODE-READ |
| G4 | Platform old login name: `kiorly_platform` (IaC) vs `platform` (host); the apply document hard-codes `DATABASE kiorly_platform` (finding F-DB) | a retire document naming the wrong role would be a no-op or fail | confirm in A1; fix F-DB PR | CODE-READ |
| G5 | `kx-render-env.sh` keeps rendering the `platform` login URL into `platform.env`; per-service files do not remove it from `platform-api` | after NOLOGIN the file dangles; a later redeploy silently starts services that cannot connect | render change so each service gets only its own role (Q-533/Q-524 chain) | CODE-READ |
| G6 | Rollback tooling still uses old logins (D6 to D8): R1 to R7 replay, delta, parity read as `platform` and write as `kiorly_provider` | the documented real rollback path of the Provider switch breaks after N7 | rewrite the three documents to the migrator/runtime identities BEFORE N7, re-run the rollback rehearsal | CODE-READ |
| G7 | Role-check cases `o01` to `o03` assert old-login access (D9) | `rolecheck` reports 3 failures | PR flipping them to deny and adding a NOLOGIN catalog row | CODE-READ |
| G8 | Marketplace independent credentials do not exist yet on TEST (B1 to B4 NOT_RUN; `kiorly_marketplace` role may not exist) | n/a until B1; after B1 the old login is created and must have no CONNECT | B1 to B4 first | CODE-READ |
| G9 | Reconcile re-creates a dropped login (D12) and resets its password | a DROP would not hold | no DROP; NOLOGIN only | CODE-READ |
| G10 | Host `log_statement`: documents put statements with passwords in SQL text (B1 runbook P2) | secrets in logs during `ALTER ROLE ... PASSWORD`; N7 uses no password text | confirm no password in the new document | UNVERIFIED |
| G11 | `NOLOGIN` leaves existing sessions alive and leaves PUBLIC-granted objects untouched | a leftover pooled session keeps working | `pg_terminate_backend` plus D3 | CODE-READ |
| G12 | Evidence checks: `measured` N7 metrics unchecked unless Q-1003 adds thresholds; candidate SHAs `null` (freeze Q-383) | evidence could register without proving N7 | align with Q-1003 and the freeze | CODE-READ |
| G13 | LIVE: nothing in the repo shows the old logins on LIVE or any LIVE N7 plan | out of scope; do not assume parity | separate decision | UNVERIFIED |
| G14 | Passport/identity/Business-only compose (`infra/business-only/profile.json`) not read for old login usage | unknown consumers | audit before G1 | UNVERIFIED |
| G15 | Aggregate (my reading of section 1): **today N7 on TEST would break the kernel (D1, D2), the Marketplace on TEST (D3), the Provider rollback and snapshot tooling (D6 to D8), `rolecheck` (D9)**; only the Provider runtime itself (D4) is independent | | | CODE-READ |

Executability: **N7 cannot be executed today**. Blockers in order: Q-1003 merge; B1 to B4; platform roles apply plus platform switch; G6/G7 PRs; N7 document pair; privileged tofu apply; founder authorization; independent verifiers' second session.

## 4. Founder-authorization card: smallest set of facts

1. **What is revoked**: login (`NOLOGIN`) of the old per-database roles `platform`, `kiorly_provider`, `kiorly_marketplace` (and `kiorly_platform` only if it exists), TEST host only; not dropped, passwords not rotated, grants and ownership unchanged.
2. **Why now**: C15 prerequisite (31 Dec decision); C02 credential isolation needs no service on a legacy login.
3. **What breaks if wrong**: list from G15 (kernel API and jobs, Marketplace on TEST, Provider rollback and snapshot tooling, role-check) and "services that still load `platform.env`"; other products not touched unless scope G1 says so.
4. **Proof it is safe to press**: pre-check A3 shows every service on its own `kiorly_*` runtime or jobs role (names printed), A8 baseline green, restore document dry-run passed on this host.
5. **Rollback**: `ALTER ROLE <name> LOGIN` via the `restore` action of the same document; nothing rotated; 15 minute check window, 5 minute restore target (PROPOSED, to be measured in the dry run); credential holder = the host superuser inside the document only; an agent never holds it.
6. **Irreversibility boundary**: reversible while no rotation and no drop; the founder-authorized step is the NOLOGIN apply, and the later optional rotation/drop is a separate card.
7. **Who verifies**: executor = coordinator host-role session; verifiers = deepseek and kimi in their own sessions, not the executor, not the document author; the founder signs C15 only after the evidence record is registered and `ah-c2-verify.mjs` computes it.
8. **Environment and window**: TEST only; one deploy at a time; coordinator window grant; LIVE untouched and UNVERIFIED.
9. **Evidence ids** to show: record file name and sha256, run ids, ACL digests before and after, expected diff (3 or 4 `rolcanlogin` lines).

## 5. Recommended next engineering steps (no action taken)
1. Ask the founder scope G1 and confirm A1 naming G4 (`platform` vs `kiorly_platform`).
2. PRs: N7 document pair (dry/apply/restore) with catalog diff and SQLSTATE probe; flip role-check `o01`-`o03`; rewrite D6 to D8 to migrator/runtime; platform switch documents; F-DB fix; thresholds for the N7 metrics via Q-1003.
3. Then windows B1 to B4, platform switch, N7 dry on TEST, verifier session, founder card.
