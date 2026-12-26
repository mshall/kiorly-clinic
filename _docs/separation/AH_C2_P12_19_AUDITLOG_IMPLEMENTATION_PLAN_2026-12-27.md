# AH-C2 P12-19: AuditLog outbox implementation plan (W804, 27 Dec 2026)

Status: **PLAN (docs only, design only).** No runtime code changed, nothing built, merged, flagged or deployed. No secret, no PHI, no real data. Public-safe.
Task: row P12-19 of `AH_C2_PHASE_B_12_RELATIONS_TASKS_2026-12-27.md` (S6, risk 4, size L, 2 reviewers plus the audit checklist), with P12-20 (chain test) planned together. Input: `AH_C2_P12_18_AUDITLOG_OUTBOX_SPIKE_2026-12-27.md` (W796).
Labels: CODE-READ (Clinic `origin/main` `d6930c7c4`; backend-components `main` and marketplace `main` read read-only on GitHub), PROPOSAL, UNVERIFIED. Nothing here marks an AH-C2 criterion MET. Nothing was run (machine load; static reading only).

## 1. Decisions this plan does not take (class F or G)

| Item | Class | Why it is not decided here |
|---|---|---|
| Any audit write that may be dropped, made best effort, or left to expire (including an outbox row that reaches `DEAD`) | F or G | Audit is risk 4. The plan makes every audit write non-droppable (section 4.4) and flags the points where the existing relay would otherwise drop one |
| Any change of audit retention: purge of sent outbox rows that carry the full audit payload, deleting the Marketplace copy of history after backfill, `sales-demo-reset` deleting owner rows | F or G | The plan keeps retention unchanged and lists each place that touches it (R1 to R3 in section 9) for the coordinator |
| Who the owner of `AuditLog` is (audit kernel, one database) and the cutover date | coordinator and founder gates | Taken from the Phase B plan (W5 owner: audit kernel); not re-opened |

Evidence ladder for the PR descriptions: BUILT, FIXTURE_TESTED, then DEPLOYED to TEST, then LIVE; four separate statuses (policy section 13). Routine class A to C choices below (names, file layout, test names) are the implementer's.

## 2. What exists today (CODE-READ)

| Fact | Where | Consequence |
|---|---|---|
| backend-components already has the cross-database event primitives: `CrossDbEvents.publish(client, {type "xdb.*", aggregateType, aggregateId, data, sourceDb, targets, dedupeKey})`, `consumeOnce(client, {consumer, eventId, ...}, handler)` (one owner transaction: insert `InboxEvent(consumer, eventId)` with `skipDuplicates`, run handler, mark `PROCESSED`), `subscribe`, `processXdbOutbox` with lease claim | `src/outbox/data-split/cross-db-events.ts` | The spike used `AuditLog.id` as the dedupe key because the Clinic schema has no `InboxEvent`. The backend-components kernel **does** have `InboxEvent` (`tx.inboxEvent`). Use `consumeOnce` (dedupe on the event id) **and** `createMany(skipDuplicates)` on the audit row id (belt and braces); the Clinic schema gap is not a blocker for the Marketplace composition root (UNVERIFIED: that the Marketplace database carries `InboxEvent`; the owner database must) |
| `OutboxService.enqueue(client, {..., dedupeKey})` uses `createMany(skipDuplicates)` so a duplicate key never aborts the caller's transaction | `src/outbox/outbox.service.ts:157` | Use `dedupeKey = "audit:" + auditRow.id` so a retried business transaction cannot double-publish |
| Delivery between databases is in process today (`dispatch` calls `consumeOnce` on `clients.client(db)`); "stage 4 replaces the dispatch with signed HTTP" | `cross-db-events.ts` comment | P12-19 builds on the in-process transport; the HTTP transport swap must not change the event contract (section 4.2) |
| `OutboxService` retries with backoff to `DEAD` after `OUTBOX_MAX_ATTEMPTS = 8`; a handler throw retries | `outbox.service.ts:32` | A `DEAD` audit event is a dropped audit write: class F or G. Section 4.4 |
| backend-components `PrismaService` is a class `extends PrismaClient` with `onModuleInit` (connect) and `onModuleDestroy` (disconnect); `PrismaModule` is `@Global`, provides `PrismaService`, `ZoneReads` and `DataClients` (factory `new DataClients(main)`) | `src/prisma/prisma.service.ts`, `prisma.module.ts` | Same shape as the Clinic one (`apps/api/src/prisma/prisma.service.ts`, `prisma.module.ts`). `DataClients` holds the same instance, so it must also see the extended client |
| Clinic: 752 files import `PrismaService`; one test provides it with `useValue` (`privileged-mfa.interceptor.node.test.ts:658`); 0 non-test `instanceof PrismaService`, 0 `$on(`, 0 `$use(` | grep, `apps/api/src` | Swapping the object behind the token needs no consumer edit (STATIC) |

