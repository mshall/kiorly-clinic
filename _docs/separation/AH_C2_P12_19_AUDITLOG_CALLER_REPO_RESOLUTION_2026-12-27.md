# AH-C2 P12-19: which repo hosts the AuditLog callers (W831, 27 Dec 2026)

Status: **FINDINGS (docs only, static).** No runtime code changed, nothing run against a database, built, merged, flagged or deployed. No secret, no PHI, no real data. Public-safe.
Question (from W830, ANSWER commit `96201bb21`): the P12-19 plan's PR C assumes Marketplace callers of `AuditLog`, but the two batch-transaction sites and a Clinic-shaped `AuditLog` are in the Clinic repo. Which repo do the P12-18 spike numbers belong to, and what changes in PR C and the PR split?
Labels: STATIC (source read or grep), CODE-READ, PROPOSAL, UNVERIFIED. Nothing here marks an AH-C2 criterion MET.
Read at: Marketplace `origin/main` `fc3c6bd5` (standalone repo, own worktree), Clinic `origin/main` `96201bb21`, backend-components local branch `claude/w830-auditlog-c` `1391a62d` (read only, nothing changed there). Counts are `grep` over `apps/api/src` (non-test, `.ts`) unless a row says otherwise; scripts are not committed (one-off, scratch).

## 1. Answer in one table

| Question | Answer | Label |
|---|---|---|
| (1) Does the standalone Marketplace write `AuditLog`? | **Yes, heavily**: 81 non-test files in `apps/api/src` (82 with `apps/api/test/fake-provider-defaults.ts`), 151 `auditLog.create` calls, 0 `createMany`, 0 `update`/`delete` in src | STATIC |
| Is `AuditLog` one of the 21 non-owned relations there? | **Yes.** Row 20 of W730's list (Marketplace PR 601 head, owned-tables-only database, 3 runs: 21, 21, 21 missing relations) names `AuditLog`, owner PLATFORM (`src/model-databases.json:17` in backend-components, `models.AuditLog.db = PLATFORM` in the Marketplace `table-database-map.json`). The T-A8 report (W655, Marketplace `main` `d51d193c`) also lists it among the 16 models named by MARKETPLACE-zone modules. T-A8 measured the **standalone Marketplace**, not Clinic-hosted code | STATIC (the 21 are MEASURED-SCRATCH in W730) |
| Model shape in the Marketplace | **Actor-shaped, 7 columns**: `id, actor, action, resource, resourceId?, metadata?, createdAt`; indexes `(resource, resourceId)` and `(createdAt)`; no `tenantId`, `clinicId`, `patientId`, `patientMrn`, no foreign key (`apps/api/prisma/schema.prisma:110`) | STATIC |
| Shape in the Clinic | Tenant-shaped, 11 columns, three foreign keys (`Tenant` cascade, `User` and `Clinic` set null) (`apps/api/prisma/schema.prisma:3421`) | STATIC |
| (2) Repo of the 80 files and the 2 batch sites in the P12-18 spike | **Spike body (166 creates, 77 files, 126 `AuditService` importers, `dunning.service.ts:365`, `integration-failure-governance.service.ts:32`, the 7 read-your-own-audit files, "no `InboxEvent`"): the Clinic.** The task row's "**80 files**" is W730's count for the **Marketplace** app; the "**282 writes**" matches the **Clinic** (281 write ops incl. tests today, 284 in the spike). The row mixes two repos | STATIC |
| (3) Does the AuditLog wave apply to the standalone Marketplace? | **Yes.** The wave exists because the Marketplace loses its `AuditLog` table (owner = audit kernel on the platform database). The **Clinic is not part of it**: its `AuditLog` is its own table in its own database and stays on the plain client | PROPOSAL |
| What must change | The audit **contract and the parity check are Clinic-shaped** (11 columns); they must become actor-shaped for the Marketplace. The Marketplace consumer PR is real and buildable **after** the backend-components stack is merged and pinned. The 2 rewrites become 1 (a different site). The 7 read sites are the wrong list. Three Marketplace-only hazards are new (section 5) | PROPOSAL |
| (4) Recommendation | Class A, risk 4: adopt section 6. No founder question | PROPOSAL |

## 2. The Marketplace, measured (STATIC, `fc3c6bd5`)

