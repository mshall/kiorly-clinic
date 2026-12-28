# Q-425 criterion 7: scratch measurement of Clinic, Provider and Marketplace, the 15 Provider drift tables, and the founder threshold options (28 Dec 2026)

Status: **MEASURED-SCRATCH note, docs only.** Nothing is decided, registered, changed or claimed MET here. No manifest, threshold, gate, script, schema, migration or allowlist is edited. No TEST, LIVE or AWS call, no window, and no Phase B window is needed for C7. A proposed replacement `knownGap` / `blocker` text is in section 8 for the coordinator to register; the threshold question F1 is stated in section 7 as a founder decision, not decided here.

Labels used: **MEASURED-SCRATCH** (private loopback scratch containers, empty synthetic databases, 3 runs per repo), **CODE-READ** (file read at the named head), **UNVERIFIED** (not measured). Author: `deepseek` (`q425-c7-drift-plan`), for row **Q-425** with companion **Q-446**. Read first: `C7_DRIFT_REDERIVATION_2026-12-28.md`, `C7_INSTALL_UPGRADE_DRIFT_PLAN_2026-12-28.md`, `AH_C2_C7_LEDGER_ONLY_TABLES_DECISION_NOTE_2026-12-27.md`, `CLOSURE_WINDOWS_SEQUENCE_2026-12-28.md` section C7, `COORDINATOR_RULINGS_BATCH_2026-12-28.md` R6, `FOUNDER_MFA_AND_GATE_LIST_2026-12-28.md` section 12 (F1), and `_docs/separation/evidence/c7-fresh-install-upgrade.json` (NOT_PASS, stale).

## 1. Inputs measured (MEASURED-SCRATCH)

| Repo | Measured SHA (full) | How obtained | Migration entries at this head |
|---|---|---|---|
| `mshall/kiorly-clinic` | `f856159e13f667ee4bd26b4a42279ea67cc21cb3` | `origin/main` fetched 13:11Z + my claim commit `docs(queue): claim Q-425`; the C7 gate, exceptions, fixtures, schema, migrations and package files are byte-identical at `origin/main` `e798c6c0472e06b54b3704396b854465de599354` (13:22Z `git diff --quiet`, empty) | **315** migration directories |
| `mshall/kiorly-provider-services` | `c1063c65bc7c768447a2b4a626d62176a2cecfae` | `origin/main` fetched 17:12 GST (13:12Z); `feat(ah-c2): extend Pay ledger write guard to 15 tables ... (#196)` | **12** migration directories (`00000000000000_baseline` ... `20271228900001_pay_ledger_write_guard_refund_destination_choice`) |
| `mshall/kiorly-marketplace` | `b2eafeb4febf43a50808c938f1adc367930f8e69` | `origin/main` fetched 17:12 GST (13:12Z); `test(ah-c2): Q-335 widened-only pay-admin-owner-remote opt-in in probe harness (#724)` | **marketplace DB 2** entries (`baseline`, `baseline_supplement`); **kernel `platform` DB 3** entries (`baseline`, `empi_unmanaged`, `baseline_supplement`) |

Input file digests (SHA-256 at the measured heads, MEASURED-SCRATCH unless marked):