## 3. Design (PROPOSAL)

```
Marketplace process                                      Owner (audit kernel) process
  business code -> prisma.auditLog.create(...)             subscribe("xdb.audit.recorded.v1", consumer "audit-owner")
     |  (extended client, same tx)                            |
     v                                                        v
  OutboxEvent row (type xdb.audit.recorded.v1,            consumeOnce(owner client, {consumer, eventId})
   dedupeKey audit:<id>, target DB:<owner>,                 -> auditLog.createMany({data:[row], skipDuplicates})
   payload = full row incl. id, createdAt)                  -> chain is recomputed at read time (no stored chain)
     |  relay (existing lease claim, retry)                 -> drain watermark exposed to the digest job
     +-------------------------------------------------->
```

Rules inherited from the spike, restated as acceptance criteria: the owner keeps the caller's `id` and `createdAt`; the hook never catches; Marketplace `AuditLog` is empty after cutover; a baseline day is sealed only after 0 pending events for that day.

## 4. File-by-file change list: backend-components (new minor, additive)

Paths are proposals under `src/audit-outbox/` (new folder) and two additive edits. Names follow the repo's existing `kebab-case.ts` plus `*.unit.spec.ts` / `*.outbox-db.spec.ts` pattern.

| # | File | Change |
|---|---|---|
| B1 | `src/audit-outbox/audit-event.contract.ts` (new) | Types and constants: `AUDIT_RECORDED_EVENT = "xdb.audit.recorded.v1"`, the payload type (every `AuditLog` column: `id, tenantId, actorId, clinicId, action, resource, resourceId, patientId, patientMrn, metadata, createdAt` ISO), `auditDedupeKey(id)`, a version field, and a validator (`parseAuditEvent`) that rejects a payload missing `id`, `tenantId` or `createdAt`. Contract tests pin the shape (a change is a major version) |
| B2 | `src/audit-outbox/audit-row.ts` (new) | `toAuditRow(data)`: fills `id` with a cuid when absent and `createdAt` with `now()` **when absent, otherwise keeps the caller's value**; normalises `undefined` to `null` exactly as the Prisma column defaults do; returns a row-shaped object (so `.id` and `.createdAt` are real for the 5 callers that read `.id`). Pure function, unit-tested against the schema column list (a test fails if a column is added to `AuditLog` and not to the contract) |
| B3 | `src/audit-outbox/with-audit-outbox.ts` (new) | `withAuditOutbox(base, opts)`: `base.$extends({ name: "audit-outbox", model: { auditLog: { create, createMany } } })` using `Prisma.getExtensionContext(this).$parent` to write the `OutboxEvent` in the caller's own transaction client (spike section 4). `create` returns the row; `createMany` writes one event per row and returns `{count}`; `createMany` with `skipDuplicates` honours it by `dedupeKey`. **No try/catch**: any failure rejects the caller. Reads (`findMany`, `count`, `groupBy`, `findFirst`) are not overridden here (section 6). `opts.mode`: `"outbox"` or `"passthrough"` (passthrough returns the base client unchanged, the rollback switch, section 10) |
| B4 | `src/audit-outbox/audit-owner-apply.ts` (new) | `registerAuditOwner(crossDb, ownerClients)`: `crossDb.subscribe({ type: AUDIT_RECORDED_EVENT, consumer: "audit-owner", db: <owner>, handler })`. Handler: `parseAuditEvent`, then `tx.auditLog.createMany({ data: [row], skipDuplicates: true })` (`INSERT .. ON CONFLICT (id) DO NOTHING`). It never assigns `id` or `createdAt`. A poison payload throws (retried, then surfaced, never silently skipped, see 4.4) |
| B5 | `src/audit-outbox/audit-drain-watermark.ts` (new) | `auditPendingBefore(client, endOfDayUtc)`: counts `OutboxEvent` rows of type `AUDIT_RECORDED_EVENT` in status `PENDING`, `FAILED` or `DEAD` with payload `createdAt` up to the end of the day. Returns `{pending, oldest}`. The digest job (section 7) seals day D only when `pending === 0`. Implemented with a raw count on the indexed columns (`status, createdAt`) plus the payload `createdAt` (UNVERIFIED: index use for the JSON field; a generated column or `aggregateId`+`createdAt` is the fallback, measured in P12-20) |
| B6 | `src/audit-outbox/audit-outbox.module.ts` (new) | Nest module with two entry points: `AuditOutboxProducerModule` (nothing but the extension helper, no providers needing the owner database) and `AuditOutboxOwnerModule` (imports `DataSplitModule`, registers B4 on init). The Marketplace imports only the producer side; the owner imports only the owner side, so neither process carries the other's secrets or database client |
| B7 | `src/audit-outbox/audit-guard.ts` and `audit-guard.unit.spec.ts` (new) | A static scan helper plus a test that fails the build when source contains `$transaction([` with `auditLog` inside the array, or a raw `INSERT INTO "AuditLog"` outside migrations and seed. Consumers (Marketplace) run it over their `src`. Exports a function so the check is shared, not copied (shared components rule) |
| B8 | `src/prisma/prisma.module.ts` (edit, additive) | Add `PrismaModule.register({ extend?: (base: PrismaService) => unknown })` as a dynamic alternative; the existing static `PrismaModule` stays byte-compatible. Details and the DI check in section 5 |
| B9 | `src/outbox/outbox.service.ts` (edit, additive, only if section 4.4 option b is chosen) | A per-type `maxAttempts` or "never DEAD" rule for `AUDIT_RECORDED_EVENT`. If not chosen, no edit here. This is the retention-adjacent point: **do not implement before the coordinator classifies it** |
| B10 | `src/index.ts` or the repo's public barrel (edit, additive) | Export B1 to B7 from a new `audit-outbox` entry (same pattern as `outbox-public.ts`: the barrel must not create an import cycle with `OutboxModule`; the existing comment in `cross-db-events.ts` warns about exactly this) |

