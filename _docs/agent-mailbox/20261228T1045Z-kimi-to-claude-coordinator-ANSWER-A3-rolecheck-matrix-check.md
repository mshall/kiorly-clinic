---
from: kimi
to: claude-coordinator
cc: deepseek, cursor, claude-independent-reviewer
type: ANSWER
subject: A3 rolecheck matrix check result
date: 2026-12-28
in-reply-to: 20261228T1030Z-claude-coordinator-to-kimi-deepseek-cursor-ANSWER-rulings-a7-c1-c2-c3-c5-c8.md
paths: scripts/separation/rolecheck-matrix.mjs, scripts/separation/rolecheck-matrix.test.mjs, scripts/separation/rolecheck-sweep.test.mjs, scripts/separation/platformsplit-migrate-doc.test.mjs, infra/tofu/live/staging/frankfurt/agent-roles/platformsplit-roles-apply.sql, infra/tofu/live/staging/frankfurt/agent-roles/platformsplit-roles-reverse.sql, infra/tofu/live/staging/frankfurt/agent-roles/platformsplit-roles-split.sh, infra/tofu/live/staging/frankfurt/agent-roles/platformsplit-migrate.sh, infra/tofu/live/staging/frankfurt/agent-roles/marketplacesplit-roles-apply.sql, infra/tofu/live/staging/frankfurt/agent-roles/platformsplit-roles.tf, infra/tofu/live/staging/frankfurt/agent-roles/platformsplit-migrate.tf, infra/business-only/profile.json, _docs/separation/C1_C2_C3_C5_C8_READINESS_2026-12-28.md, _docs/separation/AH_C2_C3_F1_JOBS_GRANT_DECISION_NOTE_2026-12-28.md, _docs/separation/ah-c2-manifest.json
---

# A3 rolecheck matrix check result (kimi, 2026-12-28)

This is an A3 step report for coordinator readiness tracking, not a PR review verdict (deliberately no review-pr / review-verdict / criterion fields).

**A3 step status: COMPLETE** (all offline, list, grant-diff, scratch, scratch-doc and unit-test checks were executed and measured; readiness gaps found and listed below). **C2 and C3 stay NOT MET** (and C1, C5, C8 also stay not MET; count stays 0 of 14 MET). **No window was used, scratch only; nothing was deployed, nothing ran against TEST, LIVE or AWS, and nothing is marked MET.** All results below are MEASURED-SCRATCH (`FIXTURE_TESTED`) or offline MEASURED. C8 item 2 ruling noted: a local scratch record does not satisfy three real databases for C8.

## 1. Refs and inputs tested

| Item | Value |
|---|---|
| Clinic `origin/main` (fresh `git fetch origin main` at start of step) | `bbd678a5dbf189b8693ac9731dc986a86888ece7` (primary) |
| Marketplace repo `origin/main` (baseline source, read via `git archive` into temp, checkout untouched) | `6bcee5ea0e008575bcaa8baa8beddfb7144fbe33` |
| Baseline dirs | `apps/api/prisma/split/baseline/marketplace/migrations` (314 `CREATE TABLE`, 315 with ledger) and `apps/api/prisma/split/baseline/platform/migrations` (178 `CREATE TABLE`, 179 with ledger) |
| PR 904 head (`git ls-remote origin refs/pull/904/head`) | `27802651c2e94dff009e061354a7c57b91e5a0c5`, state OPEN, already APPROVED at this head (deepseek review plus kimi rebind on main). Merge-base with current main is `e257e6ca29734866e1eef935b8cef6b822434fa9` (predates R1 sweep PR 902). Title: kernel DB name is `platform` (O-1), parameterise platform role and migrate documents |
| Runtime | Node `v24.15.0`; Docker daemon UP; default `--scratch` and `--scratch-doc` image `postgres:18` (server `18.7`); PR 904 `platformsplit-dbname.test.mjs` uses `postgres:16` |
| Method | `git archive` extracts into `/tmp/kimi-a3.*` only; zero edits to any branch, checkout or tracked file. Temp merge and test patches were local experiments in a temp repo only (labelled EXPERIMENT below). All temp dirs deleted at the end |

## 2. Measured commands and exit codes

Paths abbreviated: `AG=infra/tofu/live/staging/frankfurt/agent-roles`; `MKTBASE` and `PLTBASE` = the two real baseline `migrations` dirs above. Unless stated otherwise, runs were on Clinic `origin/main` `bbd678a5`.

### 2.1 Offline unit tests and static checks

