# AH-C2 P12-18: AuditLog outbox spike (W796, 27 Dec 2026)

Status: **FINDINGS (docs only).** No runtime code changed, nothing deployed, flagged or merged. No secret, no PHI, no real data. Public-safe.
Task: row P12-18 of `AH_C2_PHASE_B_12_RELATIONS_TASKS_2026-12-27.md` (risk 4, shape S6, wave W5). Plan section: `AH_C2_PHASE_B_PORT_PLAN_2026-12-27.md` (W5, note N5).
Labels: CODE-READ / STATIC (source read at `origin/main` `69bf5b21d`), MEASURED-SCRATCH (run in a private local Postgres 18 container, removed afterwards, Prisma 7.10.1 with the `pg` adapter, node 24; never TEST, no real data), PROPOSAL, UNVERIFIED. Nothing here marks an AH-C2 criterion MET.

## 1. Summary

| Question | Answer | Label |
|---|---|---|
| Do all audit writes go through the Prisma `auditLog` delegate? | **Yes for 166 of 166 production create sites** (165 `create`, 1 `createMany`); 0 raw SQL inserts, 0 aliases, 0 destructured delegates, 0 `["auditLog"]` lookups in `apps/api/src` | STATIC |
| Exceptions that need work | **2** batch-array `$transaction([...])` sites, **2** non-runtime writers (`seed.ts`, `sales-demo-reset.ts`), **2** typing or structural uses, and migration-time SQL, foreign-key actions and tests (section 3, 9 rows) | STATIC |
| Does the extension keep atomicity? | Yes: N = 1000 transactions, 857 committed, 143 rolled back; 0 events without a business row, 0 business rows without an event | MEASURED-SCRATCH |
| Is an outbox failure still a business failure (no best-effort audit)? | Yes: 50 of 50 attempts failed with the business row not committed (0 committed) | MEASURED-SCRATCH |
| Idempotent owner apply, replay, crash? | Yes: 1013 events, 2026 deliveries shuffled with 8 concurrent appliers, owner rows 1013, duplicates 0; kill at 60 percent then full replay: 1013, duplicates 0 | MEASURED-SCRATCH |
| Hash-chain continuity? | Yes: 5 of 5 tenants have the same head and row count as the ground truth after in-order, shuffled and duplicated, and kill-and-replay apply; broken chains 0 | MEASURED-SCRATCH |
| Mutants | 5 of 5 killed (section 5) | MEASURED-SCRATCH |
| Overhead | Insert of the outbox row instead of the audit row: p50 3.99 ms vs 4.05 ms per transaction (500 sequential, noisy host, ESTIMATE only) | MEASURED-SCRATCH |
| Verdict | **The central hook is viable; per-module wrappers are not needed.** Exceptions are not 0 but are 2 mechanical rewrites plus non-runtime paths; the fall-back in the task row is therefore not triggered. Three design constraints are mandatory (section 6). | PROPOSAL |

## 2. What was counted (STATIC)

Method: `grep` over `apps packages scripts tools platform` (`.ts .tsx .mjs .js .sql`, no `node_modules`, `dist`, generated), then a small parser that walks the call parentheses to read each call (select/include, data shape, surrounding `try`/`catch`, enclosing `$transaction`).

