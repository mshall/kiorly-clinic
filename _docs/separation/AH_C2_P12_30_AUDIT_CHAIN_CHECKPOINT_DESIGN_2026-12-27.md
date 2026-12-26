# AH-C2 P12-30: `AuditChainCheckpoint` with two writers — the audit kernel owns both chains (DeepSeek, 27 Dec 2026)

Status: **DESIGN ONLY (PROPOSAL).** No runtime code changed, nothing run, built, migrated, flagged, deployed or merged. No secret, no PHI, no real data. Public-safe.
Task: row P12-30 of `AH_C2_PHASE_B_12_RELATIONS_TASKS_2026-12-27.md`: relation `AuditChainCheckpoint`, shape **S6 plus S5**, risk **4**, size **M** (`ESTIMATE`), reviewers **2 distinct plus the audit checklist** (at least one from another model family), dependency **P12-19 (chain at the owner)**.
Labels: STATIC / CODE-READ (source or document read), PROPOSAL, ESTIMATE (never measured), UNVERIFIED. Nothing here marks an AH-C2 criterion MET.

Revisions read (read-only; the audit-outbox stack is local only and **not merged**):

| Input | Revision | Used for |
|---|---|---|
| Clinic `origin/main` | `5f20c481c` (tasks file refreshed at `21326bb3f`, W859; P12-31 note Kimi at `60860a247`) | task row P12-30, P12-18 to P12-20, P12-25, P12-26, P12-31, mapping doc, P12-31 design boundary |
| backend-components `origin/main` | `e94f1659cd2c6444fb64ffc7a41ab16db10d75fc` (0.41.0) | the existing chain files, `ops` and `comms` modules; no `src/audit-outbox` here yet |
| backend-components audit-outbox stack | local only, tip `1babadd26355ba2251dd3062137fb2dabc4770a7` (`claude/w856-doc`; W817 `a95d9ac` → W826 `c05cf4d` → W830 `1391a62` → W833 `7b4761f` → W842 `a47614f` → W853/W856) | `src/audit-outbox/**`, actor profile, owner apply (null metadata maps to `Prisma.DbNull`), drain watermark |
| Marketplace `origin/main` | `e004775a9bc2f7826cc4e081b322525c3abe8346` | schema and migration, `libs.lock.json` pin (BC `449d049`, 0.37.1), boundary entries, tests, generated route shapes |
| `@kiorly/engines` | 1.2.0, `dist/audit-chain.js` | `sealAudit`, `verifyAudit`, canonical row, checkpoint fields |

`AuditChainCheckpoint` has **one table, two chains** (`orgId` is a chain label, not a tenant): `kiorly` (whole log) and `comms` (only rows whose action starts with `comms.`). Both writers live in the same backend-components platform package, which the standalone Marketplace process mounts today through `OpsModule` and `CommsModule`. After P12-19 the rows they hash live only at the owner, so both writers must run only in the owner (audit kernel); the Marketplace process keeps producing audit events and reads chain status through an owner op.

## 0. Answer in one table

| Question | Answer | Label |
|---|---|---|
| Who owns the chain? | **The audit kernel (owner process, owner/PLATFORM database) owns both hash chains and the `AuditChainCheckpoint` table.** It is the only process that computes and writes checkpoints and the only one that verifies them. `ops` and `comms` are two logical chains over the same owner `AuditLog`; they are not two independent authorities | PROPOSAL |
| The two writers | `ops/audit-integrity.service.ts` seals chain `kiorly` (whole log); `comms/comms-audit.ts` seals chain `comms` (comms rows only). Same table, same unique key `(orgId, seq)`, two independent sequence numbers. Both are owner-side services after the switch | STATIC / PROPOSAL |
| Marketplace role after the switch | **Producer only**: actor-profile `AuditLog` events through the existing outbox (`xdb.audit.recorded.v1`). **0 checkpoint writes, 0 seal executions, 0 checkpoint-table reads from the Marketplace connection.** Verify/seal admin routes and the dashboard card are served by the owner (S5) | PROPOSAL |
| How the "single owner write (S6 event applied by the owner)" is realised | Owner-resident chain engine: the owner computes the next checkpoint from its **own** `AuditLog` and inserts the checkpoint **in one owner transaction with its `audit.seal` / `comms.audit_seal` row**. No checkpoint payload is accepted from a producer. A producer-computed checkpoint event is rejected: after cutover the producer cannot read the rows, and an anchor computed by the party being audited is not an anchor | PROPOSAL (option A, section 4.2) |
| Seal rule | `cutoff = min(now - marginMs, oldest pending or dead audit event createdAt - 1 ms)` over **every** registered producer's outbox; an unresolved event (PENDING, FAILED or DEAD) caps the cutoff strictly below its `createdAt`; an unparseable oldest pending value, an unreachable producer or any drain-query error means **no seal**. The checkpoint's `upToAt` is the last row actually hashed, strictly before the oldest pending row | PROPOSAL |
| Verify on a not-yet-drained tail | `verify` keeps reporting it as `unsealedRows` (not tampering); add the drain state and a `PENDING_DRAIN` marker to the response additively. `failures` stays the tampering answer | PROPOSAL |
| Dashboard read | The `legal` dashboard's `auditSeal` card reads one owner op scoped to chain `kiorly`. The current unfiltered `findFirst({ orderBy: { seq: 'desc' } })` mixes the two chains (finding F-1) and must not be carried over. Owner down = explicit unavailable state, never `null`/`0`/`[]` | STATIC + PROPOSAL |
| Class | A (mechanism). No audit write becomes droppable, no retention or deletion changes. Any droppable checkpoint/seal write or any retention change is **F or G** (section 8) | PROPOSAL |
| What P12-18 to P12-20 gain | P12-18/19: the checkpoint table and both chains join the owner-applied stack; P12-20: the kill/restart/replay chain test seals **both** chains at the owner after replay and checks `AuditChainCheckpoint` exists, with 0 Marketplace writes (section 6) | PROPOSAL |

## 1. Task row restated (CODE-READ)

> P12-30: `AuditChainCheckpoint` — Extend P12-18 to 20 to the checkpoint table: both writers (`comms/comms-audit.ts`, `ops/audit-integrity.service.ts`) and the dashboard read. Decision: the checkpoint stays a single owner write (S6 event applied by the owner) and `/admin/audit-integrity/verify` plus the dashboard read are S5; no Marketplace process writes a checkpoint after the switch. Shape S6 plus S5, risk 4, M, 2 plus audit checklist, depends P12-19. Class A with the independent-reviewer rule; any droppable audit write or changed retention is F or G. Chain check after replay: 0 breaks over N >= 1000 injected writes; `AuditChainCheckpoint` missing in 0 of 3 runs; checkpoint writes from the Marketplace connection: 0.