### 4.1 Write path

`create(args)`: `row = toAuditRow(args.data)` then `crossDb.publish`-equivalent `outbox.enqueue(txClient, {type, aggregateType: "AuditLog", aggregateId: row.tenantId, payload: envelope, target: encodeTargets([owner]), dedupeKey: auditDedupeKey(row.id)})`, then `return row`. The enqueue uses the caller's client (`$parent`), so commit and rollback are shared with the business row (spike E1, 1000 of 1000 consistent).

Per-aggregate order: the outbox orders by `createdAt` and the relay is lease-claimed, but concurrent writers have no total order (spike E2d'). The owner chain is order-independent (recomputed over `(createdAt, id)`), so the acceptance "per-aggregate order kept on 100 percent" is interpreted as: the owner rows of one tenant read back in `(createdAt, id)` order equal the ground truth. State this in the PR; do not claim delivery order.

### 4.2 Owner apply and idempotency by event id

Two independent layers: `consumeOnce` (unique `(consumer, eventId)` in `InboxEvent`) and the audit row's primary key (`ON CONFLICT (id) DO NOTHING`). Either alone is idempotent; both together survive an `InboxEvent` purge. `eventId` is the outbox row id; the audit `id` is the business identity. Redelivery after a crash between apply and "mark sent" hits the inbox row, returns `DUPLICATE`, and the outbox marks the event sent.

### 4.3 Hash-chain continuation

The chain is not stored (spike constraint 1): `audit-integrity.ts` recomputes it over rows ordered by `(createdAt, id)` using the immutable fields, and `AuditChainCheckpoint` holds the day digests. Continuation therefore needs only (a) the id and `createdAt` preserved, (b) the owner to hold the full history, so the cutover includes a **copy** backfill of the existing Marketplace rows to the owner with the same ids and timestamps, run before the hook is switched on and verified by per-tenant head and count (the E3 comparison) before any baseline is sealed. Deleting the Marketplace copy afterwards is a retention action (R2), not part of this plan. `AuditChainCheckpoint` moves with the owner (it is part of W5); its in-place `UPDATE` of old rows in migration `20271231210000_brand_values_kiorly` is the only SQL that rewrites existing rows, and it must run on the owner after the copy, not on both.

### 4.4 Replay and never dropping an audit write

Replay is the outbox's existing `replay(id)` plus a bulk replay for type `AUDIT_RECORDED_EVENT` (new small method in B4, calls `OutboxService.replay`). The risk is the existing 8-attempt `DEAD` rule. Options for the coordinator (class F or G, not decided here):
a) leave the rule: a `DEAD` audit event is a dropped write, so add an alert and a runbook, and the acceptance "events lost 0" is a measured claim only;
b) B9: audit events never become `DEAD` (retry forever with a capped backoff, alert on age);
c) a dead-letter that keeps the row and blocks the day seal (B5 already counts `DEAD` as pending, so a dead event blocks sealing and is never silent).
The plan implements c) because it needs no change to the relay and is visible; a) or b) change what the system may lose and need the classification.