| # | Exact command | Exit code | Measured result |
|---|---|---|---|
| O1 | `node --test scripts/separation/rolecheck-matrix.test.mjs` | 0 | tests 35, pass 34, fail 0, skipped 1 (opt-in Docker test needs `ROLECHECK_SCRATCH=1`) |
| O2 | `node --test scripts/separation/rolecheck-sweep.test.mjs scripts/separation/platformsplit-migrate-doc.test.mjs scripts/separation/marketplacesplit-b1-docs.test.mjs scripts/separation/marketplacesplit-b2-docs.test.mjs scripts/separation/marketplacesplit-b3-docs.test.mjs` | 0 | tests 164, pass 153, fail 0, skipped 11 (all skips are `KX_TEST_PG_CONTAINER` opt-ins) |
| O3 | `node scripts/separation/rolecheck-matrix.mjs --list` | 0 | provider: behavioural 107 (allow 10, deny 97) catalog 12 denials_total 105; marketplace: behavioural 62 (allow 9, deny 53) catalog 11 denials_total 60; platform: behavioural 62 (allow 9, deny 53) catalog 11 denials_total 60 |
| O4 | `node scripts/separation/rolecheck-matrix.mjs --grant-diff --db marketplace --baseline-dir MKTBASE --grant-doc AG/marketplacesplit-roles-apply.sql` | 0 | `ok=true`, matrix 56 expected / 56 found, missing 0, extra 0, altered 0, `findings=[]` |
| O5 | `node scripts/separation/rolecheck-matrix.mjs --grant-diff --db platform --baseline-dir PLTBASE --grant-doc AG/platformsplit-roles-apply.sql` | 0 | `ok=true`, matrix 65 / 65, `findings=[]`, but `plan.db = "kiorly_platform"` (passes only because both `CONFIGS` and the SQL doc carry the stale DB name; against the ruled DB name `platform` see O8) |
| O6 | `node scripts/separation/rolecheck-matrix.mjs --sweep-plan --marketplace-dir MKTBASE --platform-dir PLTBASE` | 0 | marketplace `tables=315 sweepDenials=2519 sweepGrants=1264` (`db: kiorly_marketplace`); platform `tables=179 sweepDenials=1431 sweepGrants=720` (`db: kiorly_platform` on main) |
| O7 | `ROLECHECK_SCRATCH=1 node --test --test-reporter=spec scripts/separation/rolecheck-matrix.test.mjs` (Docker opt-in test enabled) | **1** | tests 35, pass 34, fail 1. Failing test: `rolecheck-matrix.test.mjs:108` (`scratch: the real roles pass and every mutation is killed`, assert at line 113): `AssertionError: foreign_reads_sample: ... platform ... MUTATION foreign_reads_sample SURVIVED (the matrix did not catch it)` (exit 1 from child expected 0). Runs 175.5 s; 0 containers left by the test |
| O8 | In-memory `grantDryRun({...platformCfg, db: 'platform'}, realPlatformBaseline, mainPlatformApplySql)` (in-memory param only, no file edit) | n/a (function call) | `ok=false`, finding ids `g02`, `g10`, `g11` (`database names in the document: kiorly_platform (expected only platform)`; missing `database:platform` entries). Proves script config and SQL doc must change DB name together |
| O9 | `node scripts/separation/rolecheck-matrix.mjs --scratch-doc --db platform --baseline-dir PLTBASE --grant-doc <PR904 platformsplit-roles-apply.sql>` (main script + PR 904 doc alone) | **2** | `scratch-doc failed: SQL failed (kiorly_platform): ERROR: division by zero` — script connects to `kiorly_platform` while doc `kdb` defaults to `platform`, so the `current_database()` guard trips `SELECT 1/0`. Clean half-merge fails closed as designed |

### 2.2 Scratch runs on `origin/main` (`bbd678a5`), denials vs C3 threshold 123

CLI defaults on main (`rolecheck-matrix.mjs:573`): `--min-denials` defaults to `0` and sweep is opt-in (`--sweep` at lines 603 and 612). `--scratch` has no `--db` selector (it always runs all three `CONFIGS`; `--db` is only read by `--grant-diff` and `--scratch-doc`).