| Item | Count |
|---|---|
| Production write ops on `auditLog` | 167: 165 `create`, 1 `createMany` (`prisma/seed.ts`), 1 `deleteMany` (`staging/sales-demo-reset.ts`); **166 create/createMany** are the hook's scope |
| Files with a production write | 77 files in 31 top-level directories of `apps/api` |
| Receiver of the 166 | `tx.` 88 (inside an interactive transaction), `this.prisma.` 74, `prisma.` 5 |
| Test-only writes (fixtures and tamper tests) | 117 ops in 98 test files (101 `deleteMany`, 10 `create`, 4 `update`, 2 `delete`) |
| Total write ops incl. tests | **284 in 175 files**. The plan's "282 writes in 150 files" (N5) is within 2 ops and uses a different file scope; not reconciled further (UNVERIFIED which scanner scope produced 150) |
| One central call site | `audit/audit.service.ts:334` is one site that serves every `AuditService` caller (126 files import `AuditService` or call `recordEvent`); the hook covers them without touching them |
| Production reads | 33 ops in 17 files (11 `findMany`, 10 `count`, 9 `groupBy`, 3 `findFirst`) plus 3 raw `SELECT ... FROM "AuditLog"` reads (`admin-insights.service.ts` twice, `tenant-sql-export.ts`) |
| Return value used by the caller | 5 sites read `.id` of the created row (`patient-360.service.ts:504`, `mpi-lineage.service.ts:69`, `revenue-share.service.ts:535`, `kiorly-pay-refunds.service.ts:44`, `cashier-shift.service.ts:373`); `mergeAuditId` and `unmergeAuditId` store that id in `PatientMergeLineage` |
| `select` or `include` on a create | 0 |
| Dynamic `data` (variable or spread) | 9 sites; the extension reads `args.data` at run time, so this is not a gap |
| Already log-and-swallow before any change | 18 sites by a heuristic (a `.catch(` or a `try`/`catch` around the write; for example `mfa.service.ts:140`, `pay-collections.service.ts:166`, `mobile-push.service.ts:81`). Their behaviour does not change: a failed outbox insert fails exactly where a failed audit insert fails today. UNVERIFIED by hand for each of the 18 |

## 3. Exceptions (STATIC)

| # | Site | Kind | Treatment |
|---|---|---|---|
| X1 | `subscriptions/dunning.service.ts:365` | batch-array `$transaction([tenant.update, auditLog.create])` | Rewrite to the interactive form. The model override is not a Prisma promise, so inside an array the client throws "All elements of the array need to be Prisma Client promises" (MEASURED-SCRATCH): loud, never silent |
| X2 | `integrations/integration-failure-governance.service.ts:32` | same | same |
| X3 | `prisma/seed.ts:1262` (`createMany`) | dev seed, not a runtime path | Keep on the plain client; the owner seeds its own audit rows |
| X4 | `staging/sales-demo-reset.ts:46` (`tx.auditLog.deleteMany`) | staging reset deletes audit rows of a tenant | Not intercepted (extension covers `create` and `createMany` only); on the Marketplace the table is empty, the reset must run against the owner. Flag for the owner design; a delete of audit rows stays a staging-only path |
| X5 | `patients/acquisition-invite-messaging.ts:55` | `auditLog` as a structural dependency type (delegate-as-value) | The real object passed in is `PrismaService`, so it receives the extended client; the test double stays valid |
| X6 | `appointments/kiorly-clinic-cancel.ts:59` | `Pick<Prisma.TransactionClient,"auditLog">` typed parameter | Types compile against the extended transaction client only if the extension's `create` keeps the `AuditLogCreateArgs` and `AuditLog` row types (UNVERIFIED, no typecheck was run) |
| X7 | SQL migrations (`20261117160000`, `20261117170000` insert rows; `20271231210000_brand_values_kiorly` updates `action` and `resource` in place; table creation and FK changes) | migration-time raw SQL | Run by `migrate` against the owner database; never through the client. The in-place `UPDATE` is the only SQL that rewrites existing rows and would show in the chain (it is the reason a baseline exists) |
| X8 | Foreign keys: `Tenant` delete cascades to `AuditLog`, `User` delete sets `actorId` null, `Clinic` delete sets `clinicId` null | database-level mutation | After the split these run on the owner; a `SET NULL` changes the digest of an old row (existing behaviour, not new) |
| X9 | 117 test writes | tests | Not intercepted; tests that read the Marketplace-side `AuditLog` for their own write must read the owner or the outbox |

Raw-SQL inserts at runtime: **0**. `$executeRaw` touching `AuditLog`: **0**.