| Repo | File | SHA-256 |
|---|---|---|
| Clinic | `scripts/separation/clinic-migrate-diff-gate.mjs` | `500cbbc64d224fa7239113e97af4729089b6c99e732321ee56d6b90542d27777` |
| Clinic | `scripts/separation/clinic-migrate-diff-exceptions.json` | `2866203dec22f5f983ced9cbef6f654d46c20988be8398ee17f14bf30fbe8eeb` |
| Clinic | `scripts/separation/fixtures/clinic-migrate-check-constraints-expected.json` | `f1fed4fbf5dc78c59d9f1bd22ebba9ee20be29175385b7637f9745c64ab52729` |
| Clinic | `apps/api/prisma/schema.prisma` | `7d25f5c403d86ee3746c2c143ca990e59f06cefe0b44f967090486b8b7590c07` |
| Provider | `scripts/migrate-diff-gate.mjs` | `79bd34af672afb6a290699de4767f4f392e118e7cf6bf18cd4508be9e4858097` |
| Provider | `scripts/ratchet/migrate-diff-exceptions.json` | `3a2f482f2ec992db261dd2a35a44385a134d8b0595513cb6d85453a72867552c` |
| Provider | `scripts/fixtures/migrate-diff-expected.sql` | `920c52b523fb71fdd925f947e26a92fe5ec59b43e33876ad68b0df720f3948db` |
| Provider | `scripts/fixtures/migrate-diff-ownership-map.json` | `f494fdc3113e23dc4772364256a7c86b44264cb6e86c99b47a5f2d2e0ef05206` |
| Provider | `scripts/fixtures/migrate-check-constraints-expected.json` | `80687899d1e98d8247407de0e848756f332116b2ef4cc7520ae3f93d9c1bfa7e` |
| Provider | `apps/api/prisma/schema.prisma` | `9941ec246d403141c43e58cb6ffc09d623763897e32809f7bd948cd68b17e665` |
| Marketplace | `apps/api/prisma/split/baseline/marketplace.drift-allowlist.json` | `c37acb3482ea668f25c6c98697cd31f6ef19a004739d137b0f4747f3d75939c0` |
| Marketplace | `apps/api/prisma/split/baseline/platform.drift-allowlist.json` | `8db21f5b9b1107ab46c11eca4518d44733c0c665d2611ff43edb3ce74026e0ed` |
| Marketplace | `apps/api/prisma/split/baseline/marketplace.manifest.json` | `4c5b6aa4b84b704cfb39270581c49a71ff44f614cc455fa5d58510b0b901fcf8` |
| Marketplace | `apps/api/prisma/split/baseline/platform.manifest.json` | `76a79320af5d258871839f76baaecc1d0fe6661121bf5c74087dfe59e7697f9f` |
| Marketplace | `apps/api/scripts/data-split-baseline.mjs` | `4872e3643d6162896aa962ce639987fb1c576aea6f056df50b7f5a23b18925b3` |

Environment (MEASURED-SCRATCH): macOS aarch64 host, **Node v24.15.0**, npm 11.12.1. Scratch container `q425-pg18` from `postgres:18` = **PostgreSQL 18.7** on `127.0.0.1:55731` for the deploy/diff/gate runs; removed after the runs. The Marketplace repo-owned scratch tool uses its own `postgres:16` container on a loopback port and removes it on exit. Prisma CLIs: Clinic `prisma` 7.10.1; Provider and Marketplace `prisma7` (`@prisma/prisma7`) 7.10.1. Dependencies installed only in my isolated scratch worktrees: Clinic read-only `node_modules` symlink from the shared checkout (package-lock, package.json, `apps/api/package.json`, schema and migration directories byte-identical, `git diff` empty); Provider `node scripts/bootstrap.mjs && npm ci --no-audit --no-fund --prefer-offline && node scripts/bootstrap.mjs --prisma-client` (platform 0.64.0 built from the pinned ref; 635 packages); Marketplace `node scripts/bootstrap.mjs && npm ci --no-audit --no-fund --prefer-offline` (platform 0.86.0 built from pinned `e2ef7bbd47`; 1120 packages). The `>=26` Node engine warnings are noted; **Node 26 remains UNVERIFIED**, as in Q-137. No existing data: every scratch database was empty before the fresh deploy.

## 2. Plan and exact commands

Plan: for each of the three applicable repos, create fresh empty databases, run `migrate deploy`, then `migrate diff` against that repo's `schema.prisma`, and judge the statements against the committed documented exception list. Also run the raw `prisma migrate diff --exit-code` to measure the literal exit code, separately from the documented-exception gate exit. Three independent fresh runs per repo; Marketplace repo carries two databases (marketplace and kernel `platform`) and both were measured.

Scratch container and databases (MEASURED-SCRATCH):

```bash
docker run -d --rm --name q425-pg18 -p 127.0.0.1:55731:5432 -e POSTGRES_PASSWORD=scratch -e POSTGRES_USER=postgres postgres:18
# created c7_clinic_{1,2,3}, c7_prov_{1,2,3}, c7_mkt_{1,2,3}, c7_kern_{1,2,3}
```

Clinic (cwd clinic worktree; `DATABASE_URL` has no query string because the gate refuses query parameters):

```bash
DATABASE_URL=postgresql://postgres:scratch@127.0.0.1:55731/c7_clinic_$i node scripts/separation/clinic-migrate-diff-gate.mjs --deploy
# gate internally runs `npx prisma migrate deploy` then `npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script`
# separately: raw exit-code check, cwd apps/api
DATABASE_URL=postgresql://postgres:scratch@127.0.0.1:55731/c7_clinic_$i npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script --exit-code
```