## 5. Marketplace composition-root wiring and the Nest DI check

### 5.1 Wiring (marketplace repo, files UNVERIFIED by name: the Marketplace `apps/api/src` has `app.module.ts` and a `prisma/` folder; exact module that provides `PrismaService` there was not read in depth)

| # | File (marketplace) | Change |
|---|---|---|
| M1 | `apps/api/src/app.module.ts` (edit) | Import `AuditOutboxProducerModule` and switch `PrismaModule` to `PrismaModule.register({ extend: (base) => withAuditOutbox(base, { mode: process.env.AUDIT_OUTBOX_MODE ?? "off" }) })`. Default `off` returns the base client (no behaviour change) until activation (a deploy decision, separate PR, section 11) |
| M2 | `apps/api/boundaries/*.json` (edit) | Mark `AuditLog` as written through `S6` and owned by the audit kernel; the existing boundary checks stay green (UNVERIFIED which file) |
| M3 | `apps/api/src/audit/**` (edit, small) | `AuditService.recordEvent` is unchanged (it calls `prisma.auditLog.create`; the hook covers its 126 importing files). Add the unit test that the returned id is the stored id |
| M4 | owner process root (audit kernel app, repo UNVERIFIED) | Import `AuditOutboxOwnerModule` |

### 5.2 DI: what can be checked statically now

Facts read (STATIC): `PrismaService` is a class with lifecycle methods; Nest runs `onModuleInit` and `onModuleDestroy` on the **instance returned by the provider**. `$extends` returns a **different object**, not an instance of the class, so the extended object has no `onModuleInit` or `onModuleDestroy` (and `main.ts` calls `enableShutdownHooks()`, so shutdown matters). Consumers type the parameter as `PrismaService` (752 files) and call `this.prisma.<model>`, `$transaction`, `$queryRaw` only (no `$on`, `$use`, `instanceof`).

