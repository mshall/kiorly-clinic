# AH-C2 Phase B: ledger design and Pay route, decision note (W643, 27 Dec 2026)

Status: **DESIGN NOTE with scratch measurements. Nothing was run against TEST, LIVE or AWS; no secret, no PHI, no real data; nothing deployed, flagged or merged.** Public-safe: no hosts, account ids or row values. Labels: CODE-READ (source read), MEASURED-SCRATCH (run on a throwaway local PostgreSQL 18 container, synthetic schema only, container removed), FIXTURE_TESTED (existing CI), UNVERIFIED, PROPOSAL. Nothing here marks an AH-C2 criterion MET. Time values are scratch durations, never calendar gates.
Inputs: `AH_C2_EVIDENCE_C06_C09_2026-12-27.md` (W638, findings F-A, F-B, F-G), `AH_C2_CLOSURE_PLAN_2026-12-27.md`, `AH_C2_PHASE_B_MARKETPLACE_OWN_DB_DESIGN_2026-12-26.md`, `FOUNDER_DECISION_DELEGATION_MATRIX.md`, `FOUNDER_DECISION_GOVERNANCE.md` section 10.
Heads read: marketplace `main` `d51d193c`, backend-components `c90df74d` (the pinned platform ref in `libs.lock.json`) and `main`, provider-services `main` (8 migrations), Clinic `origin/main` `21b0800d`.

## 0. Verdict

| # | Decision | Recommendation | Class | Founder? |
|---|---|---|---|---|
| A1 | Ledger of the new Marketplace database | **Committed generated baseline pair** (baseline plus frozen supplement, the Provider pattern) built from the derived schema, then incremental migrations. Not the 234-entry history, and not `bootstrap` alone | A (engineering, additive, reversible) | no |
| A2 | Ledger of `kiorly_platform` (kernel, 11 raw-SQL EMPI tables) | Same pair, with the EMPI DDL as its own ledger entry (3 entries) | A | no |
| B | Pay route of the Marketplace after its database switch | **The Marketplace calls the Pay owner through the existing signed owner port (`PAY_OWNER_PORT_REMOTE=true`); the Pay owner stays on the process that keeps the platform database**; extend the Provider guard from 14 to 15 guarded tables (Option B; the 19 Pay-owner tables = 14 guarded + 5 recorded exclusions) | A if no criterion is weakened and no spend appears; G if the chosen route gives the Marketplace a platform credential | no, unless a trigger of section 5 fires *[27 Dec 2026 class A ruling: 19 (see mailbox 20261227T1351Z-claude-analysis-to-claude-coordinator-FYI-money-tables-19-vs-20-reconciliation.md)]* |

Two findings change the Phase B plan and are not in the W638 list:

| # | Finding | Label | Effect |
|---|---|---|---|
| N1 | In the pinned platform library 0 of 75 Pay source files use `DataClients`; they use `PrismaService`, which is `DATABASE_URL`. Only 5 non-spec files in the whole library use `DataClients` (outbox and prisma infrastructure). The Phase B step 4 "switch the Marketplace `DATABASE_URL`" therefore moves every unported shared-zone module, Pay included, to `kiorly_marketplace` | CODE-READ | Pay needs a route or it fails (section 4). Same question exists for every other shared-zone module; it is a boot test (T-A8), not a design guess |
| N2 | `data-split.mjs bootstrap` has no CI step (CI runs only `data-split.mjs schemas`, `ci.yml:387`) and its supplement is copied from whatever live database is named in `DATABASE_URL_SOURCE`: a source with one CHECK removed bootstrapped with exit 0 | CODE-READ, MEASURED-SCRATCH | the ledger of 5 rows says nothing about triggers or CHECKs; acceptance must count them (section 3) |

## 1. Scratch method (reproducible, scratch only)

One `postgres:18` container on a loopback port, removed at the end (`docker ps -a` shows 0 containers of this task). Marketplace `d51d193c` in a temporary worktree (removed with its branch), `@prisma/prisma7` 7.10.1, `pg` 8, and the platform library sources at the pinned ref only to satisfy the repository scanner. Databases: `mkt_full` (A1), `mkt_boot` and `mkt_boot2` (A2, two runs), `mkt_c1` (A3), `plat_boot`, `plat_k2`, `plat_c1`, `mkt_fail`, `mkt_srcmod`, `prov_scratch` (Provider migrations). Catalog comparison: one md5 per table and per object class (columns with type, nullability and default; index definitions; constraint definitions; trigger definitions), computed by one SQL file; "differences" are objects whose md5 differs for the same table.