In scope: the checkpoint table's two writers, their reads, the verify/seal routes, the dashboard card, the seal rule at the owner, checkpoint backfill, guard and tests. Out of scope: changing the hash format or `AuditChainCheckpoint` columns, adding a chain, changing which rows a chain covers, retention/deletion of old copies, auth roles, and the 10 non-checkpoint `ops` dashboard reads of P12-31.

## 2. What exists today (STATIC / CODE-READ)

### 2.1 One table, two chains

- Model (Marketplace `apps/api/prisma/schema.prisma:96-108`; created by `apps/api/prisma/migrations/20270502093000_audit_chain_checkpoint/migration.sql`): `id` (cuid), `orgId`, `seq Int`, `upToAt`, `upToId`, `rowCount`, `chainHash`, `prevChainHash`, `createdAt`, unique `(orgId, seq)`. The schema comment says "orgId 'kiorly' (one log)" — **stale**: the comms writer has since added a second chain under `orgId = 'comms'` (`src/comms/comms-audit.ts:5-6`).
- `AuditChainCheckpoint` is `PLATFORM` in the Marketplace boundary files (`apps/api/boundaries/table-database-map.json:189-193`, `model-databases.json:16`), wave W5, shape S6, owner `audit (kernel)` (`phase-b-waves.json:183-189`). The per-role T-A8 probe `admin-audit-integrity-verify` is credited to it (W832 mapping, row 1).
- The chain source is the owner `AuditLog` in the **actor shape** (7 columns: `id, actor, action, resource, resourceId, metadata, createdAt`; Marketplace `schema.prisma:110-121`). No `orgId`/`tenantId` column exists on `AuditLog`; `orgId` in the chain is always the chain label constant.
- Engine `@kiorly/engines` 1.2.0 `dist/audit-chain.js`: canonical row `[id, orgId(chain label), actorId, action, entityType, entityId, meta ?? null, at.toISOString()]` (line 23), `chainStep = sha256(prev + "\n" + canonicalRow)` (line 25), `sealAudit(store, orgId, {marginMs, now})` (lines 39-64), `verifyAudit(store, orgId, now)` (lines 66-90). The engine works on the 7 actor columns unchanged; `orgId` is the constant passed in, not a row column.

| Chain label (`orgId`) | Writer (today) | Rows hashed | Seq |
|---|---|---|---|
| `kiorly` (`AUDIT_ORG`, `src/ops/audit-integrity.service.ts:6`) | `AuditIntegrityService.seal` (`:43-47`) | every `AuditLog` row, ordered by `(createdAt, id)` (`:19-31`) | 1, 2, ... independent |
| `comms` (`COMMS_AUDIT_CHAIN`, `src/comms/comms-audit.ts:6`) | `CommsAuditChain.seal` (`:43-47`) | only `AuditLog` rows with `action` starting `comms.` (`:23`) | 1, 2, ... independent |

### 2.2 Writer 1 — `AuditIntegrityService` (chain `kiorly`)

- Store: `PrismaAuditStore` over `PrismaService`: `checkpoints` `auditChainCheckpoint.findMany({ where: { orgId } })` (`:17`), `latestCheckpoint` `findFirst({ where: { orgId }, orderBy: { seq: 'desc' } })` (`:18`), `insertCheckpoint` `auditChainCheckpoint.create` catching `P2002` → `CONFLICT` (`:32-35`).
- `seal(actor, marginMs = 60_000, now?)` calls `sealAudit(store, 'kiorly', { marginMs, now })` (`:43-44`); **then**, only if sealed, separately inserts an `AuditLog` row `{ actor, action: 'audit.seal', resource: 'AuditChainCheckpoint', resourceId: String(seq), metadata: { rows, upTo } }` (`:45`). No transaction spans the two inserts today.
- `verify(now?)` → `verifyAudit(store, 'kiorly', now)` (`:48`). Returns `{ ok, checkpoints, sealedRows, unsealedRows, failures, lastSealedAt, verifiedAt }`.
- Trigger today: only `POST /api/v1/admin/audit-integrity/seal` (`@Roles('super_admin')`, `src/ops/audit-integrity.controller.ts:29-31`). No scheduled whole-log seal was found in the reviewed revisions (`git grep 'integrity.seal'`, non-test: only that controller). The read route is `GET /api/v1/admin/audit-integrity/verify` (`@Roles('ops_admin','super_admin')`, `:33-35`). Owner `ops.module.ts` registers the controller (`:66`), provider (`:88`) and export (`:138`); the Marketplace `apps/api/src/app.module.ts:25,93` imports `OpsModule`.

### 2.3 Writer 2 — `CommsAuditChain` (chain `comms`)

- `CommsAdminService.auditChain` lazily constructs `new CommsAuditChain(this.prisma)` (`src/comms/comms-admin.service.ts:27-29`).
- `CommsAuditStore` has the same three checkpoint expressions at `src/comms/comms-audit.ts:18,19,34`; `rows` filters `action: { startsWith: 'comms.' }` (`:23`). `seal(actor, marginMs = 60_000, now?)` calls `sealAudit(store, 'comms', ...)` and then separately inserts an `AuditLog` row `{ action: 'comms.audit_seal', resource: 'AuditChainCheckpoint', resourceId: 'comms:' + seq, metadata: { rows, upTo } }` (`:44-45`). `verify` → `verifyAudit(store, 'comms')` (`:48`).
- Note the comms seal row itself has action `comms.audit_seal`, which starts with `comms.` and is therefore hashed into the **next** segment of the comms chain (and into the whole-log chain like every row).
- Triggers today: `POST /api/v1/admin/comms/audit/seal` (`@Roles('super_admin')`) and `GET /api/v1/admin/comms/audit/verify` (`@Roles('ops_admin','super_admin')`) in `src/comms/comms-admin.controller.ts:48-50`; **and the hourly timer path** `CommsService.onModuleInit` registers a 30 s interval when `JOBS_ENABLED` is true (`src/comms/comms.service.ts:75`; default `true` at `src/common/config.ts:177`), `tick(now)` (`:118`) calls `this.admin.auditChain.seal('system:comms').catch(warn)` once per hour (`:127`). That is a best-effort seal call inside the sending service; it runs in whichever process mounts `CommsModule` with jobs enabled (the Marketplace today).