Provider (cwd provider worktree; deploy from `apps/api`, gate from worktree root):

```bash
(cd apps/api && DATABASE_URL=postgresql://postgres:scratch@127.0.0.1:55731/c7_prov_$i?schema=public npx prisma7 migrate deploy)
DATABASE_URL=postgresql://postgres:scratch@127.0.0.1:55731/c7_prov_$i?schema=public node scripts/migrate-diff-gate.mjs
(cd apps/api && DATABASE_URL=postgresql://postgres:scratch@127.0.0.1:55731/c7_prov_$i?schema=public npx prisma7 migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script --exit-code)
```

Marketplace and kernel within the Marketplace repo (cwd `apps/api`; temporary gitignored configs `prisma/split/q425-{mkt,kern}-{full,diff}.config.ts` point at the derived per-database schemas and committed baseline-pair migrations; `node scripts/data-split.mjs schemas` regenerated the derived schemas first):

```bash
DATABASE_URL=postgresql://postgres:scratch@127.0.0.1:55731/c7_mkt_$i?schema=public npx prisma7 migrate deploy --config prisma/split/q425-mkt-full.config.ts
DATABASE_URL=postgresql://postgres:scratch@127.0.0.1:55731/c7_mkt_$i?schema=public npx prisma7 migrate diff --from-config-datasource --to-schema prisma/split/marketplace/schema.prisma --script --exit-code --config prisma/split/q425-mkt-diff.config.ts
DATABASE_URL=postgresql://postgres:scratch@127.0.0.1:55731/c7_kern_$i?schema=public npx prisma7 migrate deploy --config prisma/split/q425-kern-full.config.ts
DATABASE_URL=postgresql://postgres:scratch@127.0.0.1:55731/c7_kern_$i?schema=public npx prisma7 migrate diff --from-config-datasource --to-schema prisma/split/platform/schema.prisma --script --exit-code --config prisma/split/q425-kern-diff.config.ts
```

Repo-owned Marketplace tool (own `postgres:16` scratch container, removed on exit):

```bash
cd apps/api
node scripts/data-split-baseline.mjs scratch marketplace
node scripts/data-split-baseline.mjs scratch platform
```

Supporting reads on the scratch databases (same container, no other host): `_prisma_migrations` applied/unfinished counts; `pg_constraint` NOT VALID and CHECK counts; `SELECT count(*)` on each of the 15 Provider tables; statement equality between the raw diff output and the Provider expected SQL / Marketplace and kernel allowlists.

## 3. Results (MEASURED-SCRATCH)

All three runs of every row gave the same numbers and byte-identical normalised diff statements. There was **no failed run** and no harness error in the measurements reported here.

| Repo / database | Runs | Fresh `migrate deploy` | Raw `migrate diff` statements | Documented / undocumented | Documented-exception gate exit | Raw `--exit-code` exit | Ledger applied / unfinished | CHECKs / NOT VALID |
|---|---|---|---|---|---|---|---|---|
| **Clinic** (`c7_clinic_1..3`) | 3/3 | exit 0, **315 of 315** migrations each | **20** each (identical) | **20 / 0** | `clinic-migrate-diff-gate` exit **0**, 3/3 | **2**, 3/3 | 315 / 0 each | 50 / 0 each |
| **Provider** (`c7_prov_1..3`) | 3/3 | exit 0, **12** migrations each | **34** each (identical) | **34 / 0** | `migrate-diff-gate` exit **0**, 3/3 | **2**, 3/3 | 12 / 0 each | 116 / 0 each |
| **Marketplace repo — `marketplace` DB** (`c7_mkt_1..3`) | 3/3 | exit 0, **2** migrations each | **1** each (identical) | **1 / 0** | `data-split-baseline.mjs scratch marketplace` exit **0**; observed=1 allowlisted=1 unexpected=[] stale=[]; 27 checks passed | **2**, 3/3 | 2 / 0 each | 219 / **1** each (documented NOT VALID check) |
| **Marketplace repo — kernel `platform` DB** (`c7_kern_1..3`) | 3/3 | exit 0, **3** migrations each | **24** each (identical) | **24 / 0** | `data-split-baseline.mjs scratch platform` exit **0**; observed=24 allowlisted=24 unexpected=[] stale=[]; 26 checks passed | **2**, 3/3 | 3 / 0 each | 80 / 0 each |