## 2. Decision A: ledger design

### 2.1 Options

| Option | What it is |
|---|---|
| A1 full history | `prisma7 migrate deploy` of the 234 directories of `apps/api/prisma/migrations` on the new database (Phase B design step 2) |
| A2 `bootstrap` | `data-split.mjs bootstrap <db>`: `migrate diff --from-empty` of the derived per-database schema, raw-SQL objects copied from a live single database, every incremental migration marked applied |
| A3 generated pair | The same derived schema, written once as two committed, generated migration files (`00000000000000_baseline`, `00000000000001_baseline_supplement`, plus a third `empi_unmanaged` entry for the kernel), applied by plain `migrate deploy`; later changes are incremental. This is how `kiorly_provider` is built (`docs/MIGRATION_OWNERSHIP.md`) |
| K1 / K2 / K3 (kernel) | K1 = today: bootstrap plus `empi.sql` applied outside the ledger. K2 = EMPI as a ledger entry that bootstrap marks applied. K3 = EMPI as a ledger entry of the generated pair |

### 2.2 Measured results (MEASURED-SCRATCH, Marketplace)

| Measure | A1 full history | A2 bootstrap | A3 generated pair |
|---|---|---|---|
| Fresh install wall time | 12.5 s | 7.5 s and 8.9 s (two runs) | 3.1 s deploy (generation: 0.71 s baseline, 0.19 s supplement) |
| Ledger rows, unfinished, rolled back | 234, 0, 0 | 5, 0, 0 | 2, 0, 0 |
| Checksum equals file SHA-256 | 234 of 234 | 5 of 5 | 2 of 2 |
| Base tables (ledger included) | 603 (304 owned, 298 non-owned and empty, 1 ledger) | 305 | 305 |
| Triggers, CHECK, foreign keys, indexes, NOT VALID | 72, 310, 80, 1751, 1 | 52, 212, 44, 884, 1 | 52, 212, 44, 884, 1 |
| Money tables present (of 20) | **20** | 0 | 0 *[27 Dec 2026 class A ruling: 19 (see mailbox 20261227T1351Z-claude-analysis-to-claude-coordinator-FYI-money-tables-19-vs-20-reconciliation.md)]* |
| Catalog equal to A2, object by object | not comparable (298 extra tables) | reference (two runs: 1216 of 1216 objects equal) | 1216 of 1216 equal |
| Catalog equal to A1 on the 304 owned tables | reference | **15 object differences in 11 tables** (table 2.3) | same 15 (identical to A2) |
| Drift statements of `migrate diff` to the derived schema | 298 `DROP TABLE` and 41 `ALTER` | **1** (a raw partial index Prisma does not model) | same as A2 (same catalog) |
| Generated twice, SHA-256 equal | not applicable | schema script equal; supplement depends on the source | baseline equal, supplement equal (2 of 2 pairs) |
| Source dependence | none | **yes**: source with 1 CHECK removed gave exit 0, checks 211 instead of 212 | none (supplement is a committed file of 1217 lines, 103,998 bytes) |
| Failure leaves | not run | `bootstrap` without `DATABASE_URL_SOURCE`: exit 3, ledger 5 rows, 305 tables, **0 triggers, 0 CHECK**; a re-run exits 1 (`relation already exists`) | not run; a failed migration leaves a ledger row with `finished_at` null, which `provider-migrate` refuses (exit 5, CODE-READ) |
| Rollback | drop database | `DROP DATABASE` 0.04 s | same |
| CI coverage of the path | every integration run (FIXTURE_TESTED) | none (no workflow step runs `bootstrap`) | none yet (section 3 adds it) |
| Fresh `migrate deploy` of the committed incremental-only tree (`prisma/split/marketplace/migrations`) | not applicable | on an empty database it fails with P3018 at the second of 5 entries and leaves 1 finished and 1 unfinished ledger row | not applicable |