| Item | Count | Where |
|---|---|---|
| Non-test files with `.auditLog` in `apps/api/src` | 81 (plus 1 under `apps/api/test`) | grep |
| Delegate calls in src (non-test) | `create` 151, `findMany` 8, `findFirst` 6, `count` 1, `findUnique` 1, `createMany` 0, `update` 0, `delete` 0 | grep |
| Receiver of the 151 creates | `this.prisma.` 126, `tx.` 15, `prisma.` 7, `db.` 3 | grep |
| Files with an interactive `tx.auditLog` | 13 | grep |
| Array-form `$transaction([...])` in src (non-test) | 4 files; **1** contains `auditLog.create`: `feedback/feedback.service.ts:512-514` (`reviewTypeConfig.upsert` plus `auditLog.create`) | grep plus line read |
| Files that **read** the table in src | 13 (`revenue-assurance/ra-dossier.ts`, `growth/fraud/{quarantine,case.service,fraud-hold.service,review-queue.service}`, `growth/referral/referral-qualification.service.ts`, `growth/attribution-models/model-data.service.ts`, `growth/config/growth-config.service.ts`, `growth/admin/growth-admin.service.ts`, `growth/lifecycle/lifecycle-admin.controller.ts`, `growth/loyalty/loyalty.service.ts`, `growth/integrations/integration.service.ts`, `growth/integrations-center/integrations-center.service.ts`) | grep |
| Raw SQL reading the table (src) | `growth/analytics/rollup.service.ts:80, 98, 143` (`NOT EXISTS (SELECT 1 FROM "AuditLog" ...)` joined into the rollup) | grep |
| **Raw SQL writing the table at runtime** | **3 plpgsql functions** in the baseline supplement (`growth_erase_subject`, `growth_purge_expired`, `growth_purge_expired_v2`) each end with `INSERT INTO "AuditLog" ...` (`apps/api/prisma/split/baseline/marketplace/migrations/00000000000001_baseline_supplement/migration.sql:314, 475, 530`), called by `growth/erasure/subject-deleted.consumer.ts`, `growth/maintenance/growth-maintenance.service.ts`, `ai-gateway/assistant/assistant.retention.job.ts` | CODE-READ |
| Tests that use the table directly | 66 files under `apps/api/test` (create, `findFirst`, `count`, `update`, `delete`) | grep |
| Other pieces present | `OutboxEvent` (`schema.prisma:13`), `InboxEvent` (`:299`), `AuditChainCheckpoint` (`:96`, one log, `orgId 'kiorly'`); `PrismaModule` imported from `@kiorly/platform/prisma/prisma.module` (`app.module.ts:76`); 258 files import `PrismaService` from `@kiorly/platform/prisma/prisma.service` | grep |
| Files named in the P12-18 spike that exist here | 0 of `subscriptions/dunning.service.ts`, `integrations/integration-failure-governance.service.ts` (no `subscriptions` or `integrations` folder in the Marketplace `apps/api/src`) | STATIC |
| Chain engine | `AuditIntegrityService` in the **platform package** (`@kiorly/platform/ops/audit-integrity.service`, backend-components `src/ops/audit-integrity.service.ts`): reads `auditLog` ordered `(createdAt, id)` as **one log** (`AUDIT_ORG`), `seal(actor, marginMs = 60000)` writes a checkpoint and then an `audit.seal` audit row; the Marketplace test asserts that a back-dated insert in a sealed range is detected (`apps/api/test/audit-integrity.int.spec.ts`) | CODE-READ |

## 3. The Clinic, measured (STATIC, `96201bb21`)

| Item | Count |
|---|---|
| Non-test files with `.auditLog` in `apps/api/src` | 85 |
| `create` / `createMany` in src (non-test) | 164 (spike: 166 at `69bf5b21d`) |
| All delegate ops incl. tests (`apps/api`, `scripts`, `tools`) | `create` 172, `createMany` 1, `deleteMany` 102, `update` 4, `delete` 2 = 281 writes (spike 284; plan "282") |
| Array-form transactions with `auditLog` | the 2 named sites (`subscriptions/dunning.service.ts:365-367`, `integrations/integration-failure-governance.service.ts:32-37`) |
| Package and schema facts | no `@kiorly/platform` dependency (`apps/api/package.json`, `package.json`: 0 matches); own `PrismaModule`/`PrismaService` in `apps/api/src/prisma/`; `OutboxEvent` yes, `InboxEvent` and `AuditChainCheckpoint` no |
| Clinic-hosted marketplace code | `apps/api/src/marketplace/` (131 files, mounted by `MarketplaceModule`, `app.module.ts:79,184`); 1 file writes the audit table (`record-share.service.ts`); it writes the Clinic table in the Clinic database |

## 4. Why the numbers were mixed (CODE-READ)