Representative gate / tool output:

```text
# Clinic run 1 (runs 2 and 3 identical; wall ~7.7-8.4 s each)
clinic-migrate-diff-gate: METRICS {"ledger_rows":315,"migration_dirs":315,"statements":20,"documented":20,"undocumented":0,"checks":50,"not_valid":0}
clinic-migrate-diff-gate: OK, the diff equals the 20 documented statements and nothing else (undocumented 0, list expires 2027-03-31); CHECK constraints equal the golden fixture (50) and NOT VALID constraints 0; fresh deploy applied 315 of 315 migrations.

# Provider run 1 (runs 2 and 3 identical)
migrate-diff-gate: OK, the diff equals the 34 documented exceptions and nothing else; the 15 carried tables are unmodelled, foreign-owned and empty; CHECK constraints equal the golden fixture (list expires 2027-03-31).

# Marketplace repo tool
scratch: ALL CHECKS PASSED (27)    # marketplace
scratch: ALL CHECKS PASSED (26)    # platform (kernel)
PASS  T-A7 drift of the installed database to the derived schema equals the committed allowlist exactly  observed=1 allowlisted=1 unexpected=[] stale=[]
PASS  T-A7 drift of the installed database to the derived schema equals the committed allowlist exactly  observed=24 allowlisted=24 unexpected=[] stale=[]
```