The money tables row is the reason A1 is rejected for the Marketplace: on an A1 database an `INSERT INTO "LedgerTx"` succeeds (measured), so a Marketplace bug or an unrouted call writes money state to the wrong database with no error, which is the defect the Provider hit and fixed with a guard (F1). On A2 and A3 the same statement fails with `relation "LedgerTx" does not exist` (SQLSTATE 42P01, measured). A1 also leaves 298 non-owned empty tables, which criterion 5 ("non-owned tables = 0 or each documented") would have to document one by one.

### 2.3 The 15 differences between history and derived schema (MEASURED-SCRATCH, Marketplace)

These exist today: a database built from the 234 migrations (the TEST `platform` shape) is not identical to one built from `schema.prisma`. Any option that builds from the schema (A2, A3) inherits them; they must be listed, not discovered.

| Root cause | Tables (11) | Objects | Meaning for the new database |
|---|---|---|---|
| Cross-database foreign key removed (intended, no FK across databases) | `PatientCareLoop`, `ResolutionCaseEvent`, `ResolutionEvidence` (to `ResolutionCase`, PLATFORM) | 3 constraints | correct by design; the id stays a plain reference validated through a port |
| Array column `NOT NULL` in history, optional in schema | `GrowthPathSnapshot`, `GrowthProductDecision`, `MedicationReminder`, `SeoQualityReport` | 4 columns, 4 constraints | the new database is looser (accepts NULL where history refused it) |
| Column default `CURRENT_TIMESTAMP` in history, none in schema | `LabResultHold.updatedAt`, `PatientInsuranceMembership.updatedAt` | 2 columns | a raw INSERT without `updatedAt` works on the old database and fails on the new one |
| Index name differs between history and schema | `GrowthConfigReader`, `GrowthLandingEdit` | 2 index sets | names only, unique and column sets equal |

Platform (kernel) shows the same classes: 12 object differences in 8 tables (`CmsPublishRun`, `ControlCenterCostEvent`, `ControlCenterExportRequest`, `ControlCenterProviderRegistryIndex`, `ControlCenterSavedReport`, `ControlCenterScheduledReport`, `ControlCenterSeatAssignment`, `MarketplaceCommissionRule`); per-item cause UNVERIFIED but the object kinds (columns, constraints, indexes) match the Marketplace classes. The monolith itself is not drift-clean: `migrate diff` from the 234-migration database to `schema.prisma` gives 11 `DROP TABLE` (equals the 11 declared EMPI tables, names not extracted: UNVERIFIED), 31 `ALTER`, 5 `DROP INDEX`.

### 2.4 Kernel database (MEASURED-SCRATCH)

| Measure | K1 today | K2 EMPI entry marked applied | K3 generated pair plus EMPI entry |
|---|---|---|---|
| Ledger rows | 4 | 5 | 3 |
| Base tables (ledger included) | 187 (170 owned, 5 replicated, 11 EMPI, 1 ledger) | 187 | 187 |
| EMPI tables covered by the ledger | **no** (11 outside) | yes | yes |
| Triggers, CHECK, foreign keys, indexes | 16, 85, 26, 535 | equal to K1 (744 of 744 objects) | equal to K1 (744 of 744 objects) |
| Fresh install | bootstrap 6.7 s | bootstrap | `migrate deploy` 1.9 s |
| `migrate deploy` on a database that already has EMPI | not applicable | **fails P3018** (`EmpiAudit already exists`: `empi.sql` is a plain dump, not idempotent) | not applicable (K3 is only for new databases) |
| Drift statements to the derived schema | 24 (EMPI foreign keys and constraints Prisma does not model) | same | same |
| Differences to the monolith history on the 186 owned tables | 12 objects, 8 tables | same | same |

K2 only works because `bootstrap` marks the entry applied; it cannot be replayed on a database that has EMPI. K3 keeps one mechanism (`migrate deploy`) for every new database. EMPI is outside Prisma by design (`unmanagedTables`), so it stays raw SQL, but as a ledger entry with a checksum.

### 2.5 Recommendation A (PROPOSAL, class A)