- The spike (W796) scanned the Clinic `apps/api/src` and copied the Clinic `AuditLog` columns and `audit-integrity.ts` into its scratch database. Every number in its section 2, the exceptions X1, X2, X4 to X6 and constraint 3 (the seven read files) are Clinic facts. It says "Marketplace" only as the name of the future producer.
- W730 (relations list, row 20) counted "80 files in the Marketplace app" correctly; the Phase B task row P12-18 then combined that with the plan's "282 writes" (Clinic scale, spike section 2 says so) into "80 files and 282 writes".
- W804's plan (P12-19) took the spike as the Marketplace design and wrote PR A and PR B against the Clinic shape (`AUDIT_ROW_COLUMNS` has `tenantId`, `actorId`, `clinicId`, `patientId`, `patientMrn`; backend-components `src/audit-outbox/audit-event.contract.ts:17`). W830's parity check against the real Clinic model is `ok: true` and against an actor-shaped model it **fails by design**, which is the correct warning that the contract does not fit the Marketplace.

What still transfers from the spike (mechanism is shape-agnostic, label FIXTURE or MEASURED-SCRATCH there, not re-measured here): same-transaction atomicity, no best-effort audit, idempotent apply by event id and row id, id and `createdAt` kept by the owner. What does **not** transfer and must be measured again on the Marketplace shape: the chain tests (spike E3 used per-tenant daily baselines of the Clinic code; the Marketplace uses one log sealed by `AuditIntegrityService.seal`, see 5.3).

## 5. Consequence for the plan (PROPOSAL)

### 5.1 Which repo and which owner

| Repo | Role in the AuditLog wave |
|---|---|
| Standalone Marketplace | **Producer** of audit events: 151 create sites move to the extended client; the local table stays until cutover (mode `off` default) and is empty after |
| Platform kernel (`kiorly_platform`, backend-components `AuditIntegrityService`, owner process) | **Owner**: applies events into the actor-shaped `AuditLog`, seals and verifies. The platform package already writes the same actor-shaped table itself (70 non-test files call `auditLog.` in backend-components `src`), so the owner shape is **actor-shaped by construction** |
| Clinic | **Not in the wave.** Keeps the plain client and its own `AuditLog`. It is not a consumer of `PrismaModule.register` (own Prisma module, no `@kiorly/platform`), so W830 is right that the Clinic has no use for B8. The two Clinic batch sites need **no** change |
| backend-components | Hosts the mechanism (PR A, B, backend part of C) |

### 5.2 What changes in each PR