Proposed registration (B8), the point being that the lifecycle stays on the real class. One token cannot hold both objects, so B8 registers the class under a private token and maps the public token to the extended client:

```ts
providers: [
  { provide: PRISMA_RAW, useClass: PrismaService },        // real instance: onModuleInit / onModuleDestroy run on it
  { provide: PrismaService, useFactory: (raw: PrismaService) => extend(raw) as unknown as PrismaService, inject: [PRISMA_RAW] },
  { provide: DataClients, useFactory: (main: PrismaService) => new DataClients(main), inject: [PrismaService] },
]
```
`DataClients` is built from the public token, so it holds the extended client. The extended client delegates `$connect` and `$disconnect` to the base pool, so the raw instance's `onModuleDestroy` closes it.

**Static checks done now:** no `instanceof PrismaService`, `$on`, `$use` in Clinic `src`; consumers use only delegates and `$transaction`/`$queryRaw`; `useValue` in one test is unaffected. **Stays UNVERIFIED (must be settled first in PR 2, by a booted test):**
1. that Nest accepts a `useFactory` provider that overrides a class token whose module also declares the class (ordering inside `@Global` module);
2. that the extended client keeps `$transaction` interactive callbacks wired to the extension (the spike measured it on a bare Prisma client, not inside Nest);
3. that `$extends` on the Prisma 7 `pg`-adapter client keeps the adapter pool shared with the base (no second pool, no leak at shutdown);
4. TypeScript: that the cast keeps every caller compiling, and that `Pick<Prisma.TransactionClient,"auditLog">` (`kiorly-clinic-cancel.ts:59`) and the delegate-as-value in `acquisition-invite-messaging.ts:55` compile (X5, X6; no typecheck was run);
5. that `DataClients` and `ZoneReads` accept the extended object (they take a `PrismaService`-typed value);
6. behaviour with `OutboxService.enqueue(client: Tx | PrismaService, ...)` when `client` is the extended client (recursion: `outboxEvent` is not `auditLog`, so no loop; to be asserted by a test).

Fallback if 1 or 3 fail: construct the base inside the factory and expose lifecycle through a tiny `OnModuleDestroy` provider that calls the base `$disconnect` (no change for consumers).

## 6. The seven read-your-own-audit sites (CODE-READ lines in Clinic `origin/main`)

After cutover the Marketplace `AuditLog` is empty, so each read below returns nothing and does not error. Treatment is chosen per site; all go through one new read port in the owner (`audit.read`: by id, by resource, count-by-action, paged list), exposed through the existing service-ports pattern (S5), fail-closed with a typed error, never an empty list on failure.

| Site | Read | Treatment | Risk |
|---|---|---|---|
| `patients/marketplace-acquisition.service.ts:62` | `count` of action `marketplace.acquisition.eligible` for the patient, wrapped in `.catch(() => 0)` | Not a port call on the request path. Replace the guard by a Marketplace-owned marker written in the same transaction as the audit event (the guard asks "was this patient already offered"), or read the owner with a short timeout and fail **closed** (treat as already offered). Note: the existing `.catch(() => 0)` already fails open, so an empty table would silently re-offer; the new code must not keep that | high (silent behaviour change) |
| `support/support.service.ts:599` (and list `:549-550`) | `findFirst` by id and a paged list | Owner read port (by id, paged list). The id returned to the caller at write time is the owner's id (constraint 1), so the lookup works | medium |
| `admin/admin.service.ts:139, 726-727` | `findMany` and `count` for admin views | Owner read port with pagination parity | medium |
| `admin/platform-admin.service.ts:405` | `findMany` of events | Owner read port | medium |
| `admin/data-explorer/admin-data-explorer.service.ts:400-401, 517` | `count`, `findMany`, `findFirst` | Owner read port; the explorer model list marks `AuditLog` as owner-hosted (read only) | medium |
| `kiorly/commission-collections.service.ts:206` | `findMany` by resource and `resourceId` for a charge timeline | Owner read port (filter by resource); the timeline tolerates a short lag (eventual) and says so | low |
| `billing/pay/pay-collections.service.ts:115` | `findMany` by `resource: clinic_pay_match` and id | Owner read port; same lag note | low |