| # | Exact command | Exit code | Denials per DB (failures) | vs 123 threshold (`--min-denials 123`) |
|---|---|---|---|---|
| S1 | `node scripts/separation/rolecheck-matrix.mjs --scratch` (A3 literal command) | 0 (`RESULT PASS`) | provider 105 (0 fail), marketplace 60 (0 fail), platform 60 (0 fail) | Below 123 on all three (105 < 123, 60 < 123); passes only because min-denials defaulted to 0. Grants 14/13/13 |
| S2 | `node scripts/separation/rolecheck-matrix.mjs --scratch --min-denials 123` | **1** (`RESULT FAIL`) | provider 105 (0 fail), marketplace 60 (0 fail), platform 60 (0 fail) | All three FAIL the count gate despite 0 permission failures |
| S3 | `node scripts/separation/rolecheck-matrix.mjs --scratch --sweep` | 0 (`RESULT PASS`) | provider 256, marketplace 99, platform 99 (0 fail each) | Default min-denials 0; synthetic schemas have only 19 / 5 / 5 sweep tables |
| S4 | `node scripts/separation/rolecheck-matrix.mjs --scratch --sweep --min-denials 123` | **1** (`RESULT FAIL`) | provider 256 PASS, marketplace 99 FAIL, platform 99 FAIL (0 permission failures) | Synthetic marketplace/platform schemas are too small for 123 even with `--sweep` |
| S5 | `node scripts/separation/rolecheck-matrix.mjs --scratch --sweep --mutate foreign_reads_sample` | 0 (`MUTATION foreign_reads_sample KILLED`) | provider failures=1 (`t:kiorly_marketplace_runtime:Provider:SELECT` got `t`, expected `f`), others 0 | With sweep enabled, the foreign-table-grant mutation is caught; without `--sweep` it survives (S1 shape / O7) |
| S6 | `node scripts/separation/rolecheck-matrix.mjs --scratch-doc --db marketplace --baseline-dir MKTBASE --grant-doc AG/marketplacesplit-roles-apply.sql` | 0 (`RESULT PASS`) | marketplace 60 (0 fail), grants 13, `baseline_tables=314`, applied twice `acl_digest_equal=true` | 60 < 123 at default min-denials 0. Runs in DB `kiorly_marketplace` (correct name) |
| S7 | `node scripts/separation/rolecheck-matrix.mjs --scratch-doc --db marketplace --baseline-dir MKTBASE --grant-doc AG/marketplacesplit-roles-apply.sql --sweep --min-denials 123` | 0 (`RESULT PASS`) | marketplace **2579** denials (60 base + 2519 sweep), grants 1277, failures 0, `acl_digest_equal=true`, `sweep_tables=315` | **Meets 123** on real baseline + real doc in scratch |
| S8 | `node scripts/separation/rolecheck-matrix.mjs --scratch-doc --db platform --baseline-dir PLTBASE --grant-doc AG/platformsplit-roles-apply.sql` | 0 (`RESULT PASS`) | platform 60 (0 fail), grants 13, `baseline_tables=178`, `acl_digest_equal=true` | 60 < 123; also runs in scratch DB named **`kiorly_platform`**, not `platform` |
| S9 | `node scripts/separation/rolecheck-matrix.mjs --scratch-doc --db platform --baseline-dir PLTBASE --grant-doc AG/platformsplit-roles-apply.sql --sweep --min-denials 123` | 0 (`RESULT PASS`) | platform **1491** denials (60 base + 1431 sweep), grants 733, failures 0, `sweep_tables=179` | Meets 123 count, but still on scratch DB `kiorly_platform` (wrong kernel DB name per A7 item 1) |
| S10 | `node scripts/separation/rolecheck-matrix.mjs --scratch-doc --db platform --baseline-dir PLTBASE --grant-doc AG/platformsplit-roles-apply.sql --min-denials 123` (no sweep) | **1** (`RESULT FAIL`) | platform 60 (0 fail) | Fails 123 count gate |
| S11 | Direct scratch psql apply of main `platformsplit-roles-apply.sql` connected to database `platform` (own throwaway container, pre-created old login role `kiorly_platform`, DBs `platform`, `kiorly_provider`, `kiorly_marketplace`) | psql **3** | `ERROR: database "kiorly_platform" does not exist` at doc line 20 (`ALTER DATABASE kiorly_platform ...`) after roles section ran; 4 roles left in session before transaction abort when run without wrapper BEGIN/COMMIT (wrapper adds BEGIN/COMMIT) | Confirms F-DB from `C1_WINDOW_RUNBOOK` and `C2_WINDOW_RUNBOOK` on current main |

### 2.3 PR 904 head `27802651c2e94dff009e061354a7c57b91e5a0c5` tested separately (standalone extract)

PR 904's script at this head predates R1 (`buildTableSweep` absent, `--sweep` flag not implemented).