## 4. The extension (PROPOSAL, scratch code, not merged)

```ts
// model-level override: runs on whichever client the caller used, root or interactive-transaction
const withAuditOutbox = (base: PrismaClient) => base.$extends({ name: "audit-outbox", model: { auditLog: {
  async create(args) {
    const ctx = Prisma.getExtensionContext(this);
    const r = toAuditRow(args.data);                 // id = cuid, createdAt = now (or the caller's), nulls normalised
    await ctx.$parent.outboxEvent.create({ data: outboxRow(r) });   // same transaction as the caller
    return r;                                        // row-shaped: .id and .createdAt are real
  },
  async createMany(args) { /* one OutboxEvent per row, same transaction, returns { count } */ },
} } });
// outboxRow: aggregateType "AuditLog", aggregateId = tenantId, type "audit.recorded.v1", target "OWNER",
//            createdAt = the audit row's createdAt, payload = the full row (ISO createdAt)
// owner apply: auditLog.createMany({ data: [row], skipDuplicates: true })   // INSERT .. ON CONFLICT (id) DO NOTHING
```

Why a model override and not a query extension: a query extension cannot reach the caller's transaction client to insert a second row; `Prisma.getExtensionContext(this).$parent` can (MEASURED-SCRATCH: commit and rollback tests below).

## 5. Measurements (MEASURED-SCRATCH)