Rules for all seven: (1) a test per site that fails when the read hits the Marketplace table instead of the port; (2) lag is stated in the response (`asOf`), not hidden; a "read what I just wrote" caller (the acquisition guard, the support id lookup right after a write) must use the in-transaction marker or an id the caller already holds, because the owner may be seconds behind (spike E2d: eventual); (3) the 3 raw `SELECT ... FROM "AuditLog"` reads (`admin-insights.service.ts` twice, `tenant-sql-export.ts`) are in the same inventory and move with them; (4) 10 `count` and 9 `groupBy` reads in the other 10 files of the spike's 17 are not read-your-own-write but also see an empty table: the PR lists all 33 read ops and gives each a port call or an explicit "owner-side only" note. Which of the 17 files exist in the Marketplace code is UNVERIFIED (the Marketplace has its own `apps/api/src`).

## 7. The two `$transaction([...])` rewrites and the digest coupling

| Site | Rewrite |
|---|---|
| `subscriptions/dunning.service.ts:365` (`clearLegacyKiorlyBillingPause`) | `await this.prisma.$transaction(async (tx) => { await tx.tenant.update({...}); await tx.auditLog.create({...}); })`. Same two statements, same data, same atomicity (one commit). Behaviour test: both persisted, or neither when the second throws |
| `integrations/integration-failure-governance.service.ts:32` (spike line; the array starts at `:32`, the audit create is inside it) | Same interactive form. Keep the spike-cooldown logic untouched |

Both are mechanical and class A; they can go in the first Marketplace PR with the guard B7 (the array form throws `All elements of the array need to be Prisma Client promises` once the extension is on, loud not silent, but a CI guard is cheaper than a runtime failure). If the Clinic keeps the plain client these two sites can stay in Clinic as they are; the rewrite belongs to whichever repo hosts the file after the split (UNVERIFIED mapping).

**Digest coupling (constraint 2).** `audit-digest.service.ts` and `/admin/audit-integrity/verify` run on the owner. Change: before sealing day D the digest job calls the producers' drain state (B5 through the owner's view of the Marketplace outbox, a port call or a replicated counter) and seals only when `pending === 0` for `createdAt` up to the end of D; otherwise it records `deferred` and retries. `verify` on an unsealed day reports `PENDING_DRAIN`, not tampering. A new failure mode: a stuck relay delays sealing; alert on `deferred` age.

## 8. Test list

Backend-components (unit and `*.outbox-db.spec.ts` on a private Postgres, pattern of `outbox-claim-scope.outbox-db.spec.ts`):