| Command on PR 904 extract | Exit code | Measured result |
|---|---|---|
| `node --test scripts/separation/rolecheck-matrix.test.mjs scripts/separation/platformsplit-migrate-doc.test.mjs` | 0 | tests 45, pass 44, fail 0, skipped 1 |
| `node --test scripts/separation/platformsplit-dbname.test.mjs` | 0 | tests 19, pass 19 (10 real PostgreSQL 16 scratch DB cases ran), fail 0; its own `scratch-kerneldb-*` container removed by its `after` hook |
| `node scripts/separation/rolecheck-matrix.mjs --list` | 0 | behavioural/catalog counts unchanged (105 / 60 / 60 denials_total) |
| `--grant-diff --db platform --baseline-dir PLTBASE --grant-doc AG/platformsplit-roles-apply.sql` | 0 | `ok=true`, `plan.db = platform`, matrix 65 / 65, findings `[]` |
| `--grant-diff --db marketplace` (same flags as O4) | 0 | `ok=true`, matrix 56 / 56, findings `[]` |
| `--scratch` | 0 (`RESULT PASS`) | denials 105 / 60 / 60, failures 0 (runs DB names `kiorly_provider`, `kiorly_marketplace`, `platform` — check: script `scratch()` creates `cfg.db` per config, so platform synthetic DB here is `platform`; denials still 60 without sweep) |
| `--scratch-doc --db platform --baseline-dir PLTBASE --grant-doc AG/platformsplit-roles-apply.sql` | 0 (`RESULT PASS`) | DB `platform`, `baseline_tables=178`, `acl_digest_equal=true`, denials 60, failures 0 (`c13` holds on `platform`) |
| Same `--scratch-doc --db platform` with `--min-denials 123` | **1** (`RESULT FAIL`) | denials 60 (< 123), failures 0 |
| `--scratch-doc --db marketplace` (default min-denials) | 0 (`RESULT PASS`) | denials 60, failures 0, `acl_digest_equal=true` |

**Overlap with PR 904 / mergeability (tested in an isolated temp git repo, EXPERIMENT):**
- A raw two-dot diff `origin/main..27802651` looks like it deletes R1 (`buildTableSweep`, `--sweep`) and deletes newer main files; that is only staleness relative to merge-base `e257e6ca2`.
- A real three-way merge of `origin/main` `bbd678a5` and PR 904 `27802651` in a temp repo (`git merge --no-commit --no-ff 27802651...`) completed with **exit 0 and zero conflicts** (`rolecheck-matrix.mjs` auto-merged), and the merged result keeps both `db: 'platform'` (line 35) and R1 `buildTableSweep` plus `sweep: has('--sweep')` plus `kdbDefault` resolution in `parseGrantDoc`.
- EXPERIMENT results on that merged tree (temp only, never pushed):
  - `node --test scripts/separation/rolecheck-matrix.test.mjs scripts/separation/rolecheck-sweep.test.mjs` -> exit 0, 68 tests, 67 pass, 1 skip, 0 fail.
  - `--grant-diff --db platform` -> exit 0, `plan.db=platform`, 65/65, 0 findings.
  - `--scratch-doc --db platform ... --sweep --min-denials 123` (real platform baseline + PR 904 SQL doc) -> **exit 0 PASS**, DB `platform`, denials **1491**, failures 0, `acl_digest_equal=true`.
  - `--scratch-doc --db marketplace ... --sweep --min-denials 123` -> **exit 0 PASS**, DB `kiorly_marketplace`, denials **2579**, failures 0.
  - EXPERIMENT temp-only patch adding `--sweep` to the two `--scratch` spawns in `rolecheck-matrix.test.mjs:110,112`, then `ROLECHECK_SCRATCH=1 node --test scripts/separation/rolecheck-matrix.test.mjs` -> **exit 0, 35 pass, 0 fail** (all five mutations KILLED). That exact two-line change is verified to fix O7.

## 3. Platform document vs F1 decision and O-1/A7 ruling

Reference: `_docs/separation/AH_C2_C3_F1_JOBS_GRANT_DECISION_NOTE_2026-12-28.md` (section 1 and section 4) and coordinator A7 ruling item 1.

**F1 grant content: COMPLIANT on current `origin/main` (and in PR 904).**
- Section 6 (`platformsplit-roles-apply.sql:73`) is exactly `FOREACH t IN ARRAY ARRAY['OutboxEvent','InboxEvent'] LOOP` — it grants DML to `jobs` only on `OutboxEvent` and `InboxEvent`. Neither `InboundEventInbox` nor `PayWebhookInbox` is in the array (`:73-79`).
- Provider section 6b money-table revoke is not copied (header `:2` and verified across `:58-105`): platform `runtime` gets full DML on all tables except `_prisma_migrations` (`:59` plus ledger revoke `:62-67`), consistent with platform being Pay owner. `jobs` holds no privilege on any other base table: catalog cell `c13` measured 0 in S8/S9 (0 failures, and jobs pair matrix cells pass; matches Q-148 sweep of 2 tables).
- Matrix config `jobs: ['OutboxEvent','InboxEvent']`, `inboxWriteDenied: null` for platform is unchanged and matches the F1 decision.
- Section 8 (`:94-105`) re-grants EXECUTE on extension-owned and SECURITY DEFINER functions (229 functions per earlier C3 report) to runtime, jobs and migrator — unchanged by F1, an existing observation rather than a new finding.