### 2.4 Reads, verify callers and adjacent code

| # | Site | Op | Chain | Reached from today |
|---|---|---|---|---|
| 1 | `src/ops/audit-integrity.service.ts:17` | `auditChainCheckpoint.findMany` | kiorly | verify |
| 2 | `src/ops/audit-integrity.service.ts:18` | `findFirst` (latest) | kiorly | seal, verify |
| 3 | `src/ops/audit-integrity.service.ts:33` | `auditChainCheckpoint.create` | kiorly | POST `admin/audit-integrity/seal` |
| 4 | `src/ops/audit-integrity.service.ts:45` | `auditLog.create` action `audit.seal` | whole log | the seal action |
| 5 | `src/comms/comms-audit.ts:18` | `findMany` | comms | verify |
| 6 | `src/comms/comms-audit.ts:19` | `findFirst` | comms | seal, verify |
| 7 | `src/comms/comms-audit.ts:34` | `auditChainCheckpoint.create` | comms | POST `admin/comms/audit/seal`; hourly `tick` |
| 8 | `src/comms/comms-audit.ts:45` | `auditLog.create` action `comms.audit_seal` | whole log and comms | the seal action |
| 9 | `src/ops/internal-dashboards.service.ts:415` | `auditChainCheckpoint.findFirst({ orderBy: { seq: 'desc' }, select: { seq, upToAt, rowCount } })` — **no `where`** | mixes `kiorly` and `comms` | `GET /api/v1/admin/internal/dashboards/:key` (key `legal`; controller `src/ops/internal-dashboards.controller.ts:41`; service `dashboard` `:285`, `case 'legal'` `:302`, `legal()` `:410`) |
| 10 | `src/ops/internal-dashboards.service.ts:653` | `this.integrity.verify()` then `auditLog.create` action `internal.audit_seal_verified` (`:654`) | kiorly | `POST /api/v1/admin/internal/legal/seal-verify` (step-up; controller `:81`) |
| 11 | `src/comms/comms.service.ts:75,127` | timer → `CommsAuditChain.seal('system:comms')` with `.catch(warn)` | comms | `CommsService.tick`; Marketplace process today when `JOBS_ENABLED` |

- The card built at `internal-dashboards.service.ts:416` is `{ id: 'auditSeal', figures: [{ key: 'lastSealSeq', value: cp?.seq ?? null }, { key: 'sealedUpTo', value: cp?.upToAt.toISOString().slice(0, 10) ?? null }] }`. Because the query has no `orgId` filter, `lastSealSeq` is the larger of the two chains' latest `seq` and `sealedUpTo` belongs to whichever row won: **finding F-1**.
- `src/ops/control-center-audit-center.ts:16,91` only classifies `AuditLog` rows whose `resource === 'AuditChainCheckpoint'` (the seal rows). It is not a checkpoint-table read; those rows follow the `AuditLog` display path of P12-25.
- Marketplace-own `apps/api/src` has 0 checkpoint delegate calls (`git grep` at `e004775a`); it carries the model, the boundary entries, generated OpenAPI types (`schema.d.ts` lists the five route shapes above) and two integration tests that call the platform services locally: `apps/api/test/audit-integrity.int.spec.ts` (seal/verify/tamper on `kiorly`) and `apps/api/test/comms-extras.int.spec.ts:63-83` (comms chain seal/verify/tamper). Both assume the chain engine and its tables run in the Marketplace test process.

### 2.5 Engine behaviour that matters for the design

- `sealAudit` reads the latest checkpoint for its `orgId` only, computes `cutoff = now() - marginMs`, walks rows strictly after the previous cursor `(upToAt, upToId)` in `(createdAt, id)` order while `at <= cutoff`, builds `{ seq: prev.seq + 1, upToAt: last.at, upToId: last.id, rowCount, chainHash, prevChainHash }` and calls `insertCheckpoint`; a `CONFLICT` retries up to 3 times. `NOTHING_TO_SEAL` when no row is at or before `cutoff`.
- `verifyAudit` reads checkpoints of its `orgId` only, checks `SEQ_GAP` / `CHECKPOINT_CHAIN_BROKEN` / `ROW_COUNT_MISMATCH` / `HASH_MISMATCH` per sealed segment, then counts rows after the last checkpoint as `unsealedRows`. With no checkpoints and an empty table it returns `ok: true, checkpoints: 0, sealedRows: 0, unsealedRows: 0` — indistinguishable from "everything verified".
- There is **no drain gate in the engine**: the only protection against a late, back-dated event is `marginMs`.
- P12-19 stack facts this design builds on (`src/audit-outbox/**` at the tip above): the extension overrides **only** `auditLog.create` / `createMany` and writes `OutboxEvent` in the caller's transaction; owner apply (`applyAuditEvent`) inserts the row with `id` and `createdAt` preserved and maps wire-null metadata to `Prisma.DbNull` (SQL NULL), so the owner row — and its chain canonical row — equals the producer row; `AuditDrain`/`auditPendingBefore` counts non-`SENT` audit events (DEAD included) with an end-of-day cutoff and returns `{ pending, dead, oldest }`; `AuditOutboxOwnerModule` registers only the audit-row apply handler (no chain service).

## 3. Why the chain cannot stay where the writers are today

| # | Problem if the two writers stay in the Marketplace process after P12-19 | Consequence | Label |
|---|---|---|---|
| P1 | The engine reads the Marketplace `AuditLog`; after the switch that table is empty (or absent in the owned-tables-only database) while the owner holds the rows | `seal` would hash nothing (`NOTHING_TO_SEAL`) or fail on a missing table; if it ever sealed locally it would anchor rows nobody verifies; `verify` would return `ok: true, checkpoints: 0` or a table error | CODE-READ + PROPOSAL |
| P2 | `AuditChainCheckpoint` is `PLATFORM`-owned; the Marketplace connection is not its owner | Any `create` from the Marketplace is a cross-owner write or a failure; unique `(orgId, seq)` would collide with the owner's sequence | STATIC + PROPOSAL |
| P3 | The seal's own audit row is written with `prisma.auditLog.create`. On the extended Marketplace client that becomes an outbox event applied later; the checkpoint would be inserted (if it worked) before its anchoring audit row exists | Split-brain ordering; a seal row could arrive after a later checkpoint sealed over its timestamps | CODE-READ + PROPOSAL |
| P4 | A checkpoint computed by the producer over data it does not hold (or via a remote read) can be forged or stale; the owner would have to trust a precomputed hash | Destroys the tamper-evidence property the anchor exists for; two chain computers with different views | PROPOSAL |
| P5 | Two chains, independent `seq`, one table; the dashboard query has no `orgId` filter | The card can show the comms chain's sequence as the whole-log seal (finding F-1) | STATIC |
| P6 | `comms.service.ts:127` calls the seal with `.catch(warn)` inside the 30 s tick timer | A failed seal is silent and best-effort; on the Marketplace it would fail every hour after the switch and only log a warning | CODE-READ |