Setup: two databases in one throw-away container (`mp` with `OutboxEvent` and a stand-in business table `Invoice`; `owner` with `AuditLog`), real `AuditLog` and `OutboxEvent` columns copied from `apps/api/prisma/schema.prisma`, the real `audit/audit-integrity.ts` chain code (`AuditChain`, `compareWithBaseline`) copied verbatim. N = 1000 business transactions over 5 tenants, 8 concurrent workers, every 7th rolled back after the audit call, every 11th writing a `createMany` of 3. Load average on the host was 36 to 39 (others' work); runs are small (seconds).

| Check | Result |
|---|---|
| E1 atomicity | 857 committed, 143 rolled back; invoices 857; events 1013 (= expected); events without a business row **0**; business rows without an event **0**; local `AuditLog` rows written on the Marketplace side **0** |
| E1f outbox insert fails (trigger raises for one tenant) | 50 attempts, 50 errors surfaced, business rows committed **0** (no best-effort audit) |
| E2a in-order apply | 1013 events, owner rows 1013, duplicates 0 |
| E2b shuffled, every event delivered twice, 8 concurrent appliers | 2026 deliveries, owner rows 1013, duplicates 0 |
| E2c kill at 60 percent (607 applied), progress marker lost, replay all | 1013, duplicates 0 |
| E2d one sequential writer per tenant | relay order `(createdAt, id)` equals audit order on 300 of 300 |
| E2d' 8 concurrent writers (informational) | 34 adjacent inversions between insert order and audit `createdAt` in 600 events: **no total order exists across concurrent transactions**; not needed for the chain (E2b) |
| E2e ids handed to callers | 779 returned ids, 0 missing on the owner |
| E3a to E3c chain | 5 of 5 tenants: same head digest and row count as the ground truth in every apply scenario; breaks 0 |
| E3d hazard | a baseline taken while 10 events of a UTC day were still pending, then those events applied: `DIGEST_MISMATCH` on that day (the check would cry tampering) |
| E3e watermark rule | baseline taken only after 0 pending events with `createdAt` up to the end of the day, then an idempotent replay: findings 0 |
| E4 overhead | outbox insert p50 3.99 ms (p95 6.31) vs direct audit insert p50 4.05 ms (p95 7.50), 500 sequential transactions; noisy host, ESTIMATE |

Mutants (each must be caught by a named check):

| Mutant | Caught by | Result |
|---|---|---|
| M1 outbox event written outside the caller's transaction | E1 | killed: 29 events without a business row after 29 rollbacks |
| M2 outbox failure swallowed (best effort) | E1f | killed: 50 business rows committed without an event |
| M3 owner apply is a plain `create` (not idempotent) | replay test | killed: 200 of 200 replayed events rejected |
| M4 owner mints its own `id` and `createdAt` | E3 and E2e | killed: 5 of 5 chains broken, 779 of 779 handed-out ids missing |
| M5 one owner row altered | E3 | killed: 1 chain broken |

Not measured: a real Nest process, the Marketplace and owner as two services, a network between them, the existing `admin-outbox.service.ts` relay, TypeScript typecheck of the callers, batch size above 1 in the apply, partitioned or very large `AuditLog` tables. The Clinic schema has **no `InboxEvent` model** (the plan calls it replicated kernel): the spike used the `AuditLog.id` primary key as the dedupe key, which needs no extra table.

## 6. Design constraints for P12-19 (PROPOSAL)

1. **The owner must keep the caller's `id` and `createdAt`.** The chain is not stored; it is recomputed at read time over rows ordered by `(createdAt, id)` and digested over the immutable fields (`audit-integrity.ts`). Minting either value on the owner breaks every chain (M4) and orphans ids stored elsewhere (`mergeAuditId`). The extension therefore assigns both before the insert and returns a row-shaped result.
2. **A baseline day may only be sealed after the outbox is drained for that day.** Apply order is irrelevant to the head (E2b), but a late event dated on an already-baselined day changes that day's digest (E3d). Rule: seal day D only when the Marketplace outbox has 0 PENDING events with `createdAt` up to the end of D (E3e). Without this, the daily digest job and `/admin/audit-integrity/verify` would report false tampering after any relay outage. This is a new coupling between `audit-digest.service.ts` and the relay.
3. **Read-your-own-write breaks.** After the move the Marketplace `AuditLog` table is empty by design (E1). Seven files read and write the table (`admin.service.ts`, `admin-data-explorer.service.ts`, `platform-admin.service.ts`, `pay-collections.service.ts`, `commission-collections.service.ts`, `marketplace-acquisition.service.ts`, `support.service.ts`). `marketplace-acquisition.service.ts:62` counts earlier audit rows as a guard and `support.service.ts:599` resolves a log by id: they must move to owner reads (S5) or an in-transaction check before the hook ships, or they will silently see nothing.
4. The 2 batch-array sites (X1, X2) are rewritten to the interactive form in the same PR; a test fails the build if a new `$transaction([... auditLog ...])` appears.
5. The `PrismaService` is a class that extends `PrismaClient`; `$extends` returns a different object. How to hand the extended client to Nest DI without changing 126 consumers is **UNVERIFIED** and is the first thing P12-19 must settle (for example a factory provider for the Marketplace composition root only; the Clinic keeps the plain client).
6. No audit write becomes best effort: the hook never catches; a failed outbox insert rejects the caller (E1f). The 18 sites that already log and swallow keep their current behaviour and should be listed for the audit checklist.

## 7. Verdict against the task row

| Acceptance (P12-18) | Result |
|---|---|
| Share of the writes that go through the delegate (STATIC) | 166 of 166 production creates (100 percent); 100 percent of the runtime paths once X1 and X2 are rewritten; 0 raw SQL writes at runtime |
| List of exceptions | section 3 (9 rows) |
| Falls back to per-module wrappers if exceptions are not 0 | not triggered: the 2 runtime exceptions are mechanical, the rest is non-runtime |
| No audit write becomes best effort | held (E1f, M2 killed) |

Next (not started): P12-19 behind this note, with constraints 1 to 6; P12-20 replay and chain test on a marketplace scratch plus the owner. Reviewers for this docs PR: risk 4 needs two reviewers from different model families plus the audit checklist of `SPECIALIST_REVIEW_POLICY.md`; the scratch code is not in the repo and is kept outside the repo as a scratch script (about 100 lines plus the copied `audit-integrity.ts`).