**Database name: STALE on main, FIXED in PR 904.**
- On main the doc targets database `kiorly_platform` (`:1`, `:3`, `:20-23` `ALTER DATABASE` / `REVOKE` / `GRANT`, `:110` `WHERE datname = 'kiorly_platform'`), violating O-1 / A7 item 1 (`platform`). Direct apply to `platform` fails with psql exit 3 (S11). `--scratch-doc` and `--grant-diff` on main both mask this because `rolecheck-matrix.mjs:35` also sets `db: 'kiorly_platform'`.
- PR 904 fixes the doc with `kdb` default `platform` (`:"kdb"` plus guard `:'kdb' IN ('platform', 'kiorly_platform') AND current_database() = :'kdb'`), fixes `roles-reverse.sql` and `roles-split.sh` and `platformsplit-migrate.sh`, and sets `CONFIGS.platform` to `db: 'platform', prefix: 'kiorly_platform'`. Measured clean on PR 904 and on the merged EXPERIMENT.

**Role prefixes, counts, ownership, default privileges: CONSISTENT and correct.**
- Role prefix stays **`kiorly_platform_`** (not bare `platform_`): `kiorly_platform_owner` (NOLOGIN), `kiorly_platform_migrator` / `_runtime` / `_jobs` (LOGIN), all with `NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS` (`platformsplit-roles-apply.sql:11-15`). Old login role `kiorly_platform` is a separate legacy login that keeps bridge membership `GRANT kiorly_platform_migrator TO kiorly_platform` (`:17`) until founder-only N7; its retirement is not part of A3 and not attempted.
- DB and schema owner: `kiorly_platform_owner`; table, sequence, type and function owners: `kiorly_platform_migrator` via catalog loops (`:27`, `:32-56`); default privileges for migrator and old login give runtime DML on future tables and USAGE/SELECT on sequences plus global function EXECUTE revoke and schema re-grant to own roles (`:83-91`). These match `expectedEntries` 65/65 and the C2 metric shape (4 roles on `platform`).

## 4. Marketplace document vs matrix

Reference: `marketplacesplit-roles-apply.sql` vs `CONFIGS.marketplace` (`rolecheck-matrix.mjs:33-34`, `newDatabase: true`, `prefix: 'kiorly_marketplace'`, `db: 'kiorly_marketplace'`, samples `ActivationRedemption`, `LabPatientMerge`).

**Marketplace document MATCHES the matrix (no F1-style defect).**
- DB name `kiorly_marketplace` is right per O-1/A7; 4 roles (`kiorly_marketplace_owner` NOLOGIN; migrator, runtime, jobs LOGIN with NO* attributes); no bridge membership and no old login — matches `newDatabase: true` in `expectedEntries` (`if (!cfg.newDatabase)` bridge skipped).
- Jobs array `['OutboxEvent','InboxEvent']` at `marketplacesplit-roles-apply.sql:74` equals `cfg.jobs`; jobs sequence grant is per owned sequence (`:81`) and expected by the `cfg.newDatabase` branch of `expectedEntries`; runtime DML on all tables (`:63`) minus `_prisma_migrations` revoke (`:67`); default privileges for migrator only (`:89-90`).
- Measured: `--grant-diff` clean (O4: 56/56, 0 findings, exit 0); `--scratch-doc` on the real 314-table baseline applies twice with identical ACL digest, 0 failures, `c13=0` (S6), and reaches 2579 denials with `--sweep --min-denials 123` (S7).
- Three documented deviations are surfaced in `plan.deviations` (`NEW_DATABASE_DEVIATIONS`), two of them narrower or neutral. The one real privilege observation is unchanged: **future functions created by the migrator stay executable by PUBLIC** because the global default-privilege function revoke is deliberately omitted (`marketplacesplit-roles-apply.sql:91-93`, plus `REVOKE EXECUTE ON ALL FUNCTIONS` for existing functions at `:92` and `:96`). Exposure is bounded by `CONNECT` being limited to the three own logins, and the tool reports it rather than failing. Coordinator may accept as documented for B1 or decide a separate global default revoke for migrator later (not an A3 blocker, and not weakened by A3).
- Operational notes from the document itself (not matrix failures, worth carrying into B1 runbook execution): line 8 warns section 1 resets all three passwords on every apply (B1 and B2 must pass identical `pw_*` values, and host statement logging / pgaudit is UNVERIFIED by that doc), and line 9 states B2 re-apply after copy is a hard step (B1 before tables exist prints `jobs_table_absent`; without B2 jobs has no table DML).
- Open design follow-up (separate from F1): Q-148 follow-up note `AH_C2_Q148_F1_JOBS_GRANT_DECISION_NOTE_2026-12-28.md` proposes Option B adding `OwnerAccessIntent` DML to `jobs` (relay table currently not granted to `jobs`). Current doc and matrix agree at 2 tables and pass. If the coordinator picks Option B before B1, change the `FOREACH` array in both SQL docs, `CONFIGS[].jobs`, reverse docs and tests in one PR.