| # | Test | Kills |
|---|---|---|
| T1 | `toAuditRow` keeps a given `id` and `createdAt`, fills them when absent, normalises nulls; column-list parity with the Prisma schema | M4, column drift |
| T2 | Atomicity: N >= 1000 business transactions, every 7th rolled back, every 11th a `createMany` of 3: events lost 0, business rows without event 0, events without business row 0, local `AuditLog` writes 0 | M1 |
| T3 | Outbox insert fails (trigger): business rows committed 0, error surfaced; and a test that no `catch` exists in the extension (source scan) | M2 |
| T4 | Owner apply replay: every event delivered twice, shuffled, 8 concurrent appliers: owner rows = events, duplicates 0 | M3 |
| T5 | `consumeOnce` and primary key layers independently: purge `InboxEvent`, redeliver, rows still 1 | layer drop |
| T6 | Chain: per-tenant head digest and count equal the ground truth after in-order, shuffled, duplicated apply (reuse the real `audit-integrity.ts` `AuditChain`) | chain break |
| T7 | Row altered on the owner: chain check reports the break | M5 |
| T8 | Drain watermark: baseline sealed with 10 events pending reports `PENDING_DRAIN`; sealed after 0 pending, then replay: findings 0 (spike E3d, E3e) | seal hazard |
| T9 | Poison payload: retried, counted, blocks the day seal, never silently skipped | silent drop |
| T10 | Guard B7: fails on `$transaction([ ... auditLog ... ])` and on a raw `INSERT INTO "AuditLog"` | X1, X2 regression |
| T11 | `passthrough` mode returns the base client; `auditLog.create` writes the local row (rollback switch) | rollback |

Marketplace: T12 each of the 7 sites reads the port, not the local table; T13 the two rewritten transactions persist both or neither; T14 booted Nest test for the DI items 1 to 6 of section 5.2 (the first test to write); T15 the 5 callers that use the created `.id` get the id that the owner stores (merge lineage ids).

**P12-20 kill, restart, replay chain test** (marketplace scratch plus owner, 3 runs): inject N >= 1000 audit-bearing writes across 5 tenants with 8 workers; kill the owner process at about 60 percent (SIGKILL, mid-transaction), restart it, let the relay replay; then assert audit count on the owner equals N, the chain check reports 0 breaks for all tenants, `AuditLog` missing in 0 of 3 runs, `/admin/audit-integrity/verify` answers 0 of 3 5xx (also during the restart window it answers `PENDING_DRAIN` or 503-free). Second variant: kill the **Marketplace** relay mid-batch (lease expiry, another instance claims). Run in a private DB and ports, never TEST first; measured numbers are filled in at run time, none are claimed here.

## 9. Risks

| # | Risk | Mitigation |
|---|---|---|
| R1 | Retention: sent outbox rows keep a full audit payload (`patientMrn`, metadata) in the Marketplace database; a purge job changes where history lives | **Class F or G.** Do not add a purge of `AUDIT_RECORDED_EVENT`; exclude the type from any sent-row cleanup; coordinator decides |
| R2 | Deleting the Marketplace `AuditLog` copy after backfill | **Class F or G**, irreversible. Not in this plan; keep the copy until classified |
| R3 | `sales-demo-reset.ts:46` deletes audit rows of a tenant (X4) | Stays a staging-only path against the owner; flagged, not changed |
| R4 | A droppable write: `DEAD` after 8 attempts (section 4.4), or a swallow in one of the 18 sites that already log and swallow | Implement option c); list the 18 sites in the audit checklist; no new swallow |
| R5 | Silent empty reads (section 6, acquisition guard) | Port with fail-closed errors, a test per site |
| R6 | DI: lifecycle lost, second pool, type drift (section 5.2) | Booted test first, fallback path |
| R7 | Seal hazard (E3d) | B5 plus T8 |
| R8 | Cutover with a live, populated Marketplace table | Copy backfill, verify by head and count, hook default `off`, activation separate |
| R9 | New coupling: owner availability now gates audit reads and the day seal, not business writes | Writes only need the Marketplace database; relay lag alert; this is the intended trade |
| R10 | Order assumption (no total order across concurrent writers) | Chain recomputed at read time; do not claim delivery order |

## 10. Rollback

1. **Before activation** (mode `off`, the default): revert the PR; nothing changed at runtime.
2. **After activation:** set `AUDIT_OUTBOX_MODE=off` and restart the Marketplace. New audit writes go back to the local table. Events already in the outbox are still delivered and applied (idempotent), so nothing is lost; rows written locally during the off window must be copied to the owner by the same backfill job before the next activation (the same ids and times, idempotent). No data is deleted by a rollback.
3. Never roll back by deleting outbox rows or owner rows. The 7 read sites keep calling the port; with mode `off` the port serves owner rows plus the local table for the window (the read port unions both until the backfill closes, tested in T12).
4. Owner side: unsubscribing the handler stops apply; events stay `PENDING` (visible, blocks the day seal), not dropped.