| PR (plan section 12) | Change |
|---|---|
| PR A (contract, `toAuditRow`, extension) | **Make the contract shape-profiled.** Add an `actor` profile with 7 columns (`id, actor, action, resource, resourceId, metadata, createdAt`) as the one the Marketplace uses; keep the Clinic profile only if a later decision brings the Clinic in (not needed now, label it unused). Event type `xdb.audit.recorded.v1` keeps its name; add a `profile` field in `data` so the version stays 1 while PR A is unmerged (a change after merge is a major version, so fix it before the merge). `aggregateId`: the Clinic used `tenantId`; the Marketplace has none, so use the constant of the single log (`AUDIT_ORG`) or `resource`; ordering is not relied on (spike E2d'), so either is class A. Pin with a parity test per profile |
| PR B (owner apply, drain watermark, guard) | Owner apply writes the **actor-shaped** row with `createMany({ skipDuplicates })`; the seal rule of 5.3 replaces the "day D" rule; the guard (B7) scans for `$transaction([` with `auditLog` and for `INSERT INTO "AuditLog"` outside migrations and seed, **and for the 3 baseline functions** (see 5.4) |
| PR C (as planned: Marketplace wiring M1 to M3, two rewrites, T13, T15, CI guard) | **Valid for the Marketplace, with these edits:** M1 applies (`app.module.ts:76` already imports the platform `PrismaModule`, so B8 has a consumer, contradicting "no consumer in either repo" only until the stack is merged and pinned in `libs.lock.json`); **one rewrite, not two** (`feedback/feedback.service.ts:512`, a different file; the Clinic sites are dropped from scope); T13 tests that one; T15 covers callers that read the created `.id` in the Marketplace (not yet inventoried; the spike's five are Clinic files); the 7-site read table is replaced by the 13-file inventory of section 2 |
| New PR C0 (Marketplace, before C) | Read-site and raw-SQL inventory for the Marketplace, risk 3, size S to M (this document is the first count; the per-site treatment is not decided here) |
| New PR C1 (Marketplace, before activation) | The 3 plpgsql functions of 5.4 and `rollup.service.ts` raw reads |
| PR D, PR E (P12-20 chain and replay test) | Run against the real `AuditIntegrityService` on the actor-shaped table, one log, `seal` margin as in 5.3 |

### 5.3 The seal hazard on the Marketplace engine (new measurement needed)

The spike's constraint 2 ("seal a baseline day only after the outbox is drained for that day") is correct in kind. On the Marketplace the engine is `seal(actor, marginMs = 60000)` over **one** log, and verify flags a back-dated insert inside a sealed range (the Marketplace integration test asserts this). An outbox event that reaches the owner later than the seal margin with an older `createdAt` is exactly such an insert. Rule to implement and measure: `seal` must compute `upTo` as `min(now - margin, oldest pending or dead audit event createdAt)` over **every** producer's outbox; verify on an unsealed tail reports "pending drain", never tampering. Acceptance: with relay delays of 0.5x, 1x and 3x the margin, findings 0 in 3 of 3 runs, and a seeded back-dated forgery still detected in 3 of 3 (so the rule does not hide tampering). The spike's E3d and E3e numbers do not stand in for this (UNVERIFIED on this engine).

### 5.4 Three Marketplace-only hazards the Clinic spike could not see

| # | Hazard | Why it matters | Treatment (PROPOSAL, class A, needs a task) |
|---|---|---|---|
| H1 | 3 plpgsql functions insert into `AuditLog` at runtime (erase subject, purge expired v1 and v2) | The extension never sees raw SQL; with no `AuditLog` table in the Marketplace database the function **fails as a whole**, so a subject erasure or a retention purge would fail rather than lose an audit row. Silent-looking in T-A8 because no probe reached them. Spike claim "0 raw SQL inserts at runtime" does not hold here | Change each function to return its result only and let the TypeScript caller write the audit row through the extended client in the same transaction (the three call sites are known: section 2); additive migration; test that erasure persists both or neither |
| H2 | `rollup.service.ts` joins `AuditLog` in raw SQL (3 statements) to exclude quarantined touches | A cross-database join is impossible after the split; an empty local table would silently **include** quarantined touches in attribution and spend | Replace the join by data the Marketplace owns (a quarantine marker written with the event in the same transaction), not by an owner read inside the rollup; test that quarantined touches stay excluded |
| H3 | 66 test files and the 13 reader files treat `AuditLog` as a local table | After cutover reads of the local table return nothing without erroring | Reader inventory (PR C0), owner read port for admin views, in-transaction marker for guards; no fail-open `catch` |

## 6. Recommendation (class A, risk 4)

1. **Keep the wave on the standalone Marketplace; take the Clinic out of PR C.** Class A (routine, reversible, inside approved architecture). No founder question; no retention, deletion or best-effort change (plan sections 1 and 9 unchanged).
2. **Fix PR A before it merges** (profile-shaped contract, actor profile first). PR A and PR B are unmerged (W830), so this is a normal review change, not a major version. Delta re-review applies; a moved head voids an approval.
3. **Correct the documents**: the P12-18 spike and the task row P12-18 get a note that their counts are Clinic counts (80 files = Marketplace per W730; 282 writes = Clinic); the plan P12-19 section 5.2 and section 6 are rewritten for the Marketplace; both are Clinic-repo docs. This note is the pointer; no rewrite of W796's or W804's files here.
4. **Re-baseline the acceptance on the Marketplace shape** (P12-20): N >= 1000 injected audit-bearing writes on the actor-shaped table, events lost 0, business rows without their event 0, chain findings 0 after kill and replay in 3 of 3 runs, the seal rule of 5.3 at 0.5x, 1x, 3x the margin, and the 3 functions of H1 persisting audit-with-erasure atomically.
5. **Order**: PR A fix, PR B fix, backend-components merge and version, Marketplace pin, PR C0, PR C and C1 (mode `off`), PR D and E, activation (separate decision per policy section 13). No calendar wait; the gate is the measured criteria (policy section 15).
6. **Reviewers (V22 risk 4)**: two distinct reviewers, one other model family, plus the audit checklist of `SPECIALIST_REVIEW_POLICY.md`; the Marketplace PRs add the 13-file read inventory and the H1 to H3 rows to the checklist.

## 7. What is not claimed (UNVERIFIED)

1. Counts are grep and line reads at the SHAs above; a call through a wrapper or an aliased delegate would not show (the spike found 0 aliases in the Clinic; **not checked** for the Marketplace).
2. The 4 array-form transactions of the Marketplace were checked for `auditLog` by a 25-line awk window; a longer array could hide one.
3. Whether the three plpgsql functions are all still called (the v1 purge may be legacy); not traced.
4. Whether any module in the standalone Marketplace passes `PrismaService` as a plain structural type (the Clinic X5 and X6 equivalents); no typecheck was run.
5. The W730 list and T-A8 are quoted, not re-run (load and static-only brief).
6. Which marketplace-hosted audit callers exist inside the platform package itself (70 files in backend-components) was counted, not reviewed; they write the owner table directly and need no hook.
7. Nothing here changes any branch of backend-components.

Evidence labels: STATIC, CODE-READ, PROPOSAL, UNVERIFIED. Not built, not tested, not merged, not deployed.