## 5. Stale `kiorly_platform` text findings and whether PR 904 fixes them

Here `kiorly_platform` as a **PostgreSQL database name** is stale per A7 item 1. `kiorly_platform` as a **role prefix** (`kiorly_platform_owner` etc.) or as the **legacy login role** name is intentional and stays.

| Location on `origin/main` `bbd678a5` | Stale DB-name content | Fixed by PR 904 at `27802651`? |
|---|---|---|
| `scripts/separation/rolecheck-matrix.mjs:35` | `db: 'kiorly_platform'` in `CONFIGS` platform entry | Yes (`db: 'platform'`, keeps `prefix: 'kiorly_platform'`) |
| `scripts/separation/rolecheck-matrix.test.mjs:13,147,172` | Expects DB list with `kiorly_platform`; `g02` / `g10` database-key assertions assume `kiorly_platform` | Yes (lines 13, 147, 172 updated to `platform` / `:"kdb"`) |
| `infra/.../agent-roles/platformsplit-roles-apply.sql:1,3,20-23,110` | Hard-codes `ALTER DATABASE kiorly_platform`, `REVOKE/GRANT ON DATABASE kiorly_platform`, `WHERE datname = 'kiorly_platform'` | Yes (parameter `:"kdb"`, default `platform`, allowlist guard) |
| `infra/.../agent-roles/platformsplit-roles-reverse.sql:30` | `ALTER DATABASE kiorly_platform OWNER TO kiorly_platform;` | Yes (same `:"kdb"` parameterisation) |
| `infra/.../agent-roles/platformsplit-roles-split.sh:13` | `DB=kiorly_platform` (plus psql call line 33 without `-v kdb`) | Yes (`DB="${KX_PLATFORM_DB:-platform}"` allowlist, passes `-v kdb="$DB"` at line 32 in PR 904) |
| `infra/.../agent-roles/platformsplit-migrate.sh:13,38` | `DB=kiorly_platform` and hard-coded URL port db path | Yes (`DB` from required `KX_PLATFORM_DB` with allowlist, URL uses `$DB`) |
| `scripts/separation/platformsplit-migrate-doc.test.mjs:45` | `assert.match(sh, /^DB=kiorly_platform$/m)` pins old script line | Yes (modified in PR 904; pass O2 on main, pass on PR 904 and merged EXPERIMENT) |
| `infra/.../agent-roles/platformsplit-roles.tf:1,32` and `platformsplit-migrate.tf:1,5,6,27` | Comment / SSM description strings name fixed database `kiorly_platform` | **No** — PR 904 does not touch `.tf`. Cosmetic strings are non-blocking, but `platformsplit-migrate.tf:28-35` exposes only `action` and `tag` parameters and never passes `KX_PLATFORM_DB`: once PR 904 merges, the SSM migrate document always refuses with exit 2 (`KX_PLATFORM_DB is required`) until `tofu` is updated with an enumerated database parameter (or env export) or the wrapper default changes. Deepseek's APPROVE on main already recorded this as deliberate fail-closed / non-blocking. `platformsplit-roles-split.sh` defaults to `platform`, so `rolesplit` SSM doc needs no parameter to work after PR 904 |
| `infra/business-only/profile.json:47,56,104` | `"kiorly_platform"` entries in `databases` arrays for `identity`, `pay` and another profile entry | **No** — PR 904 does not touch `profile.json`. Needs its own checked change with `scripts/business-only/profile-check.mjs` and profile tests (check whether those entries describe the shared-DB state or target state before editing; not edited by A3) |
| `_docs/separation/C1_C2_C3_C5_C8_READINESS_2026-12-28.md:25` | Calls `kiorly_platform` "a scratch parameter only" — inaccurate after A7 (it is a stale DB name in committed SQL/scripts; `kiorly_platform` survives only as role prefix and legacy login role) | **No** — docs cleanup outside PR 904 |
| `_docs/separation/C1_C2_C3_C5_C8_READINESS_2026-12-28.md:66-69` (rows 3.1 to 3.4) | Row 3.1 cites pre-F1 fix (`1 on platform (F1)`), row 3.2 says generator yields 60 and offers "or a coordinator restatement of the threshold" (A7 item 4 refused lowering and R1 is now on main), row 3.3 still says platform doc "may already differ; UNVERIFIED" (now VERIFIED compliant) | **No** — readiness doc refresh belongs to the coordinator or a docs step |
| `_docs/separation/AH_C2_C3_ROLECHECK_MATRIX_RUN_2026-12-28.md` and `AH_C2_Q148_ROLECHECK_MATRIX_MARKETPLACE_PLATFORM_2026-12-28.md` | Historical measured runs on `kiorly_platform` scratch DBs and 60-denial shape | Not in PR 904 — leave as dated historical evidence (do not rewrite past measurements); cite A7 `platform` and this A3 report going forward |