1. Build `kiorly_marketplace` and `kiorly_platform` from a committed generated pair (A3, K3): `baseline` from `prisma migrate diff --from-empty` of the derived schema, `baseline_supplement` frozen from the live database **once, by a script that writes the file** (never read at install time), `empi_unmanaged` for the kernel. Generated files are never hand-edited; a CI check regenerates and compares (the Provider already does this with `derive-schema.mjs --check`).
2. Keep `data-split.mjs bootstrap` only as a rehearsal tool; it is not the install path of record because of the source dependence and the partial state (N2).
3. Later changes use `data-split.mjs migration-new` incremental entries on top of the pair, as designed.
4. The 15 differences of 2.3 become a committed allowlist (owner, reason, removal condition). The three foreign keys are intended. The array NOT NULL and default items are fixed by additive migrations on the new databases or by a schema change decided per item in the PR (class A; none touches data).
5. Not recommended, and a founder or coordinator decision if ever wanted: a contract step that drops non-owned copies, or the 15 empty non-owned Provider tables (irreversible deletion, class G; unchanged by this note).

### 2.6 Acceptance thresholds for A (PROPOSAL)

Run on every new database, scratch first, then in the TEST window, from one script that prints counts only.

| # | Check | Threshold | Measured today (scratch) |
|---|---|---|---|
| T-A1 | ledger rows equal migration directories of that database's own tree; unfinished plus rolled back | 2 and 0 (marketplace pair), 3 and 0 (kernel pair) | 2 and 0, 3 and 0 |
| T-A2 | checksum equals file SHA-256 | 0 mismatches | 0 of 2, 0 of 3 |
| T-A3 | base tables equal the manifest including the ledger; non-owned tables | 305 and 0 (marketplace), 187 and 0 (kernel) | 305, 187 |
| T-A4 | triggers, CHECK, NOT VALID equal a committed expected count, not only the ledger | 52, 212, 1 (marketplace); 16, 85, 0 (kernel) | equal |
| T-A5 | regenerate baseline and supplement twice, SHA-256 | equal on 2 of 2 pairs | equal |
| T-A6 | two independent installs, catalog fingerprint | 0 differing objects of 1216 (marketplace), of 744 (kernel) | 0 |
| T-A7 | `migrate diff` to the derived schema equals the committed allowlist exactly | marketplace 1 statement, kernel 24, 0 others; a seeded extra table must turn it red | 1 and 24 (the red control is not yet written) |
| T-A8 | the Marketplace image boots on the generated database and the smoke finds no `42P01` or `42703` | ready 200; 0 such errors in 100% of the smoke requests | UNVERIFIED (not runnable here; this is the real risk of N1) |
| T-A9 | parity to history: new differences beyond the allowlist of 2.3 | 0 | 15 known |
| T-A10 | rollback: drop the new database; `platform` catalog md5 and 606 tables unchanged | database count of that name 0; md5 equal | 0.04 s drop |

## 3. Decision B: Pay route

### 3.1 Facts