## 4. Decision (PROPOSAL, class A)

### 4.1 Ownership after the switch

| Activity | Owner (audit kernel process) | Marketplace process | Notes |
|---|---|---|---|
| Append rows to `AuditLog` | **Yes**: `applyAuditEvent` from `xdb.audit.recorded.v1`, plus its own seal rows | Producer of events only (extended `auditLog.create` → `OutboxEvent` in the same business transaction) | P12-19; actor profile; owner keeps `id`, `createdAt`, `metadata` exactly |
| Compute the chain / seal | **Yes, exclusively**: `AuditIntegrityService` (`kiorly`) and `CommsAuditChain` (`comms`) instantiated in the owner composition with the owner Prisma client | No instantiation, no call | Both chains read the owner's own `AuditLog` in the same database |
| Insert `AuditChainCheckpoint` | **Yes, exclusively**: one owner transaction per seal with its seal audit row | **0** writes (static guard + DB privilege + runtime check) | Acceptance item |
| Verify | **Yes**: `verify` over owner rows + checkpoints | Calls owner route (S5) | `GET /api/v1/admin/audit-integrity/verify`, `GET /api/v1/admin/comms/audit/verify`, `POST /api/v1/admin/internal/legal/seal-verify` |
| Trigger seal | Owner admin routes; comms hourly timer in the owner's `CommsService` | None | Producer-side timer call removed; no best-effort `.catch` around a seal at the owner |
| Chart the seal card | Owner read op returns one chain's latest checkpoint | Dashboard calls the op | `legal` dashboard `auditSeal` section |

The audit kernel is the owner named by the W5 plan and the P12-19 plan. Its application/repository location is UNVERIFIED there and here; what P12-30 fixes is the **responsibility and placement**: the chain services live in the same package as today (`backend-components`: `src/ops/audit-integrity.service.ts`, `src/comms/comms-audit.ts`, plus a new owner-side seal/transaction wrapper), and they are bound only in the owner composition that already imports `AuditOutboxOwnerModule.forRoot({ ownerDb })` with the plain owner `PrismaService`.

### 4.2 How the checkpoint is written: "S6 single owner write" options

| Option | Mechanism | Verdict |
|---|---|---|
| **A. Owner-resident chain engine (recommended)** | The owner process runs both seal services on its own database: compute the next checkpoint from owner `AuditLog`, then in **one owner transaction** insert the checkpoint and its `audit.seal` / `comms.audit_seal` row. Verify and routes are owner-side. No checkpoint value crosses the process boundary. This is the "single owner write" of the task row, in the same single-writer sense S6 gives `AuditLog`: only the owner applies the state change | **Adopt** |
| B. Producer-computed checkpoint as an outbox event applied by the owner | Extend the outbox contract with a checkpoint event; a producer computes `{seq, upToAt, upToId, rowCount, chainHash, prevChainHash}` and the owner inserts it | **Reject**: violates P3, P4; after cutover the producer has no rows to hash (P1). Even if the event carried a hash, the owner would be trusting the producer's view of the owner's log |
| C. Replicate `AuditLog` rows back to the Marketplace so the seal can run there | Second copy of the audit history on the producer database | **Reject**: contradicts P12-19's single `AuditLog` writer and the owned-tables target; duplicates sensitive audit data and creates two chains to keep aligned |
| D. Owner computes on a remote seal request | Same as A, except an authorised caller asks the owner to seal (the owner still computes and writes) | Allowed variant of A; not needed once the admin routes and the comms timer are owner-side. If a remote trigger is kept, the only thing on the wire is an idempotent "seal requested" command, never a checkpoint |

No new event type is proposed. The existing event stays `xdb.audit.recorded.v1` with the actor profile; the extension stays `auditLog`-only; the owner's own client is **not** extended (otherwise the owner's seal rows would be turned into outbox events addressed to itself). A test asserts the owner composition uses the plain client.

### 4.3 Target write path

```
Marketplace process (producer)                  Audit kernel / owner process (owner database)
  business code -> auditLog.create (extended)     registerAuditOwner -> applyAuditEvent(tx)
    same tx: OutboxEvent xdb.audit.recorded.v1      -> AuditLog (actor shape, same id/createdAt/metadata)
    actor profile, no AuditLog write                       ^
        |  relay (existing outbox, retry, replay) ---------+ (only AuditLog append)
                                                           |
                                                 AuditIntegrityService (chain 'kiorly')   \
                                                 CommsAuditChain       (chain 'comms')    > one table
                                                   seal(): drain gate -> cutoff -> one owner tx:
                                                     insert AuditChainCheckpoint(orgId, seq+1, ...)
                                                     insert AuditLog (audit.seal | comms.audit_seal)
  GET  /admin/audit-integrity/verify  -- edge --> AuditIntegrityService.verify()  (owner rows + checkpoints)
  POST /admin/audit-integrity/seal    -- edge --> AuditIntegrityService.seal()
  GET  /admin/comms/audit/verify      -- edge --> CommsAuditChain.verify()
  POST /admin/comms/audit/seal        -- edge --> CommsAuditChain.seal()
  POST /admin/internal/legal/seal-verify -- edge -> owner verify + internal.audit_seal_verified row
  GET  /admin/internal/dashboards/:key (legal card) --> owner read op auditChain.latest('kiorly')
  X  no auditChainCheckpoint.*, no seal, no chain computation on the Marketplace side after the switch
```

### 4.4 Owner seal algorithm (one chain per call)

Inputs: `chain` (`'kiorly'` or `'comms'`), `actor` (the admin user id, or `system:comms`), `marginMs` (unchanged default 60 000), `now`.