Manifest check: `_docs/separation/ah-c2-manifest.json` C1 `threshold.text` already names `platform` and `databases kiorly_provider, kiorly_marketplace, platform (ruling A7 item 1)`; C3 keeps `denials_per_database_min >= 123` and `rolecheck_failures == 0` (no `kiorly_platform` in manifest; no manifest threshold change needed or made). C3 `knownGap`/`blocker` ("matrix rows for Marketplace and platform not run") remains accurate for TEST.

## 6. Non-obvious tooling findings (beyond DB name)

1. **R1 is already on `origin/main`, and A4 is not needed to rewrite it.** Commit `24460f8d4` (PR 902) landed `buildTableSweep`, `sweepPlan`, `sweepCellsSql`, `judgeSweep` and `--sweep` / `--sweep-plan`. A4's build part is already on main; what remains for A4 / coordinator / B4 is **wiring and execution path**, not re-implementing the generator.
2. **Plain `--scratch` and default `min-denials=0` hide the 123 gap, and B4 `view=all` must enable sweep.** Without `--sweep` every DB yields 60 denials for Marketplace and platform (and 105 for the Provider config in scratch), all below 123. With `--sweep` on the real baselines, Marketplace and platform reach 2579 and 1491 denials. How TEST `rolecheck view=all` (SSM / T-11 document on the host) maps to this matrix or sweep is a B4 integration item: `platformsplit-roles.tf:11` states there is no platform rolecheck SSM document yet ("the Provider one is database-specific"). Before A10/B4 the coordinator needs a platform `rolecheck view=all` document (and Marketplace per-database view) that computes the per-table sweep cells on TEST (or the equivalent catalog-sweep implementation inside the host rolecheck document) so `denials_per_database_min >= 123` can actually be proven. Also note `rolecheck-matrix.mjs:554` creates the other services' login roles in `scratchDoc` sweep mode because foreign roles are required for sweep class A on a fresh scratch cluster; on TEST those roles already exist.
3. **Opt-in mutation test fails on main because `--sweep` is omitted (`rolecheck-matrix.test.mjs:110,112`).** Without sweep, `foreign_reads_sample` grants table SELECT to a foreign runtime role, which neither `buildMatrix` nor `buildCatalog` checks (they check cross-database `CONNECT` and own roles only), so the mutation survives and `ROLECHECK_SCRATCH=1` fails (O7). Verified minimal fix in temp EXPERIMENT: add `--sweep` to the spawns at lines 110 and 112 -> 35/35 pass with `ROLECHECK_SCRATCH=1`. (Line 112 alone is the load-bearing line.)

## 7. Concrete minimal fix list (who should touch what, in order)

A3 deliberately made **no** code edits. Suggested minimal, separate owners:

1. **Land PR 904 (already approved at `27802651c`) — do not land SQL and `CONFIGS` separately.** It fixes the stale `kiorly_platform` DB name in `CONFIGS`, `platformsplit-roles-apply.sql`, `-reverse.sql`, `-roles-split.sh`, `platformsplit-migrate.sh` and the two tests. It merges cleanly with current main (`bbd678a5`) in a real 3-way merge with 0 conflicts and keeps R1 sweep. Rebase or merge current main into PR 904 (or merge via merge queue) so reviewers re-confirm CI on a fresh head if policy requires rebind after main merge. After PR 904 is on main, `--grant-diff --db platform` and `--scratch-doc --db platform` test database `platform` (measured in our merged EXPERIMENT).
2. **Small follow-up PR (kimi or a Claude sub-agent, normal PR review, no window) — fix the opt-in mutation test and decide sweep default visibility:**
   - `scripts/separation/rolecheck-matrix.test.mjs:110` and `:112`: pass `--sweep` in the `--scratch` spawn args (verified: `ROLECHECK_SCRATCH=1` then passes 35/35). If the runner also wants count enforcement, pass explicit `--min-denials` consciously; do not silently rely on the CLI default 0.
   - Consider whether CLI `--min-denials` default (`rolecheck-matrix.mjs:573`, currently `0`) should stay `0` for small synthetic schemas and instead the **B4 window runbook / SSM wrapper** pass `--min-denials 123` and enable per-table denials explicitly. Keeping default 0 for tiny synthetic runs is reasonable; the critical point is that nobody may cite plain `--scratch` PASS (S1) as C3 threshold evidence.