| Fact | Label | Source |
|---|---|---|
| The Pay owner service is the Marketplace service role (container `platform-api`, `KIORLY_SERVICE_ROLE=marketplace`); it mounts `PayOwnerPortModule` in LOCAL mode | CODE-READ | marketplace `service-bootstrap.ts:51`; coordinator answer 25 Dec 21:00Z |
| The Provider is already a REMOTE client of that owner (`PAY_OWNER_PORT_REMOTE=true`); owner e2e `pass=10 fail=0` before and after the switch | MEASURED (TEST, W550/W558) | split plan section 17 |
| 0 of 75 Pay source files use `DataClients`; they use `PrismaService`, which is `DATABASE_URL`; `DataClients` exists in 5 non-spec files, all infrastructure | CODE-READ | backend-components `c90df74d` |
| The Pay source touches only PLATFORM models (21 PLATFORM models: the 19 Pay-owner money tables plus `AuditLog`, `PassportShareGrant`, `WebhookReceipt`) and the replicated `OutboxEvent`; 0 MARKETPLACE or PROVIDER models (regex over `src/pay`, so UNVERIFIED for other modules that write money rows) | CODE-READ (static) | same *[27 Dec 2026 class A ruling: 19 (see mailbox 20261227T1351Z-claude-analysis-to-claude-coordinator-FYI-money-tables-19-vs-20-reconciliation.md)]* |
| The money state is 20 PLATFORM tables; the Provider guard covers 14. The 6 unguarded tables (`PayFraudAssessment`, `PayKillSwitch`, `PayMatchSignal`, `PayOrgProviderPref`, `PspSetting`, `RefundDestinationChoice`) **exist on the Provider database (20 of 20 present, 14 guarded)** and a runtime-shaped role (DML except on the 14) passes privilege on all 6 (the insert reaches NOT NULL checks) | MEASURED-SCRATCH (Provider's 8 migrations applied; grants mirrored from the W553 rule) | `prov_scratch` *[27 Dec 2026 class A ruling: 19 (see mailbox 20261227T1351Z-claude-analysis-to-claude-coordinator-FYI-money-tables-19-vs-20-reconciliation.md)]* |
| Library writers of the 6: `pay-unified.service.ts` (3 tables), `pay-control-plane.service.ts` (`PayKillSwitch`), `psp-config.service.ts` (`PspSetting`), none for `RefundDestinationChoice`; the Provider source itself has 0 references | CODE-READ | backend-components, provider-services |
| Static access report: money models reached from another database: 1 (`PaymentIntent`, read by `revenue-assurance`, mode OWNER_API, 0 writes); transaction hazards touching a money model: 1 of 40 (`ra-finance.service.ts`); raw-SQL hazards naming a money model: 3 of 10 (`corporate-benefit.service.ts`, `reward-expiry.job.ts`, `reward-reconcile.job.ts`); snapshot dated 25 Dec, not freshness-checked | CODE-READ | marketplace `boundaries/data-split-access.json` |
| A money write on a database that lacks the table fails untyped: SQLSTATE 42P01 (measured on A2 and A3); on a database that has it (A1) it succeeds | MEASURED-SCRATCH | section 2.2 |

### 3.2 Options

| Route | Idea | Result |
|---|---|---|
| R1 second datasource | The Marketplace process keeps the Pay owner and gives Pay a `PLATFORM` client with a role limited to the 19 tables | Needs a port of 75 Pay files from `PrismaService` to `DataClients` (every transaction re-read for cross-database atomicity) and gives the Marketplace service a credential for `kiorly_platform`, which contradicts criterion 2 ("0 services holding a foreign secret") and 3 ("every cross-database CONNECT by a foreign role denied"). Weakens a founder-set closure criterion: class G if chosen *[27 Dec 2026 class A ruling: 19 (see mailbox 20261227T1351Z-claude-analysis-to-claude-coordinator-FYI-money-tables-19-vs-20-reconciliation.md)]* |
| **R2 owner stays, Marketplace becomes a REMOTE client (recommended)** | The process that keeps the platform database remains the Pay owner (LOCAL). The Marketplace business process, on `kiorly_marketplace`, runs `PAY_OWNER_PORT_REMOTE=true` and the existing route replaces the 11 routed money methods by signed port calls; the 14 denied owner or operator methods stay on the owner | Zero Pay code change; the mechanism is the one the Provider already runs (MEASURED on TEST); rollback is unset the flag and repoint the URL; satisfies criteria 2, 3, 9 as written |
| R3 ledger moves with the Marketplace | Change the map so the 19 tables are MARKETPLACE-owned | Contradicts rule D6 (single writer in PLATFORM), the Provider's read paths and the closure criterion 9 "after" baseline; a material design change to ownership. Not recommended *[27 Dec 2026 class A ruling: 19 (see mailbox 20261227T1351Z-claude-analysis-to-claude-coordinator-FYI-money-tables-19-vs-20-reconciliation.md)]* |
| R4 keep a full-history database (A1) and guard it | Marketplace on an A1 database with the guard on all 19 tables | Works only if every table of the 19 is guarded and every role limited; leaves 298 non-owned tables and relies on a trigger that the session can switch off (W553 finding); not recommended *[27 Dec 2026 class A ruling: 19 (see mailbox 20261227T1351Z-claude-analysis-to-claude-coordinator-FYI-money-tables-19-vs-20-reconciliation.md)]* |

R2 has one structural condition: today the owner container also serves the Marketplace business routes (same image, same role). After the switch the Marketplace business traffic must go to the new process and the owner container must stop receiving it, otherwise the same Marketplace-owned table is written on two databases. Whether that needs a new service role in the platform library or only path routing at the proxy is UNVERIFIED (a code read of `service-profile` and the proxy configuration is the first Phase B task). This mirrors the Provider switch, where the owner container did not change.

### 3.3 Tests (scratch now, CI and TEST later)

| # | Test | Where | Threshold | Today |
|---|---|---|---|---|
| T-B1 | after the switch, the 19 money tables do not exist on `kiorly_marketplace` (`RefundDestinationChoice` is the Marketplace's own replicated kernel copy, expected present, not counted), and an INSERT answers 42P01 | scratch | 0 of 19 present; error | 0 of 19; error (MEASURED-SCRATCH) *[27 Dec 2026 class A ruling: 19 (see mailbox 20261227T1351Z-claude-analysis-to-claude-coordinator-FYI-money-tables-19-vs-20-reconciliation.md)]* |
| T-B2 | guard coverage on every database that holds the tables | Provider CI integration (extend `pay-ledger-guard.int.spec.ts`), red first | 15 of 15 guarded plus 5 recorded exclusions (14 deployed, 1 to add; the 5: `PayFraudAssessment`, `PayKillSwitch`, `PayMatchSignal`, `PayOrgProviderPref`, `PspSetting`), each insert, update, delete refused with the typed error; WebhookReceipt still writable | 14 of 15 (+5 exclusions) *[27 Dec 2026 class A ruling: 19 (see mailbox 20261227T1351Z-claude-analysis-to-claude-coordinator-FYI-money-tables-19-vs-20-reconciliation.md)]* |
| T-B3 | Marketplace with `PAY_OWNER_PORT_REMOTE=true` on a scratch `kiorly_marketplace`, two-service job pattern (`ci.yml:395`) | marketplace CI | rows added to the 19 tables on the Marketplace connection: 0 of 19 (before and after counts); the 11 routed methods answer through the owner; the denied ones answer typed 503; same key twice gives 1 row on the owner; double-entry difference 0 | UNVERIFIED *[27 Dec 2026 class A ruling: 19 (see mailbox 20261227T1351Z-claude-analysis-to-claude-coordinator-FYI-money-tables-19-vs-20-reconciliation.md)]* |
| T-B4 | the 3 raw-SQL hazards and the 1 transaction hazard of 3.1 each have a port or replica read, no write | static check plus an integration case | 0 direct money-table statements from Marketplace zone code | 4 known |
| T-B5 | role check on TEST: the Marketplace runtime role has 0 privileges on `kiorly_platform`; the owner role has DML on the 19 and nothing on `kiorly_marketplace` | existing `rolecheck` pattern | 0 failures, denials at least the Provider matrix (123 per database) | Provider: 26 grants, 123 denials, 0 failures (MEASURED TEST) *[27 Dec 2026 class A ruling: 19 (see mailbox 20261227T1351Z-claude-analysis-to-claude-coordinator-FYI-money-tables-19-vs-20-reconciliation.md)]* |
| T-B6 | Pay owner e2e from the Marketplace image | existing owner e2e document | `pass=10 fail=0` | Provider image: 10 of 10 |
| T-B7 | criterion 9 baseline before and after (W638 T9-a, T9-b) | scratch, then B4 | before hash equals after hash; double entry 0; duplicate keys 0 | tool not written |

### 3.4 Recommendation B (PROPOSAL)

1. Route R2, owner unchanged in Phase B, kernel service split after the Marketplace switch is proven.
2. One additive Provider migration (and the same list in the Marketplace guard test) extends the guard from 14 to 15 tables (Option B), red first (T-B2). Before shipping it, prove that no Provider code path legitimately writes the 5 exclusions (the library writers `PayControlPlaneService` and `PspConfigService` may be mounted on the Provider: UNVERIFIED); if one does, route it through the owner instead of unguarding the table. Everything else in the guard (setting `kiorly.pay_ledger_guard`, runtime role without DML) stays. *[27 Dec 2026 class A ruling: 19 (see mailbox 20261227T1351Z-claude-analysis-to-claude-coordinator-FYI-money-tables-19-vs-20-reconciliation.md)]*
3. Do not start B3 (the `DATABASE_URL` switch) until T-A8 and T-B3 pass in CI; the shared-zone question of N1 applies to every unported module, not only Pay.
4. Rollback of the route: unset `PAY_OWNER_PORT_REMOTE`, repoint the Marketplace URL to `platform`, restart; no data deletion (the Phase B design keeps the `platform` copy).

## 4. Classification under the delegation matrix

| Item | Class | Why | Condition that would change it |
|---|---|---|---|
| Ledger design A3 and K3, committed generated pair, allowlist of the 15 differences | **A** | section 1 of the matrix: additive migrations, test and CI design, no spend, no control weakened, reversible (drop the new database) | a contract step that drops data or non-owned copies: G (irreversible deletion, founder-gated, unchanged) |
| Pay route R2, guard 14 to 15 (Option B), new test files | **A** | implementation of ADR-215 and the Phase B design inside approved architecture; the mechanism is already deployed on TEST for the Provider | R1 (Marketplace holds a platform credential) or any exception to criterion 2 or 3: **G** (material weakening of a security control, founder-set criterion) *[27 Dec 2026 class A ruling: 19 (see mailbox 20261227T1351Z-claude-analysis-to-claude-coordinator-FYI-money-tables-19-vs-20-reconciliation.md)]* |
| A second always-on container for the Marketplace business process | **A** on the TEST host if the measured memory and disk gates pass | no new account, plan or fee | a larger LIVE host or any paid capacity: **E**; cost UNKNOWN today, not estimated |
| LIVE rollout of any of this | stays under the launch guard, G01 to G20 and the manual deploy workflow | unchanged | founder-only |
| Merchant of record, collection model, country legal values, retention | untouched | D2 stays PENDING_LEGAL (class F); money stays MOCK | none |

No item of this note needs a founder answer today. Two coordinator decisions are engineering and not founder: choose A3 over A2 (affects what criteria 6 and 7 measure), and name the process that serves the owner during Phase B (3.2).

## 5. Risks

| Risk | Label | Mitigation |
|---|---|---|
| N1: unported shared-zone modules break on the Marketplace database (not only Pay) | CODE-READ, T-A8 UNVERIFIED | boot and smoke test on the generated database before any window; the Provider precedent (292 tables on its database against 117 owned, measured) shows a service database may need shared-zone tables; if the Marketplace needs them the manifest and criterion 5 allowlist must say so |
| Frozen supplement goes stale when a live trigger or CHECK is added by a normal migration | PROPOSAL | the pair is regenerated and compared in CI; a new raw object enters through an incremental migration, not through the supplement |
| The 15 differences surprise a raw-SQL caller (missing `updatedAt` default) | MEASURED-SCRATCH | fix the 2 defaults additively before the copy; the other items are looser or name-only |
| R2 leaves the owner container serving Marketplace business routes | UNVERIFIED | route or role change as the first Phase B task, T-B3 counts rows on both sides |
| The guard extension blocks a legitimate Provider write | UNVERIFIED | prove no writer (3.4 step 2) before enabling; the guard is deny-by-setting and reversible |
| Scratch results are on synthetic schema and PostgreSQL 18, TEST runs 16.16 | MEASURED-SCRATCH | Provider migrations passed on 16.16 and 18.7 earlier; repeat T-A1 to T-A7 on 16 in the same script |

## 6. Next steps in order (all agent-doable, no window)

1. Coordinator picks A3 and K3 and the owner process of 3.2; record in the Phase B design (its open question at line 43 is answered by section 2).
2. Marketplace PR: generator script for the pair, CI check (regenerate and compare), allowlist file, red controls for T-A7 (seeded extra table), tests T-A1 to T-A7 on a scratch container.
3. Provider PR: guard extension to 15 (Option B) with the red test T-B2, after the writer proof. *[27 Dec 2026 class A ruling: 19 (see mailbox 20261227T1351Z-claude-analysis-to-claude-coordinator-FYI-money-tables-19-vs-20-reconciliation.md)]*
4. Marketplace two-service CI case T-B3 and the boot test T-A8.
5. Only then the Phase B windows B1 to B5 of the closure plan, TEST only.

## 7. Non-claims

0 of criteria 6 to 9 are MET. No ledger was created on TEST, no role, database or flag was touched, nothing is DEPLOYED. The scratch numbers are one run each on synthetic schema; the 12.5 s, 7.5 s, 3.1 s and 1.9 s are scratch durations, not targets. T-A8 and T-B3 are not run: whether the Marketplace service boots on an owned-only database is UNVERIFIED. The 6 unguarded tables were shown writable by a role modelled on the documented grant rule, not by the real TEST role. LIVE untouched and unproven. Proposed thresholds are proposals until the coordinator adopts them.

`[creative-tools]` n/a.