Exact raw diff equality checks (MEASURED-SCRATCH): Provider raw diff statements = the 34 statements of `scripts/fixtures/migrate-diff-expected.sql` (set equal); marketplace raw = 1 statement equal to its allowlist; kernel raw = 24 statements equal to its allowlist. Clinic raw = the 20 statements in `clinic-migrate-diff-exceptions.json` (gate matched 20/20). The 15 Provider carried tables each returned row count `0` on the fresh scratch database (the Provider gate's row check also passed). Marketplace repo tool counts matched its manifests: marketplace `{baseTables:316, triggers:53, checks:219, notValid:1, foreignKeys:48, indexes:914}`, kernel `{baseTables:179, triggers:16, checks:80, notValid:0, foreignKeys:22, indexes:512}`.

The single Marketplace NOT VALID constraint is the pre-existing documented `GrowthConfigVersion_approver_required_check` accepted by the golden fixture and manifest; it is not C7 drift (C6 material). Provider `not_valid_constraints` is 0 (its earlier 1 is closed at this head); Clinic and kernel are 0.

**Today, literally:** every `migrate deploy` exits 0; the documented-exception gates exit 0 on 3 of 3 repos (3 runs each); the raw `prisma migrate diff --exit-code` exits **2** on every one of the four fresh databases because every one has a non-empty documented diff. Across the three applicable repos the raw diff is **79 documented statements** (Clinic 20 + Provider 34 + Marketplace 1 + kernel 24), including **32 documented `DROP TABLE` statements** (Provider 15, Clinic 6, kernel 11, Marketplace 0); undocumented drift is **0**.

## 4. The 15 Provider drifted tables and their documented `DROP TABLE` statements (MEASURED-SCRATCH)

All 15 are created by the Provider baseline migration `00000000000000_baseline`, exist in the migrated Provider database, have **no `model` in `apps/api/prisma/schema.prisma`**, have row count 0 on the fresh scratch database, and are `PLATFORM` or `MARKETPLACE` in the pinned ownership map (never `PROVIDER` or `ALL`). The raw `migrate diff` proposes these exact 15 `DROP TABLE` statements (identical in all 3 runs; equal to the gate's expected fixture):

```sql
-- PLATFORM (2)
DROP TABLE "CmsPublishRun";
DROP TABLE "CmsPublishStaging";
-- MARKETPLACE (13)
DROP TABLE "CorporateLeadHistory";
DROP TABLE "GrowthAttributionDecision";
DROP TABLE "GrowthCampaignBudgetDaily";
DROP TABLE "GrowthCampaignCreative";
DROP TABLE "GrowthCampaignStatusHistory";
DROP TABLE "GrowthProviderProspectHistory";
DROP TABLE "LeadEnrolmentReveal";
DROP TABLE "LeadEvent";
DROP TABLE "LeadOnboardingRequest";
DROP TABLE "PartnershipCode";
DROP TABLE "PartnershipCodeRedemption";
DROP TABLE "PartnershipProgram";
DROP TABLE "RewardLot";
```

| # | Table | Owner in pinned map | Documented statement |
|---|---|---|---|
| 1 | `CmsPublishRun` | PLATFORM | `DROP TABLE "CmsPublishRun"` |
| 2 | `CmsPublishStaging` | PLATFORM | `DROP TABLE "CmsPublishStaging"` |
| 3 | `CorporateLeadHistory` | MARKETPLACE | `DROP TABLE "CorporateLeadHistory"` |
| 4 | `GrowthAttributionDecision` | MARKETPLACE | `DROP TABLE "GrowthAttributionDecision"` |
| 5 | `GrowthCampaignBudgetDaily` | MARKETPLACE | `DROP TABLE "GrowthCampaignBudgetDaily"` |
| 6 | `GrowthCampaignCreative` | MARKETPLACE | `DROP TABLE "GrowthCampaignCreative"` |
| 7 | `GrowthCampaignStatusHistory` | MARKETPLACE | `DROP TABLE "GrowthCampaignStatusHistory"` |
| 8 | `GrowthProviderProspectHistory` | MARKETPLACE | `DROP TABLE "GrowthProviderProspectHistory"` |
| 9 | `LeadEnrolmentReveal` | MARKETPLACE | `DROP TABLE "LeadEnrolmentReveal"` |
| 10 | `LeadEvent` | MARKETPLACE | `DROP TABLE "LeadEvent"` |
| 11 | `LeadOnboardingRequest` | MARKETPLACE | `DROP TABLE "LeadOnboardingRequest"` |
| 12 | `PartnershipCode` | MARKETPLACE | `DROP TABLE "PartnershipCode"` |
| 13 | `PartnershipCodeRedemption` | MARKETPLACE | `DROP TABLE "PartnershipCodeRedemption"` |
| 14 | `PartnershipProgram` | MARKETPLACE | `DROP TABLE "PartnershipProgram"` |
| 15 | `RewardLot` | MARKETPLACE | `DROP TABLE "RewardLot"` |

The other **19** of the Provider's 34 documented statements are:

- 15 `ALTER TABLE "<table>" DROP CONSTRAINT "<table>_<field>_fkey"` statements: one on each of the first 14 tables above plus `ALTER TABLE "RewardLedgerEntry" DROP CONSTRAINT "RewardLedgerEntry_lotId_fkey"` (a modelled table's FK to the carried `RewardLot`).
- 3 `DROP INDEX`: `NurseLabRelay_registrationId_idx`, `PaymentIntent_status_createdAt_idx`, `Provider_searchText_trgm`.
- 1 `ALTER TABLE "LabSiteOrder" DROP COLUMN "holdsRequest"`.

Important for Option B: the Provider gate's own reasons say the 3 indexes and 1 column are raw-SQL supplement objects on **modelled** tables; they are **"Not removed by Option C"** (the drop of the 15 tables). Therefore even dropping all 15 tables would not make the Provider diff empty; those 4 statements still need a schema/supplement fix (model them in the derived schema or a reviewed additive migration).

## 5. All documented drift that blocks a literal "exit 0 / drift tables 0" today (MEASURED-SCRATCH + CODE-READ)

| Repo / DB | Documented statements | `DROP TABLE` statements (class G if dropped) | Other statements to fix for a literal empty diff |
|---|---|---|---|
| Clinic | 20 | **6**: `fi_action`, `fi_action_event`, `provider_audit`, `provider_idempotency`, `provider_settings`, `provider_webhook_receipt` | 1 FK, 6 `DROP DEFAULT`, 1 `SET DEFAULT`, 6 index renames |
| Provider | 34 | **15** (section 4) | 15 FKs, 3 `DROP INDEX`, 1 `DROP COLUMN` on raw-SQL supplement objects on modelled tables |
| Marketplace `marketplace` DB | 1 | **0** | 1 `DROP INDEX "ReferralRelationship_status_holdUntil_idx"` (raw history index frozen in the supplement; the allowlist reason says it must exist; fix is to model it, not to drop it) |
| Marketplace kernel `platform` DB | 24 | **11**: `EmpiAudit`, `EmpiChallenge`, `EmpiDocumentBinding`, `EmpiEvidence`, `EmpiLinkRequest`, `EmpiMapping`, `EmpiMaster`, `EmpiMergeLineage`, `EmpiMergeProposal`, `EmpiSubject`, `EmpiVerifierSource` | 11 EMPI FKs, 2 `DROP INDEX` (`ControlCenterScheduledReport_domain_idx`, `PaymentIntent_status_createdAt_idx`) |
| **Total across the 3 applicable repos (4 databases)** | **79** | **32** | 47 non-drop statements |

Consequence: the literal manifest threshold "migrate diff exit 0 on 3 of 3; drift tables 0" is blocked not only by the 15 Provider tables but by **32 documented `DROP TABLE` statements in Clinic, Provider and kernel** plus the non-drop statements. Option B cannot be satisfied by dropping only the Provider 15; it also needs the Clinic and kernel drops (class G) and fixes for the remaining 47 statements (including the 4 Provider raw-SQL objects the drop does not remove, and the Marketplace raw index that should be modelled rather than dropped).

## 6. What is actually enforced today: hash pins, ceilings, expiry, owners (CODE-READ at the measured heads, aligned with MEASURED-SCRATCH gate outputs)

| Repo / DB | Gate / allowlist | Named ceiling in code | Hash pin | Expiry | Ownership / removal per entry |
|---|---|---|---|---|---|
| Clinic | `scripts/separation/clinic-migrate-diff-gate.mjs` + `clinic-migrate-diff-exceptions.json` | `CEILING = 20`; `expectedCount` 20; list may only shrink | `PINNED_LIST_DIGEST = d6c32be3cb4e85cdcebbb209f72e4a3fdffbe80542f05b59aab2a9b83b7758b2` (SHA-256 of sorted entry hashes); each entry has its own `sha256` | list `expires 2027-03-31`; expired list fails | owner `clinic-schema-owner`, reason, removal per entry |
| Provider | `scripts/migrate-diff-gate.mjs` + `scripts/ratchet/migrate-diff-exceptions.json` | `CEILING = {tables:15, foreignKeys:15, indexes:3, columns:1}` = 34; `expectedCounts` 34; shrink-only | `PINNED_LIST_DIGEST = 314e70057ec2a7a7ad4a6a5b877e0cd55f418a29fbe751d8e712caa90598774b` (SHA-256 of sorted statement keys) | list `expires 2027-03-31`; every entry expires no later | owner `provider-services owner (mshall)`, zone, reason, removal per entry; `.github/CODEOWNERS` lines 6-10 cover the gate, list, test, expected SQL and ownership map (`@mshall`) |
| Marketplace `marketplace` DB | `apps/api/scripts/data-split-baseline.mjs scratch marketplace` + `marketplace.drift-allowlist.json` | exact equality of the observed list to the committed file (`compareToAllowlist`); **no hard-coded numeric ceiling constant** and **no digest constant in the tool** (file tracked in git at the measured SHA) | file content pinned by commit; no `PINNED_LIST_DIGEST` in the tool | **no expiry field or expiry check** on `schemaDiff` entries | `item`, `owner` (`marketplace service owner`), `reason`, `removalCondition` per entry; `CODEOWNERS` `* @mshall` |
| Marketplace kernel `platform` DB | same tool `scratch platform` + `platform.drift-allowlist.json` | exact equality; **no numeric ceiling constant**, **no digest constant** | file content pinned by commit; no `PINNED_LIST_DIGEST` in the tool | **no expiry field or expiry check** on `schemaDiff` entries | `item`, `owner` (`platform kernel owner`), `reason`, `removalCondition` per entry; `CODEOWNERS` `* @mshall` |

So **exit 0 of the documented-exception gates is reachable and measured today on all 3 repos**, and Provider + Clinic already carry hash pin, hard numeric ceiling and expiry. For **Option A exactly as worded** ("documented, hash-pinned, expiring exceptions with named ceilings") the Marketplace and kernel allowlists still lack an expiry and in-tool named ceiling/digest pin, and Clinic has no CODEOWNERS entry covering its gate/list files at this head (no `CODEOWNERS` file found in the Clinic repo); those are small additive hardening items, not measurements changed here.

## 7. Founder decision F1: exit-0 and drift-0 targets reachable under Option A versus Option B (NOT decided here)

**F1 is a founder decision (class G).** It is listed in `_docs/governance/FOUNDER_MFA_AND_GATE_LIST_2026-12-28.md` section 12 and `CLOSURE_WINDOWS_SEQUENCE_2026-12-28.md` F1: (A) amend criterion 7 to "only the documented, hash-pinned, expiring exceptions" with the ceilings named, or (B) keep exit 0 and fix the drift (each drop then becomes its own class G approval). Coordinator ruling R6 (28 Dec) takes the additive, reversible path for planning: plan and scratch measurement only, no manifest threshold text edited until Q-425 evidence plus independent review; any `DROP TABLE` and any acceptance that the restated threshold is weaker remain founder-only. Neither ruling nor this note answers F1. Q-446 adds: never lower correctness or integrity to pass; a threshold is corrected only if demonstrably wrong, with documented evidence and independent review.

Target reachability from the measured state:

| Target (manifest row 7) | Measured today (28 Dec, fresh scratch) | Founder Option A: documented, hash-pinned, expiring exceptions with named ceilings | Founder Option B: keep literal zero, fix the drift (each drop class G) |
|---|---|---|---|
| `databases_checked == 3` | **Reachable and measured**: 3 applicable repos; 4 fresh physical databases because Marketplace repo carries `marketplace` + kernel `platform` | Reachable as today (3 repos) | Reachable as today |
| documented-exception **gate exit 0** | **Reachable and measured 3/3 runs**: Clinic gate, Provider gate, Marketplace repo scratch tool | **Reachable now**; requires threshold wording to say the documented-exception gate exit, not raw Prisma exit | Also exits 0 once the diff is empty and the exception lists/digests are shrunk to empty in the same reviewed change |
| raw `prisma migrate diff --exit-code` == 0 | **Not reachable today**: exit **2** on all four DBs (20 / 34 / 1 / 24 statements; 3/3 runs each) | **Not reachable while any documented statement remains**; raw exit stays 2 and the gate is what exits 0 | **Reachable only after all 79 statements are fixed to an empty diff**; needs all 32 table drops (class G) + 47 other fixes |
| `drift_tables == 0` literal (tables a raw diff would `DROP TABLE`) | **Not reachable today**: 32 documented `DROP TABLE` statements (Provider 15, Clinic 6, kernel 11, Marketplace 0) | **Not reachable literally** without dropping/modelling all 32 tables; reachable only if the manifest metric meaning is explicitly changed to "**undocumented** drift tables" = **0** (measured), and the threshold text + `notes` + verifier interpretation are amended by reviewed PR | **Reachable only after class G drops/modelling fix all 32 and the raw diff is empty**; today blocked on founder class G approvals, real row checks on Provider/TEST, restore/rollback, and the remaining 47 fixes |
| undocumented drift == 0 | **Reachable and measured**: 0 undocumented statements on all four DBs; strict name-by-name equality passes | Reachable; this is the natural meaning for the metric under Option A (must be written into threshold/notes) | Reachable (trivially 0 statements if diff empty) |
| `drift tables 0` under the existing `drift_tables: 0` numeric field in `ah-c2-evidence-record/1` | Existing NOT_PASS record reported 0 only by defining it as undocumented drift in `notes`; the manifest still says literal "drift tables 0"; its thresholds require numeric `drift_tables == 0` | Numeric checks can pass only with the documented metric-meaning amendment (threshold text + `notes`); no verifier code change is made by this note | Numeric 0 literal once the drift is actually fixed; no metric-meaning amendment needed, but gate/exception lists must shrink and raw exit 0 must be re-measured |

Summary: **Option A reaches exit 0 today** (documented-exception gate, 3 of 3 repos, 3 runs each) and **reaches drift-0 only as undocumented-drift 0 after a founder-approved threshold/metric-meaning amendment**; it never makes the raw Prisma exit 0 or the raw diff empty while the documented exceptions exist. **Option B reaches both literal raw exit 0 and literal drift-0 only after the full drift is fixed**: 32 table drops each needing class G approval plus 47 non-drop fixes, and the existing gate/allowlist lists shrink to zero in reviewed changes. Neither option is decided or performed by this note; C7 remains NOT MET and the manifest row remains as it was.

## 8. Proposed replacement `knownGap` / `blocker` text for the manifest (PROPOSED ONLY; coordinator registers, this note edits nothing)

Target: `_docs/separation/ah-c2-manifest.json` row 7 (`title: "Fresh install and upgrade"`, `threshold.text` and `threshold.checks` otherwise unchanged by this proposal). The current `knownGap` and `blocker` both say `finding 2 (15-table drift) open; Phase B databases absent`; the Phase B sentence is stale for C7 because the row allows LOCAL scratch and no B window is needed. Proposed exact strings for the coordinator's reviewed manifest PR:

```json
{
  "knownGap": "C7 threshold F1 is a founder decision (class G): A = accept documented, hash-pinned, expiring exceptions with named ceilings; B = keep exit 0 / drift 0 and fix the drift (each DROP TABLE is a separate class G approval). Scratch 28 Dec, 3 runs per repo, 4 fresh databases: gate exit 0 on 3/3 repos (Clinic 20 statements incl. 6 DROP TABLE, Provider 34 incl. 15 DROP TABLE, Marketplace 1, kernel 24 incl. 11 DROP TABLE; 0 undocumented); raw prisma migrate diff --exit-code is 2 on all four because the documented diff is 79 statements / 32 DROP TABLE. Option A reaches gate exit 0 now and drift-0 only if the metric means undocumented drift (0) and the threshold text is amended; Option B reaches literal raw exit 0 and drift-0 only after all 79 statements are fixed (32 class G drops + 47 non-drop fixes). Marketplace/kernel allowlists lack expiry and in-tool pinned ceiling/digest; Clinic gate files lack CODEOWNERS. No Phase B window is needed for C7. Candidate heads are null; the existing record c7-fresh-install-upgrade.json is NOT_PASS and stale (no clinic sha, unknown keys).",
  "blocker": "Founder threshold decision F1 (class G): Option A (documented, hash-pinned, expiring exceptions with named ceilings) or Option B (keep exit 0 / drift 0 and fix the drift; each DROP TABLE is a class G approval). After the answer: record the threshold in closure plan and manifest by reviewed PR, fix candidate heads, re-measure at those heads, register a strict ah-c2-evidence-record/1 record and obtain 2 verifier APPROVEs (risk 3, at least 1 foreign family). No Phase B window is needed for C7."
}
```

This is a proposed replacement only. No manifest field is edited here; `evidence` and `verifiers` remain `[]`, and C7 is not claimed MET.

## 9. What remains (not done by Q-425)

1. Founder answers F1 (class G): Option A with the named ceilings, or Option B (each drop class G). Until then no threshold text or metric meaning is edited.
2. Coordinator fixes the candidate heads for clinic, marketplace, provider-services (the SHAs in section 1 are measurement inputs, not candidates); an evidence record must bind `shaSet` to all three.
3. If Option A: write the threshold text and `drift_tables` meaning in one reviewed PR (manifest + closure plan row 7); add expiry/named ceiling/digest enforcement to the Marketplace and kernel allowlists and CODEOWNERS coverage for the Clinic gate files (follow-up Q-487); rule where the list of documented statements goes in the record (strict allowed keys only; `measured` values must be finite numbers, no extra keys).
4. Re-measure at the fixed heads on scratch (fresh `migrate deploy` + gate/tool x3; PG16 and PG18; raw and gate exits reported separately), then write the strict `ah-c2-evidence-record/1` record through `scripts/separation/ah-c2-evidence-record.mjs check` and `register` in a manifest PR (coordinator); two verifiers with APPROVE records bound to the heads, at least one non-Claude family, none of claude-w558/claude-w568/claude-w644; then `ah-c2-verify.mjs`.
5. Option B additionally needs founder class G approval for each drop, real row/reader checks on Provider and TEST before any drop, backup/restore point and rollback, and fixes for the non-drop statements; none of that was executed here.

## 10. Cleanup and evidence location

Scratch only: container `q425-pg18` was created for these runs; repo-owned scratch containers removed themselves on exit; no TEST/LIVE/AWS call was made. Provider and Marketplace scratch worktrees and the Clinic worktree are my own; no branch outside the Clinic docs commit is pushed. MEASURED-SCRATCH logs for the runs are in `/tmp/q425/` on this host (not committed; ephemeral). Label for this note: **MEASURED-SCRATCH / CODE-READ**; no MET claim.