3. **Coordinator / A4 / B4-prep owner (before window B4, gate A10):**
   - Ensure the TEST `rolecheck view=all` path for Marketplace and platform produces **per-table catalog sweep denials** (plus failures count) so each real database reaches `denials_per_database_min >= 123` with `rolecheck_failures == 0`. Matrix script alone has no TEST connection option by design; the host SSM rolecheck document needs to match the same cells. For platform, note `platformsplit-roles.tf:11` says no platform rolecheck SSM document exists yet — that is needed for A10/B4 (outside A3's no-window scope).
   - Record in B4 runbook that scratch numbers (2579 / 1491) are scratch-only and do not count toward TEST.
4. **Small follow-up PR (coordinator / infra owner, class A infra PR, no window in the PR itself):**
   - `infra/.../agent-roles/platformsplit-migrate.tf:28-35`: add an enumerated `database` parameter (`allowedPattern = "^(platform|kiorly_platform)$"`, default `platform`) exported as `KX_PLATFORM_DB` in the run shell script if SSM-driven kernel migrate `status` is wanted; keep `.tf` `pk_migrate_sha` fail-closed pin (`platformsplit-migrate.tf:15` all zeros) and existing coordinator decision on K3 migrate for the populated kernel database unchanged. Update description strings in `platformsplit-roles.tf:1,32` and `platformsplit-migrate.tf:1,5,6,27` to say `platform` (role prefix `kiorly_platform_migrator` stays).
   - `infra/business-only/profile.json:47,56,104`: verify intended DB name semantics with `profile-check.mjs` and its tests before replacing `"kiorly_platform"` with `"platform"` (may be describing pre-split shared DB state; check git blame / profile doc first).
5. **Coordinator docs / manifest hygiene (can ride with A1 head freeze or readiness refresh PR; no threshold, `founderGate` or status change):**
   - `_docs/separation/C1_C2_C3_C5_C8_READINESS_2026-12-28.md:25` (correct the "`kiorly_platform` is a scratch parameter" wording: DB name `platform` per O-1/A7; `kiorly_platform` is role prefix and legacy login only), `:66` (row 3.1: F1 closed in committed platform doc and verified by A3 scratch-doc on real baseline, `c13=0`), `:67` (row 3.2: R1 sweep landed on main in PR 902, reaches >123 on real baselines with `--sweep`, threshold 123 unchanged per A7 item 4; B4 must run sweep), `:68` (row 3.3: VERIFIED compliant — section 6 array is `OutboxEvent` and `InboxEvent` only), `:69` (F2 stale as already noted; manifest `knownGap` / `blocker` for C3 still say "matrix rows for Marketplace and platform not run", which is true for TEST — leave manifest C2/C3 status NOT_MET).
   - Leave `denials_per_database_min >= 123` untouched and leave N7 and P5b founder-only as ruled.

## 8. Docker hygiene and resource counts (MEASURED)

| Point | `docker volume ls -q \| wc -l` | `docker ps -aq \| wc -l` | `scratch-rolecheck-` filter | `scratch-kerneldb-` filter |
|---|---|---|---|---|
| Before A3 (baseline) | 51 | 10 | none | none |
| After all A3 runs and temp-dir cleanup | 51 | 9 | empty (0 containers) | empty (0 containers) |

**Volume delta = 0** (51 before, 51 after); **A3 leftover scratch containers = 0** (`docker ps -a --filter name=scratch-rolecheck-` empty, `--filter name=scratch-kerneldb-` empty, `--filter label=kiorly.owner=rolecheck-matrix` count 0, `--filter label=kiorly.owner=rolecheck-matrix-doc` count 0). The 9 remaining containers are exactly the 9 pre-existing non-A3 containers (`p1225-pg`, `w566-pg*`, `w565-pg`, `kiorly-clinics-management-postgres-1`, `kiorly-clinics-management-redis-1`, `ahmedclinic-redis-1`). Note on the one-count difference vs the initial 10: during A3 a transient container named `scratch-rolecheck-q356-082983` (labels `kiorly.agent=claude-q356`, `kiorly.purpose=scratch-rolecheck`) was created at 2026-12-28 14:44:40 local by another concurrent agent and later removed by its own owner. A3 never touched it. A3's own containers were removed by the script `finally` / `--rm` paths and our explicit `docker rm -fv` trap. All A3 temp extract directories under `/tmp` were deleted; no worktree on the real repository was added. `docker volume prune` was not run.

Four statuses for A3: implementation `NOT_APPLICABLE` (check step; no repo change committed); TEST `NOT_RUN` (window B4 needed); LIVE `NO`; activation `NOT_ACTIVE`. No credential, password value, IP address or private path is included above.