1. **Drain gate (every producer, fail closed).** Ask every registered audit producer for its current non-`SENT` audit-event state `{ pending, dead, oldest }` (same predicate as `auditPendingBefore`, **without** an end-of-day bound; add an unbounded `auditDrainState` next to it). If any producer errors, times out, is not registered, or returns an unusable result → return `PENDING_DRAIN` / `DRAIN_UNAVAILABLE` and write **no** checkpoint. `pending > 0` with no usable `oldest` → no checkpoint. `dead > 0` is included in `pending` and reported; it caps the cutoff at its `createdAt` like any unresolved event.
2. **Cutoff.** `cutoff = now - marginMs`. If some event is pending or dead with oldest `O`: `cutoff = min(cutoff, O - 1 ms)`. Rationale: the engine seals rows with `at <= cutoff`, and two rows can share a millisecond; stopping strictly before `O` guarantees the checkpoint cursor is before every not-yet-applied row in `(createdAt, id)` order. (This is a one-millisecond tightening of "upTo = min(now - margin, oldest pending or dead createdAt)"; without it a pending row at exactly `upToAt` with a larger id could land inside the sealed range. Flagged for coordinator confirmation; class A.)
3. **Seal the segment inside the owner transaction.** Open an interactive transaction on the owner client and take a transaction-scoped advisory lock for the chain (`pg_advisory_xact_lock` on a key derived from `'kiorly.audit_chain:' || chain`). Build the chain's `AuditStore` over that transaction client; call `auditChain.sealAudit(store, chain, { marginMs, now: () => new Date(cutoff.getTime() + marginMs) })` so that the engine's own `now() - marginMs` equals `cutoff` (equivalently an additive `cutoff` option; the engine's hash and checkpoint logic stay unchanged). It reads the latest checkpoint for this `orgId`, walks owner rows after the cursor up to `cutoff`, and builds the next checkpoint.
4. **Checkpoint insert must not poison the transaction.** Replace the plain `create` + caught `P2002` in the transactional path with `INSERT ... ON CONFLICT ("orgId","seq") DO NOTHING` (rowcount → `'CREATED' | 'CONFLICT'`), or let a unique violation abort the whole transaction and retry it from step 1. In PostgreSQL a unique violation aborts the transaction even if the client catches the error, so the current catch-and-retry loop must not run inside one transaction unchanged. The advisory lock makes a conflict unexpected; the unique index remains the backstop.
5. **Seal audit row in the same transaction.** If `sealed`, insert the same `AuditLog` row as today (`audit.seal` with `resourceId: String(seq)`; `comms.audit_seal` with `resourceId: 'comms:' + seq`; metadata `{ rows, upTo }`, actor as passed), with `createdAt` from the database `now()`. With the default 60 s margin this is after `upToAt`, so it belongs to the next unsealed segment of the whole-log chain (and, for `comms.audit_seal`, the next comms segment too). Both inserts commit together; any failure rolls both back. There is no `audit.seal` row without its checkpoint and no checkpoint without its seal row.
6. Commit and return `{ sealed, seq, rows, upTo, chain }` (shape compatible with today's `AuditSealResultDto` plus optional `chain`). `NOTHING_TO_SEAL` and `CONFLICT` remain possible results; `PENDING_DRAIN` is new and additive.

At the owner the seal failure is never swallowed: the admin route returns the error; the comms timer boundary logs and increments an alert/metric (a timer callback needs a catch to avoid an unhandled rejection, but it must surface the failure, unlike `comms.service.ts:127`'s warn-only path). A failed or held seal delays an anchor; it does not drop any audit row.

**Late-event invariant.** A row that reaches the owner with `createdAt` inside an already sealed range is exactly what `verify` reports as tampering. The gate prevents the known cases: any pending/dead event in any producer outbox holds the cutoff, and an unreachable producer blocks sealing entirely. It relies on (a) every process that appends audit rows doing so through `auditLog.create/createMany` on the extended client or the counted outbox paths (the P12-26 functions write `OutboxEvent` and are counted), and (b) `SENT` meaning the owner apply committed (verified by P12-20). A transaction open longer than `marginMs` remains the pre-existing residual risk of the margin. Producers must not bypass the outbox; the guard in section 4.7 covers the known static paths.

**Two chains, concurrent seals.** Each seal locks its own chain key; `kiorly` and `comms` may seal concurrently and their transactions are independent. The whole-log chain includes every row committed before its snapshot (including comms rows and comms seal rows); the comms chain includes only `comms.*` rows. Neither chain's `seq` constrains the other; `(orgId, seq)` is the only uniqueness.

### 4.5 Verify and the admin routes (S5)

| Route | Auth as read today | After switch |
|---|---|---|
| `GET /api/v1/admin/audit-integrity/verify` | `ops_admin`, `super_admin` | Owner-only handler over owner rows/checkpoints; T-A8 probe `admin-audit-integrity-verify` hits it and gets 200 `{ ok: true, checkpoints >= 1, failures: [] }` after a seal |
| `POST /api/v1/admin/audit-integrity/seal` | `super_admin` | Owner-only handler → `AuditIntegrityService.seal(u.sub)` |
| `GET /api/v1/admin/comms/audit/verify` | `ops_admin`, `super_admin` | Owner-only handler → `CommsAuditChain.verify()` |
| `POST /api/v1/admin/comms/audit/seal` | `super_admin` | Owner-only handler → `CommsAuditChain.seal(u.sub)` |
| `POST /api/v1/admin/internal/legal/seal-verify` | super-admin roles + step-up | Owner-only handler: verify + `internal.audit_seal_verified` row written directly by the owner (same audit row as today) |
| `GET /api/v1/admin/internal/dashboards/:key` (`legal`) | unchanged | Stays on the Marketplace; only the `auditSeal` card's data comes from the owner read op (4.6) |

The Marketplace composition keeps `OpsModule` for its other routes (P12-31 shows the dashboards stay) but must not expose the chain handlers: lift the two chain controllers (or their routes) into an owner-only admin slice with the same paths, guards and DTO shapes, and add the exact-path owner routing rules (the P12-08 edge work applies). `CommsModule` moves to the owner under P12-02; its two audit routes go with it. No role or step-up gate changes.

`verify` at the owner reads its own database in one process (no replica, no stale read). Response: unchanged fields plus an additive `pendingDrain` object `{ pending, dead, oldest }` (or `null` when drain is clean and everything up to `now - margin` is sealed). `ok` remains "no failure in the sealed segments". An unsealed tail with drain pending is reported as `unsealedRows > 0` and `pendingDrain` — never as a `failures` entry and never as "verified". A forged row inside a sealed range still produces `failures` and `ok: false` (the P12-20 seeded-forgery check keeps this honest).

### 4.6 Dashboard read (owner op, P12-30 owns it)

P12-31's design explicitly leaves `internal-dashboards.service.ts:415` to P12-30. The `auditSeal` card needs one narrow owner read op on the audit owner surface (same owner audit port family as the P12-25 `AuditReadPort`, or a sibling `AuditChainReadPort`):

`auditChain.latest({ chain: 'kiorly' }) -> { orgId: 'kiorly', seq, upToAt, rowCount } | null`

- Scoped to `AUDIT_ORG` (`'kiorly'`) — the card is the whole-log audit seal. The comms chain has its own verify page/route and is not what `lastSealSeq` means. This fixes F-1: on a fixture where the comms chain's latest `seq` is larger than the whole-log chain's, the old query shows the comms row; the new op must show the `kiorly` row.
- `null` only when the owner is reachable and chain `kiorly` has no checkpoint yet (current `cp?.seq ?? null` semantics for an empty log). Owner down/timeout/5xx → typed unavailable error (e.g., `AUDIT_OWNER_UNAVAILABLE`); `legal()` renders the `auditSeal` section as unavailable (a `state` on the section, as the dashboard already does for `not_built`), **never** `lastSealSeq: null`, `0`, or an empty figures list that looks like "never sealed". The rest of the legal dashboard is unaffected.
- Fixture parity: before/after values equal on the same owner checkpoint set when the `kiorly` chain wins; the mismatch fixture is the regression test for F-1.

### 4.7 Marketplace-side changes and guard

1. Remove the seal from the producer path: `CommsService.tick`'s hourly `auditChain.seal(...).catch(...)` moves to the owner scheduler (owner-side `CommsService` after P12-02, or an owner timer calling `CommsAuditChain.seal('system:comms')` hourly). On the Marketplace the call must be gone or compiled out; the timer stays for the owner only. `JOBS_ENABLED` default true means it runs on any process that mounts `CommsModule`, so the module placement decides it.
2. `AuditIntegrityService` and `CommsAuditChain` are provided/instantiated only in the owner composition. The Marketplace's `OpsModule` slice must not provide `AuditIntegrityService` for chain use (or the chain methods must be owner-bound services, not the same injectable that uses the local `PrismaService`).
3. Owner-only chain admin slice + exact owner routing for the routes in 4.5; dashboard card via the owner op in 4.6; marketplace tests that instantiate the chain services locally (`audit-integrity.int.spec.ts`, the comms chain test in `comms-extras.int.spec.ts`) move to the owner/kernel test suite and are not deleted or skipped.
4. **Static guard** (new, modeled on `scanAuditGuard`): fail the Marketplace build if Marketplace-mounted source contains `auditChainCheckpoint.(create|createMany|upsert|update|updateMany|delete|deleteMany)` or raw `INSERT|UPDATE|DELETE` on `"AuditChainCheckpoint"` outside migrations/tests, or calls `AuditIntegrityService.seal` / `CommsAuditChain.seal` in a producer root. The guard is exported from the shared package so owner and Marketplace use one rule.
5. **DB privilege proof**: the Marketplace connection role has no `INSERT/UPDATE/DELETE` on `AuditChainCheckpoint` (in the owned-tables-only target the table is absent); the owner role is the only writer. Acceptance also records a runtime counter (0 rows inserted/updated with the Marketplace connection during the 3 runs).
6. Comments/docs: fix the stale "one log" comment on the model and note the two chain labels (`kiorly`, `comms`) next to `AUDIT_ORG` / `COMMS_AUDIT_CHAIN`; no schema change.

## 5. Backfill, cutover and rollback (PROPOSAL)

1. Order follows P12-19: actor-profile stack merged and pinned; copy existing `AuditLog` rows to the owner (P12-19 G, same `id`/`createdAt`); any in-place `AuditLog` rewrite migration runs on the owner after the copy; then the checkpoint backfill.
2. **Checkpoint copy**: copy every existing `AuditChainCheckpoint` row for both `orgId` values to the owner verbatim — same `id`, `orgId`, `seq`, `upToAt`, `upToId`, `rowCount`, `chainHash`, `prevChainHash`, `createdAt`. Counts per `orgId` equal the source; `kiorly` and `comms` are copied and verified separately. The copy is idempotent on `(orgId, seq)` / `id`. Source sealing is quiesced (no Marketplace timer, no admin seal) during the copy so no row is missed or added; the copy happens before any owner-side seal.
3. Verify at the owner on the copied state before switching: `verify` for both chains must return `ok: true`, `failures: []`, `checkpoints` equal to the copied count, and the expected `sealedRows`. A missing/extra checkpoint or a failure blocks the switch.
4. Switch the triggers: owner seal takes over and resumes at `max(seq) + 1` per chain; the Marketplace seal path and timer are gone. The first new checkpoint is sealed only when the drain gate passes; the copied `kiorly` chain continues at its `seq + 1` (no re-sealing from 1).
5. **No deletion**: the old Marketplace copies of `AuditLog` and `AuditChainCheckpoint` stay until a separate F/G retention decision (same as the P12-25 F-1 and P12-19 R2 rows). Dropping the old table or purging old checkpoints is not part of P12-30.
6. **Rollback**: before the switch (mode off) revert the wiring; nothing active changed. After the switch, do not resume producer sealing or delete rows: the owner is the chain of record; P12-19 section 10's mode-`off` path governs audit writes (rows written locally during an off window are copied to the owner, same ids/times, before re-activation) and the owner chain continues from its copied checkpoints. A rollback that would let the producer seal again requires re-copying to avoid two divergent chains and is a coordinator decision.

## 6. Acceptance and test plan (PROPOSAL; measurements to be taken at implementation, none claimed here)

Task-row acceptance mapped to tests:

| Acceptance | Test (owner kernel + owner database, private; actor profile) | Threshold |
|---|---|---|
| A1. Chain check after replay: 0 breaks over N >= 1000 injected writes | Extend the P12-20 kill/restart/replay test: N >= 1000 audit-bearing writes (8 concurrent workers, a mix that includes `comms.*` actions so both chains have rows; owner `SIGKILL` at about 60 %, restart, relay replay). Assert owner `AuditLog` count = expected, duplicates 0. Then drain gate passes, seal both chains (`kiorly`, `comms`) at the owner, then `verify` both: `failures.length === 0`, `ok: true`, `sealedRows` equals the injected rows at or before the cutoff for `kiorly` and the injected `comms.*` rows for `comms`; the seal rows themselves are in the unsealed tail until the next seal. A second seal includes them. Also assert a seeded back-dated forgery inside a sealed range still fails verify (3 of 3) | 0 breaks; 3 of 3 runs |
| A2. `AuditChainCheckpoint` missing in 0 of 3 runs | After the seal, the owner serves `GET /api/v1/admin/audit-integrity/verify` with an `ops_admin` synthetic token: 200, `ok: true`, `checkpoints >= 1`; T-A8 per-role profile no longer lists `AuditChainCheckpoint` as missing; `AuditChainCheckpoint` table exists at the owner with both chains' rows in 3 of 3 runs | 0 of 3 missing, 0 of 3 5xx |
| A3. Checkpoint writes from the Marketplace connection: 0 | Static guard over Marketplace-mounted source (0 hits); DB privilege check (Marketplace role has no INSERT/UPDATE/DELETE on the table, or the table is absent in the owned-tables-only database); runtime insert counter during the 3 runs from the Marketplace connection = 0 | 0, 3 of 3 |
| A4. Single owner write / atomic seal | Fault injection: fail the seal audit row insert → checkpoint absent (both roll back); fail the checkpoint insert → no seal row, error surfaced; concurrent seals on one chain (two owners/instances) → `(orgId, seq)` unique, no gap, verify ok; concurrent `kiorly` + `comms` seals both succeed independently; `audit.seal` and `comms.audit_seal` rows exist only with their checkpoint | 100 % |
| A5. Drain gate and margin | With 10 pending events (and separately 1 DEAD) the seal never passes the oldest pending row: cutoff is clamped and only rows strictly before it are sealed (`NOTHING_TO_SEAL` when none); verify reports `unsealedRows > 0` and `pendingDrain`, `failures: []`. With an unparseable oldest value, a drain query error or an unreachable producer no checkpoint is created (`PENDING_DRAIN` / `DRAIN_UNAVAILABLE`). After delivery/replay, seal advances and verify has 0 failures; a pending event at the same millisecond as the last candidate row is held (cutoff strictly before it) | 100 % of cases |
| A6. Actor-profile chain parity | Recompute the chain with the real `@kiorly/engines` 1.2.0 over the owner's actor rows after outbox apply (in-order, shuffled, duplicated, replay); compare head hash and row count against a direct-insert oracle of the same rows incl. wire-null metadata; both chains; `kiorly` includes non-comms rows, `comms` excludes them | 0 differences |
| A7. Routes and auth parity | `GET admin/audit-integrity/verify` (ops_admin 200, anonymous 401/403, super_admin 200), `POST admin/audit-integrity/seal` (super_admin 200, ops_admin 403), comms verify/seal same gate, `POST admin/internal/legal/seal-verify` step-up + super-admin; response DTO superset of today (no removed field); T-A8 probe passes through the edge to the owner | 0 differences on status classes; 0 of 5 routes 5xx on the healthy owner |
| A8. Dashboard card | Owner read op scoped to `kiorly`: fixture with `kiorly` seq 4 and `comms` seq 9 → card shows 4 and the `kiorly` upToAt; reachable + no checkpoint → `null` values (never sealed); owner down/timeout → explicit unavailable state, not null/0/5xx rendered as empty; other dashboard sections unchanged | 0 differences on the same chain; F-1 fixture fixed |
| A9. Backfill continuity | Copy AuditLog + both chains' checkpoints to a scratch owner; verify ok before first seal; after first owner seal seq continues at source max + 1; row counts equal source per `orgId`; tamper before copy still detected by verify at owner | 0 breaks; 0 missing; 0 extra |
| A10. No dropped seal | A failing seal at the owner surfaces (route error or timer alert counter), never warn-only; retry seals; no audit row or checkpoint is deleted by the seal path | 0 swallowed |

Review: risk 4 → author plus two distinct reviewers, at least one from another model family, plus the audit checklist of `SPECIALIST_REVIEW_POLICY.md`; review records bound to the head SHA; author does not review own PR. Existing tests to move, not delete: Marketplace `audit-integrity.int.spec.ts` and the comms chain test (`comms-extras.int.spec.ts:63-83`).

## 7. PR split for the implementation (ESTIMATE; P12-30 itself is this docs PR)

The row is size M; the work fits mostly inside the existing P12-19 stack (its PR B owner module and PR E seal coupling), with one Marketplace change and one evidence extension:

| PR (proposed) | Repo | Content | Depends |
|---|---|---|---|
| P12-30-DOC | Clinic | this design note + mailbox ANSWER + claim row (done) | none |
| P12-30-A — owner chain services | backend-components (additive minor) | owner-side chain module: transactional seal wrapper for both chains with drain-gated cutoff, advisory lock, `ON CONFLICT DO NOTHING` insert, seal row in the same transaction; owner read op `auditChain.latest`; additive `pendingDrain` in verify; unbounded `auditDrainState`; static guard rule; unit + real-DB tests A4 to A8, A10 | P12-19 stack merged/pinned (PR A/B); P12-02 for the comms owner placement |
| P12-30-B — owner wiring and routes | owner app (repo UNVERIFIED) + backend-components owner module | bind the chain services to the plain owner client; register chain admin slice for the four audit-integrity/comms audit routes and `legal/seal-verify`; owner schedule for the comms hourly seal; producer drain registry/port; no producer client extended on the owner | P12-30-A |
| P12-30-C — Marketplace producer cleanup and S5 routing | Marketplace | remove the producer seal trigger from `CommsService.tick`/composer; exclude the chain handlers from Marketplace; exact owner route rules; dashboard `auditSeal` card calls the owner op with unavailable handling; tests moved to owner suite; guard in CI | P12-30-A, B; P12-02; P12-08 edge work |
| P12-30-D — checkpoint backfill | cutover job (P12-19 G) | copy existing checkpoints for both chains with counts; verify before switch; no deletion | P12-19 actor profile + copy; P12-30-B, C |
| P12-30-E — evidence (P12-20 extension) | harness/report | 3-run kill/restart/replay with both chains sealed after replay; A1 to A3 measurements; report | P12-30-B, C, D |

## 8. Risks and what would be class F or G

| # | Risk | Mitigation / class |
|---|---|---|
| R1 | A droppable checkpoint or seal write (today `comms.service.ts:127` swallows; a timer catch could hide failure) | Remove from producer; at the owner surface errors/alert; **any droppable audit write stays F or G** and is not designed here; this design only removes an existing swallow path |
| R2 | Retention/deletion: old Marketplace checkpoint rows or audit rows dropped after copy | Copy is additive; no purge or drop in P12-30; old copies kept until a separate F/G decision |
| R3 | Late event after a seal → verify false tampering | Drain gate across every registered producer, fail closed; strict cutoff `< oldest pending`; `SENT` means applied; producer bypass and transaction longer than `marginMs` remain the reasons verify must keep detecting back-dated inserts |
| R4 | A DEAD/stuck event holds sealing beyond its `createdAt` indefinitely | Intended fail-safe (alert on oldest pending age, never drop); rows safely before it may still seal; class A ops rule from W834 F-5; no retention change |
| R5 | Dashboard shows the wrong chain (F-1, existing) | Owner op pinned to `kiorly`; mismatch fixture; explicit unavailable state when owner down |
| R6 | Owner composition accidentally uses the extended (producer) client → seal rows become self-addressed events, or a producer accidentally writes checkpoints | Owner module binds the plain owner client; boot test asserts it; static guard; DB privileges; acceptance A3 |
| R7 | Backfill gap / sealing during copy → a chain that verifies but omits rows | Quiesce source sealing; copy both chains and AuditLog consistently; count + verify at owner before switch; first seal resumes at max seq + 1 (A9) |
| R8 | Two chains collapse or collide (e.g., someone keeps the "one log" comment and drops `comms`) | Chain ids are explicit constants; both chains tested (A1, A6); unique key `(orgId, seq)` |
| R9 | Route/edge drift: some caller reaches the Marketplace local handler | Owner-only handler slice + exact-path rules + probe (A7) + guard |
| R10 | Actor-profile vs tenant-profile drift; `metadata` null semantics change hash input | Owner apply keeps `id`/`createdAt`/`metadata` exactly; W856 maps wire-null to SQL NULL; chain canonical row uses `metadata ?? null`; parity oracle test (A6); tenant profile not used by the Marketplace |
| R11 | Seal held forever by an unreachable producer (availability) | Fail closed is deliberate; alert `DRAIN_UNAVAILABLE`; ops runbook; sealing resumes when the producer is reachable and drained. This is a new coupling the plan already names (P12-19 R9) |

Class F/G triggers (not taken here): any audit row or checkpoint that may be dropped, expired, skipped, or written best-effort; any change to which rows a chain covers or to retention/deletion of `AuditLog`/`AuditChainCheckpoint`; any new audit-row field; any change to the seal margin or hash algorithm treated as an audit-policy change is flagged for the coordinator/audit reviewer rather than done silently.

## 9. Not claimed / UNVERIFIED

- Nothing executed: no database, no seal, no replay, no route probe. All counts are static reads at the revisions in the header; the audit-outbox stack is local only and its checks remain those reported by its authors.
- The owner application's repository and composition root are UNVERIFIED (as in P12-19); the owner database's current content (whether it already holds `AuditChainCheckpoint` rows for both chains, and whether the old rows live in the Marketplace database at cutover) was not read.
- Whether any deployment runs a scheduled whole-log seal outside the reviewed source: none found statically; the only whole-log trigger is the super-admin route.
- Edge/route configuration mechanics are P12-08/P12-31 territory; the exact port/op name for `auditChain.latest` and the owner read port placement are proposals, to align with P12-25's `AuditReadPort` and P12-31's `ops-platform-read` port decision.
- The 1 ms tightening of the drain cutoff and the `pendingDrain`/`available` additions are proposals for the coordinator and audit reviewer; they do not change the hash, the chains or retention.
- Marketplace `libs.lock.json` pins backend-components `449d049` (0.37.1), older than `origin/main` `e94f165` (0.41.0); line numbers of the chain files are identical at both for the files cited (diff empty for `src/ops/audit-integrity.service.ts`, `src/comms/comms-audit.ts`, `src/ops/internal-dashboards.service.ts`, `src/comms/comms.service.ts`).
- No AH-C2 criterion is MET; T-A8 stays NOT MET. No code, flag, gate, deploy or migration was changed by this note.

## 10. References (read-only)

- `_docs/separation/AH_C2_PHASE_B_12_RELATIONS_TASKS_2026-12-27.md` (rows P12-18 to P12-20, P12-25, P12-26, P12-30, P12-31; sections 4, 5)
- `_docs/separation/AH_C2_P12_18_AUDITLOG_OUTBOX_SPIKE_2026-12-27.md`
- `_docs/separation/AH_C2_P12_19_AUDITLOG_IMPLEMENTATION_PLAN_2026-12-27.md`
- `_docs/separation/AH_C2_P12_19_AUDITLOG_CALLER_REPO_RESOLUTION_2026-12-27.md`
- `_docs/separation/AH_C2_P12_19_C0_C1_MARKETPLACE_INVENTORY_2026-12-27.md`
- `_docs/separation/AH_C2_T_A8_14_NEW_RELATIONS_MAPPING_2026-12-27.md` (row 1, addendum to P12-18 to P12-20)
- `_docs/separation/AH_C2_P12_31_PROVIDER_HEALTH_INBOUND_INBOX_DESIGN_2026-12-27.md` (section 1 item 3 and D2: line 415 belongs to P12-30)
- backend-components `src/ops/audit-integrity.service.ts`, `src/ops/audit-integrity.controller.ts`, `src/ops/internal-dashboards.service.ts`, `src/ops/internal-dashboards.controller.ts`, `src/ops/ops.module.ts`, `src/comms/comms-audit.ts`, `src/comms/comms-admin.service.ts`, `src/comms/comms-admin.controller.ts`, `src/comms/comms.service.ts`, `src/common/config.ts`; stack files `src/audit-outbox/**`, `docs/AUDIT_OUTBOX.md`
- Marketplace `apps/api/prisma/schema.prisma`, `apps/api/prisma/migrations/20270502093000_audit_chain_checkpoint/migration.sql`, `apps/api/boundaries/*.json`, `apps/api/test/audit-integrity.int.spec.ts`, `apps/api/test/comms-extras.int.spec.ts`, `libs.lock.json`
- `@kiorly/engines` 1.2.0 `dist/audit-chain.js`