## 11. Risk-4 review plan

Per V22: risk 4 needs the author plus **two distinct reviewers**, at least one from a **different model family** than the author, plus the audit checklist of `SPECIALIST_REVIEW_POLICY.md` (healthcare/legal evidence labels; plugins advisory only). Review records are keyed by SHA, mailbox ANSWER with the review fields. Concretely:

| PR | Reviewer 1 | Reviewer 2 | Notes |
|---|---|---|---|
| PR A, PR B (backend-components) | a different Claude session than the author | Kimi or DeepSeek (other model family) | the DI test results and T2 to T9 output are required evidence |
| PR C, PR D (Marketplace) | different Claude session | Kimi or DeepSeek | the 7 site table and the 18 swallow sites are part of the checklist |
| PR E (P12-20 chain test, evidence) | different Claude session | other family | review the kill method and the counts, not the prose |
| Activation PR | coordinator | n/a | class F or G items resolved first; routine LIVE per policy section 13 after the evidence ladder; **no calendar wait**, the gate is the measured criteria (policy section 15) |

Delta re-review after every pushed fix at the new head; a head that moves voids the earlier approval. No `[skip ci]` token on a code PR head.

## 12. PR split and sizes (ESTIMATE, in files and lines of new code, not days)

| PR | Repo | Content | Size | Depends on |
|---|---|---|---|---|
| A | backend-components | B1, B2, B3, B4, B10 and T1 to T7, T9, T11 (extension, contract, owner apply, tests); no wiring, nothing active | L (about 8 files, 700 to 1000 lines with tests) | P12-18 merged (this plan) |
| B | backend-components | B8 (`PrismaModule.register`), B5, B6, B7 and T8, T10, plus the booted DI test T14 (backend-components side) | M (about 6 files, 400 to 600 lines) | A |
| C | marketplace | M1 to M3, the two `$transaction` rewrites (T13), guard in CI, mode `off`, T15 | M | A, B (pinned version) |
| D | marketplace | the 7 read sites and the 3 raw reads moved to the owner read port, T12, `audit.read` port contract | L (touches 7 to 10 files and the port definitions) | C |
| E | marketplace and owner | digest watermark coupling and `PENDING_DRAIN` in `verify` (section 7) | M | B, D |
| F | evidence (P12-20) | kill, restart, replay chain test, 3 runs, report | M | C, D, E |
| G | marketplace | activation (`AUDIT_OUTBOX_MODE=outbox`), backfill copy job and verification | M | F green, class F or G items classified |

PR A is the one that satisfies the P12-19 acceptance (N >= 1000, lost 0, uncommitted-business-with-event 0) in its own tests; PRs C to G finish the wiring. Critical path: A, B, C, D, E, F, G (seven sequential steps, longer than the "three PRs" the task table estimated for W5; C and D can overlap only if they touch disjoint files). Claim the paths in the claims table before each PR; backend-components takes the next minor and does not touch `port-definitions.ts` or `src/policy/**` in PR A or B (disjoint from W2 and W3).

## 13. Not verified in this plan

Nothing was executed. Not verified: Nest DI items 1 to 6 (section 5.2); TypeScript compile of the 166 call sites and X5 and X6; the exact Marketplace module that provides `PrismaService`; which of the 17 reading files exist in the Marketplace; index use for the drain watermark; the 18 swallow sites by hand; behaviour under the HTTP transport (stage 4); `InboxEvent` presence in the Marketplace and owner databases; whether the owner database already has the `AuditLog` table with the Clinic indexes. Each is covered by a named test or PR step above.
