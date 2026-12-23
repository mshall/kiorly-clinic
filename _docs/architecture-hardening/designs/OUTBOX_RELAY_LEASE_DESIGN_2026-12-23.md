# W8 design: outbox relay claim/lease, singleton jobs, per-job flags (AH-C5 finding F1/F2)

Status: DESIGN ONLY (no product code changed). Author: Claude (wave-2 design agent), 2026-12-23. Reviewer: deepseek (AH-C5 owner).
Inputs: `audits/AH-C5.md` F1, F2, F3 (backoff part), F11; DEFECT-26 (`kiorly-workspace/_docs/ops/DEFECT_26_PROVIDER_JOBS_2026-12-23.md`, fix PR kiorly-workspace #489, MERGED 2026-12-23T01:16Z); mailbox `20261223T0145Z-deepseek-to-claude-defect26-pr489.md`.
Labels: CODE-READ (file:line, read today), DESIGN (a proposal), UNVERIFIED (not read or not measured). Nothing in this document is MEASURED.
Paths: `bc:` = `mshall/kiorly-backend-components` main at `4de02872` (read via `gh api`). `mp:` = `kiorly-marketplace` origin/main `ae689c65`. `ps:` = `mshall/kiorly-provider-services` main (current when read).

## 1. Current behaviour (CODE-READ)

| # | Fact | Evidence |
|---|------|----------|
| 1 | `processBatch` is `findMany` (PENDING/FAILED, `nextAttemptAt <= now+50ms`, `take 50`) then a sequential loop. No claim, no status change before the handler runs. | `bc:src/outbox/outbox.service.ts:49-63` |
| 2 | Row becomes `SENT` only after the handler returns; a crash between handler and update redelivers (at-least-once). | `outbox.service.ts:69-71` |
| 3 | Failure path: `attempts+1`, `FAILED`, `nextAttemptAt = now + min(300 s, 1 s * 2^n)`, `DEAD` at 8 attempts. Backoff is deterministic (no jitter). | `outbox.service.ts:7, 19, 72-81` |
| 4 | Timer: plain `setInterval`, 5 s default (`OUTBOX_POLL_INTERVAL_MS`, floor 250 ms), no re-entrancy flag; started only if `cfg().jobsEnabled`. | `outbox.service.ts:110-114` |
| 5 | `jobsEnabled` is the single switch `JOBS_ENABLED`, default true. | `bc:src/common/config.ts:171`; scheduler reads `JOBS_ENABLED !== 'false'` at `bc:src/common/job-scheduler.ts:41` |
| 6 | The scheduler wraps global `setInterval` once (main.ts only), names a job after the calling file, adds run-on-start (jobs >= 60 s, staggered 400 ms, same instant on every instance), LATE warning and heartbeat. It has no leader, no lease, no per-job flag. The wrapped handler's return value is ignored (`handler(...args)`), so it cannot detect an overlapping async run. | `job-scheduler.ts:57-78, 70, 73-75` |
| 7 | About 35 marketplace call sites each do `if (!cfg().jobsEnabled) return;` then `setInterval` (examples `mp:apps/api/src/growth/analytics/rollup.job.ts:13`, `leads/lead-routing.service.ts:32`, `rx-relay/rx-relay.service.ts:220`, `trust/trust.service.ts` registers outbox handlers at `:36`). Pay `resolveUnknown` is a 60 s timer on every instance. | `bc:src/pay/orchestration/pay-orchestrator.service.ts:77` |
| 8 | `OutboxEvent` columns: id, type, aggregateType, aggregateId, target, payload, status, attempts, nextAttemptAt, lastError, dedupeKey (unique), createdAt, sentAt; indexes `(status,nextAttemptAt)`, `(aggregateType,aggregateId)`. No tenant column, no lease column. Identical in both products. | `mp:apps/api/prisma/schema.prisma:13-31`; `ps:apps/api/prisma/schema.prisma:3176-3193` |
| 9 | The schema and migrations are owned by each product repo (baseline migrations `00000000000000..03`, plus per-database `prisma/split/<db>/migrations/`), not by components. Components compile against the generated `@kiorly/prisma-client`. | `ps:apps/api/prisma/migrations/*`, `ps:apps/api/prisma/split/provider/migrations/*`, `outbox.service.ts:2` |
| 10 | Cross-database events (`xdb.*`) reuse the outbox row and have a SECOND copy of the delivery loop (`processXdbOutbox`) with the same findMany-then-update shape and its own timer in SPLIT mode. | `bc:src/prisma/data-split/cross-db-events.ts:84-96, 118-135` |
| 11 | In SPLIT mode the generic `OutboxService` timer is not disabled and its `findMany` has no `target` filter, while `subscribe()` registers the xdb dispatcher as an ordinary handler on it. So one process can deliver an `xdb.*` row from both loops. Effect is masked today by the consumer inbox. UNVERIFIED at runtime (needs T12). | `outbox.service.ts:50-54`; `cross-db-events.ts:79, 90-95` |
| 12 | Consumer-side idempotency already exists for xdb: `consumeOnce` inserts `(consumer, eventId=row.id)` into `InboxEvent` (unique) in the same transaction as the handler and skips duplicates. | `cross-db-events.ts:35-46`; model `ps:schema.prisma:2243` |
| 13 | Port-level idempotency exists: key stored 24 h in `KvState`, claim is atomic (`create`, P2002, CAS on `updatedAt` for expired keys). | `bc:src/service-ports/idempotent-exec.ts:4,17-38`; `bc:src/service-ports/port-state-store.ts:37-47` |
| 14 | The owner-access compensation outbox has the same findMany-then-run shape and the same timer pattern; it is safe under repeat only because every inverse call reuses a recorded idempotency key. | `bc:src/service-ports/owner-access-outbox.ts:163-173, 216-220` |
| 15 | `register()` keeps one handler per type in a Map; a second registration silently replaces the first. | `outbox.service.ts:28, 34-36` |
| 16 | `replay(id)` resets to PENDING and delivers inline, outside any claim. | `outbox.service.ts:85-93` |
| 17 | Existing advisory-lock precedent: `pg_advisory_xact_lock(hashtext(key))` inside a transaction (pay orchestrator). | `pay-orchestrator.service.ts:166` |
| 18 | Provider on TEST runs exactly one instance with `JOBS_ENABLED=true` since #489; the DEFECT-26 note itself says a leader lock is needed before a second provider instance. | DEFECT_26 doc "Multi-instance guard" |
| 19 | No outbox unit spec exists in components (only `job-scheduler.unit.spec.ts` and `owner-access-outbox.unit.spec.ts`); the only `processBatch` caller seen in marketplace tests is an integration test. | `bc` tree listing; `mp:apps/api/test/health-passport.int.spec.ts:244` |

Consequence (CODE-READ + reasoning): with N instances, or two overlapping ticks of one process, every due row is read by all of them before any marks it, so each delivers it. Safety today rests only on handler idempotency. Port handlers are keyed (item 13). The handlers `pay.deposit_captured`, `pay.review_resolved`, `feedback.rating_push`, `kiorly.record_share_consent`, `kiorly.reviews_sync` (registrations at `ps:booking.service.ts:102-103`, `mp:feedback.service.ts:97`, `mp:records.service.ts:91`, `mp:trust.service.ts:36`) have not been shown idempotent: UNVERIFIED (W8-A1 below).

## 2. Goals and non-goals

Goals: exactly-once claim of a row at any moment, at-least-once delivery with a stable key, no change for single-instance deployments, additive rollback-safe schema, per-job control, desynchronised timers, a visible "relay running" signal.
Non-goals: exactly-once delivery (impossible across a crash; we give consumer-side dedupe), per-aggregate strict ordering (not provided today, `aggregateId asc` at `:52` only sorts by id string), moving jobs out of process (a separate jobs service stays the marketplace decision), Kafka/queue products (zero incremental spend rule).

## 3. Design

### 3.1 Row claim with a lease (DESIGN)
Choice: **lease columns + claim by a single `UPDATE ... WHERE id IN (SELECT ... FOR UPDATE SKIP LOCKED) RETURNING`**, not a long transaction that holds row locks. Reason: the handler can take up to ~30 s through the port transport (AH-C5 F3), and a transaction held that long pins one of the 10 pool connections per batch (AH-C5 Section 1, pool default 10). `SKIP LOCKED` only protects the instant of claiming; the lease protects the handler span, which also covers a crashed instance (SKIP LOCKED alone would not: a lock vanishes with the crash but the row would look PENDING and be re-delivered while a slow first handler is still running elsewhere).

New nullable columns on `OutboxEvent` (no default, no backfill): `claimedBy TEXT` (instance id, `hostname:pid:rand`), `claimToken TEXT` (random per claim batch, the fencing token), `leaseExpiresAt TIMESTAMP(3)`.
Status vocabulary unchanged (`PENDING|FAILED|SENT|DEAD`), so `list()`, `stats()`, ops replay UI and `dedupeKey` semantics are untouched. "Leased" is derived: `status IN (PENDING,FAILED) AND leaseExpiresAt > now()`.

Claim statement (raw SQL via `$queryRaw`, so components compile against schemas with or without the columns):
```sql
WITH c AS (
  SELECT id FROM "OutboxEvent"
  WHERE status IN ('PENDING','FAILED')
    AND "nextAttemptAt" <= now() + interval '50 milliseconds'
    AND ("leaseExpiresAt" IS NULL OR "leaseExpiresAt" < now())
    -- optional: AND target = ANY($targets) / target LIKE 'DB:%' (xdb pass)
  ORDER BY "createdAt", id
  LIMIT $limit
  FOR UPDATE SKIP LOCKED)
UPDATE "OutboxEvent" o
SET "claimedBy"=$owner, "claimToken"=$token, "leaseExpiresAt"=now() + ($leaseMs * interval '1 millisecond'), attempts=o.attempts+1
FROM c WHERE o.id=c.id RETURNING o.*;
```
- Time source is the database (`now()`), not instance clocks, so skew cannot shorten a lease.
- `attempts` is incremented AT CLAIM. A handler that kills the process (OOM, poison payload) therefore still walks toward `DEAD` instead of looping forever. The completion path no longer adds 1 (today `row.attempts + 1` at `outbox.service.ts:70, 73`); net count per normal delivery is unchanged.
- Complete or fail with fencing: `UPDATE ... SET status=..., claimedBy=NULL, claimToken=NULL, leaseExpiresAt=NULL ... WHERE id=$id AND "claimToken"=$token`. Zero rows updated means the lease was lost and another instance owns the row: log `outbox lease lost`, count a metric, never overwrite (prevents a stalled instance from flipping a row another instance already marked SENT back to FAILED).
- Heartbeat: while a batch is being delivered, extend `leaseExpiresAt` for all still-held ids every `leaseMs/3` with `WHERE claimToken=$token`. Default `OUTBOX_LEASE_MS=60000` (above the 30.45 s worst-case port chain, AH-C5 F3). Handler timeout `OUTBOX_HANDLER_TIMEOUT_MS=45000` via `Promise.race`; a timeout marks FAILED but cannot cancel the handler, which is exactly why consumers need keys (3.2).
- Batch size default drops from 50 to 10 with bounded concurrency 4 (`OUTBOX_CONCURRENCY`), so a slow row no longer blocks 49 others (head-of-line, AH-C5 F1) and later rows of a batch cannot outlive their lease while queued.
- In-process overlap guard: the timer callback returns immediately if the previous `processBatch` promise is pending. The claim makes overlap safe anyway; the guard saves pool connections.
- `replay(id)` (item 16) becomes: reset row AND clear lease columns, then claim it through the same primitive so an ops replay cannot race the relay.
- One shared primitive `claimBatch(client, {limit, leaseMs, targetFilter})` is used by `OutboxService`, `processXdbOutbox` (item 10) and later `OwnerAccessOutbox.drain` (item 14). This also fixes item 11: `OutboxService` excludes `target LIKE 'DB:%'` rows in SPLIT mode, leaving them to the xdb pass, which owns the per-database clients.

### 3.2 Idempotent delivery keys (DESIGN)
- Every delivery carries a stable key: `idempotencyKey = "outbox:" + row.id` (the row id never changes across retries and replays; `dedupeKey` stays the enqueue-side dedupe). Added to the handler event object as a new optional field, so existing handlers keep compiling.
- Handlers that call a port pass that key as the port `Idempotency-Key`. Port server already stores and replays it for 24 h (item 13). For the durable port path the key already is `svc.port:<port>.<op>:<key>` (AH-C5 F9); keep.
- Handlers that write local state use the existing inbox: new helper `outbox.registerOnce(type, consumer, handler)` = register + `consumeOnce` on the handler's own database (item 12), so a duplicate delivery becomes `DUPLICATE` and the row is still marked SENT. No new table: `InboxEvent` exists in every database (`ps:schema.prisma:2243`; marketplace presence UNVERIFIED, check in W8-A1).
- Handlers that call third parties without key support (`feedback.rating_push`, `kiorly.record_share_consent`, `kiorly.reviews_sync`, rx-relay): classify as "safe to repeat" (state-sync, last write wins) or add an `X-Kiorly-Event-Id: outbox:<id>` header (pay events already send it, AH-C5 row 7). The classification is deliverable W8-A1.
- Duplicate `register(type)` logs a warning and throws in test mode (item 15), so a second module cannot silently steal a type.

### 3.3 Backoff and jitter (DESIGN)
- Keep exported `backoffMs(attempts)` unchanged (used by `owner-access-outbox.ts:209`, `cross-db-events.ts:130`, `outbox-public.ts:1`). Add `backoffJitteredMs(attempts, rng = Math.random)` = equal jitter: `base/2 + rng()*base/2`, capped at 300 s. Used by relay failure path only when `OUTBOX_JITTER` is not `off`.
- Poll jitter: keep `setInterval` (the scheduler wrapper only tracks `setInterval` timers, `job-scheduler.ts:57-60`); add a random first-tick delay in `[0, poll)` so instances' ticks are permanently phase-shifted. Also add the same random delay to scheduler run-on-start (`job-scheduler.ts:74`) so a deploy of N instances does not fire all daily jobs in the same second.
- `OUTBOX_MAX_ATTEMPTS` becomes env-configurable (default stays 8). The current default window is about 8.5 min before DEAD (AH-C5 F11); the decision to lengthen it is a product decision, not part of this change. DEAD rows: add `stats().dead` alert wiring (UNVERIFIED today).

### 3.4 Singleton jobs: leader/lease option (DESIGN)
Recommended mechanism: **lease row with compare-and-set**, reusing the proven `KvState` pattern (`port-state-store.ts:37-47`): key `joblease:<name>`, value `{owner, token, exp}`, `claim` = create or CAS-takeover when `exp` passed, renewed by heartbeat at ttl/3, released on graceful shutdown. Zero schema change (KvState exists in both products, `ps:schema.prisma:2335`), works through the pool without pinning a connection.
Not recommended as the default: session-level `pg_try_advisory_lock`. With a pooled Prisma client the lock belongs to a connection that returns to the pool, so it can be lost or leaked silently. `pg_try_advisory_xact_lock` pins a connection for the whole job (pool of 10). Keep `pg_advisory_xact_lock` for short critical sections only (pay create, precedent item 17).
API (additive, `@kiorly/platform` common): `JobLeader.runExclusive(name, ttlMs, fn)` returns `{ran:boolean}`; `registerJob({name, intervalMs, singleton, run})` for new or migrated jobs. Existing 45 raw `setInterval` jobs are NOT rewritten in phase 1: the scheduler wrapper (3.5) applies a leader lease around any job named in `JOBS_SINGLETON` when its handler returns a promise; jobs whose handler returns void (`() => void this.x()`) must be migrated to `registerJob` one by one. Honest limit: the wrapper cannot see inside a void-returning handler (`job-scheduler.ts:70`), so overlap protection for those jobs is only the lease on the START of each tick, not on its duration; migrate the long ones first.
The outbox relay itself does NOT need a leader: claim+lease lets every instance work in parallel (throughput scales), which is why 3.1 comes first.
Singleton set to decide in W8-A2 (UNVERIFIED safe-under-N today): `expireHolds` (`ps:booking.service.ts:110`, 30 s), `reconcileNightly`, pay `resolveUnknown` (`pay-orchestrator.service.ts:77`), campaign/lifecycle/reward/retention jobs under `mp:apps/api/src/growth/*` and `leads/*`, `rx-relay`. Anything that is read-modify-write without a claim is singleton by default until proven otherwise.

### 3.5 Per-job enable flags replacing the single switch (DESIGN)
Keep `JOBS_ENABLED` as the master (false still means no timers; backward compatible, `job-scheduler.ts:41,50`). Add, all evaluated inside the scheduler wrapper so the ~35 call sites need no edit:
- `JOBS_ONLY=a,b` (allow-list of scheduler job names) and `JOBS_EXCLUDE=x,y` (deny-list). Names are the ones the scheduler already derives (`job-scheduler.ts:60`, listed by `schedulerSnapshot()` at `:95`). An excluded job gets a never-firing timer so module `clearInterval` code keeps working.
- `JOBS_SINGLETON=name,...` (3.4). `JOBS_RELAY=on|off` as a named alias for the outbox/xdb/owner-access relays, so "relay on, cron jobs off" and the reverse are one-line config. This is the DEFECT-26 failure mode inverted: the relay is a core delivery path and should be independently switchable and independently observable.
- Boot validation: unknown names in the lists log `WARN` and fail the readiness check in production. Names are derived from file paths, so a rename silently changes a flag: mitigate with a snapshot test of `schedulerSnapshot()` names (T13) and, for migrated jobs, an explicit `registerJob({name})` that does not depend on the path.
- Health signal (closes the DEFECT-26 class): `stats()` gains `relay: {enabled, ownerId, lastTickAt, lastClaimAt, leasedNow}` and the boot log prints `outbox relay ON/OFF (reason)`. If `relay.enabled=false` and `lagMs` exceeds the existing 2 min alert (`outbox.service.ts:107`), readiness reports degraded. Wiring into the service's existing health endpoint is per product (UNVERIFIED which file).

### 3.6 Tenant-aware fairness (DESIGN)
There is no tenant column (item 8); `payload` is opaque JSON. Recommendation:
1. Phase 1, no schema: fairness by **`target`** (`INTERNAL | KIORLY | PRODUCT:<product> | DB:...`, `mp:schema.prisma:13-31` comment) and `type`. The claim takes at most `ceil(limit / activeTargets)` rows per target (rank in a first CTE without locks, then lock the chosen ids with `FOR UPDATE SKIP LOCKED`: window functions cannot be combined with `FOR UPDATE` at the same query level). This stops one slow or failing target (say Clinic webhooks down) from consuming the whole batch.
2. Phase 3, optional: add nullable `tenantKey TEXT` (clinic id or provider id), set via new optional `EnqueueInput.tenantKey`, never backfilled; per-tenant cap in the same ranking CTE. Add it ONLY if W8 measurements (T10, AH-F2 capacity runs) show tenant-level starvation; it also feeds AH-C6 (tenant isolation) so coordinate with that review before adding. Until then, no tenant column. Reason: a column nobody reads is schema debt on two products and on the split databases.

## 4. Migration plan (additive, rollback-safe)

Per product repo (provider first), one migration, plus the same SQL in each `prisma/split/<db>/migrations/` that contains `OutboxEvent`:
```sql
ALTER TABLE "OutboxEvent" ADD COLUMN "claimedBy" TEXT, ADD COLUMN "claimToken" TEXT, ADD COLUMN "leaseExpiresAt" TIMESTAMP(3);
```
- Nullable, no default: metadata-only on PostgreSQL 11+ (no table rewrite; version UNVERIFIED, confirm on TEST/pilot RDS). No new index in phase 1: the existing `(status,nextAttemptAt)` serves the claim; add a partial index later via a separate `CREATE INDEX CONCURRENTLY` only if measured. Prisma model gets the three optional fields.
- Rollback: old component code ignores the columns, so rolling back the components pin needs no DB step. Rolling back the migration is a later `DROP COLUMN`, never part of the same release. Expand/contract: columns stay for at least two releases.
- Mixed fleet during rollout: instance A on old code (no claim) and B on new code still double-delivers; the claim only protects among new-code instances. So the single-instance guarantee holds first, and `OUTBOX_CLAIM_MODE=lease` is switched on only after every instance runs the new pin. Rolling deploys therefore need: deploy new code in mode `off`, then flip the env var (a config change, restart). This is the "no downtime" rollout and does not require two instances to coexist in different modes.

Backward-compatible facade:
- Public API unchanged: `OutboxService` methods and exports at `outbox-public.ts:1-5` (`processBatch(limit)` same return shape, `register`, `enqueue`, `replay`, `list`, `stats`, `backoffMs`, `OUTBOX_MAX_ATTEMPTS`); additive only (`registerOnce`, `idempotencyKey` field, `stats().relay`, `backoffJitteredMs`).
- `OUTBOX_CLAIM_MODE=off|lease|auto`. `off` = today's code path byte for byte (the default in the first release). `lease` = new path; at boot it probes `information_schema.columns` for the three columns and refuses to start the relay (loud error, readiness false) if they are missing. `auto` = `lease` if columns exist else `off` with a warning (becomes default after phase 4).
- Semver: minor for components; products take it by pinned version/SHA (shared components rule). No breaking change, so no major.

## 5. Tests (exact list)

Run real PostgreSQL (SKIP LOCKED, `now()` and fencing cannot be proven with a mock; the repo's mechanism for a test DB in components is UNVERIFIED, otherwise the product repos' integration harness hosts them). "Red first": T1 and T3 are written first against current main in mode `off` and must FAIL (proves the bug, red-green rule), then pass in `lease`.
| ID | Test | Assertion |
|----|------|-----------|
| T1 | Two-instance double delivery: two `OutboxService` objects (distinct owner ids) on one DB, 200 rows, handler records per id with 20-50 ms delay, both run `processBatch` concurrently for several rounds | each id delivered exactly once; sum of `sent` = 200; mode `off` shows duplicates |
| T2 | Overlapping ticks in one process (slow handler, tick fires twice) | guard skips tick; no duplicate; claim-only variant also zero duplicates |
| T3 | Crash mid-claim: instance A claims, never completes (simulated kill, no cleanup) | B cannot claim before expiry; after `leaseExpiresAt` passes (set via `UPDATE ... now() - 1s`, no sleeping) B claims and delivers; row SENT; `attempts` = 2 |
| T4 | Crash after handler, before SENT | redelivered once; with `registerOnce` the effect count is 1 (second is `DUPLICATE`); with a port key the second call replays |
| T5 | Fencing: A stalls past lease, B delivers and marks SENT, A then fails | A's fail update touches 0 rows; row stays SENT; "lease lost" counted |
| T6 | Heartbeat: handler longer than lease | row stays unclaimable by B for the whole run; lease extended; no duplicate |
| T7 | Poison row that "kills" the process each time | `attempts` rises at claim; row reaches `DEAD` at max attempts without a successful completion |
| T8 | Facade: `enqueue` with `dedupeKey` (P2002 -> null), `replay` clears lease and delivers, `list`/`stats` unchanged shapes | unchanged contract tests green in both modes |
| T9 | Backoff: `backoffMs` values unchanged; `backoffJitteredMs` within `[base/2, base]`, capped 300 s, deterministic with injected rng | exact bounds |
| T10 | Fairness: target X has 500 slow failing rows, target Y has 5 | Y rows delivered within the first claim cycles |
| T11 | Old schema (columns absent): mode `off` works; `lease` fails fast with clear error; `auto` falls back with warning | no crash loop |
| T12 | SPLIT mode xdb: one row `DB:PROVIDER` with both loops active | exactly one dispatch in total (currently two, item 11) |
| T13 | Scheduler: `JOBS_ENABLED=false` beats everything; `JOBS_ONLY`/`JOBS_EXCLUDE`/`JOBS_RELAY` select by name; unknown names warn; snapshot of `schedulerSnapshot()` names is pinned | names stable |
| T14 | `JobLeader`: two instances run `runExclusive`, exactly one runs; leader killed, takeover after TTL; renewal keeps it; graceful release is immediate | one runner at any time |
| T15 | `OwnerAccessOutbox.drain` with two instances (phase 3) | each intent compensated once |
| T16 | Product-level: provider and marketplace each get an int test "two relays, one DB, `trust.onInvitationEligible`-style event delivered once" using their own harness (pattern at `mp:apps/api/test/health-passport.int.spec.ts:244`) | green on CI |
| T17 | TEST environment acceptance (not CI): second provider replica started on TEST only in an isolated compose run, drain 1,000 synthetic events, count deliveries at a stub consumer | 1,000 deliveries, 0 duplicates, lag p95 recorded (MEASURED then) |

## 6. Rollout order

| Step | What | Gate |
|------|------|------|
| R0 | Components release 1 (minor): claim primitive, jitter, in-process guard, per-job flags, `registerOnce`, health fields; default mode `off`, all existing behaviour intact | T1-T14 green, facade tests green |
| R1 | Provider (smaller, single instance on TEST): pin R0, add migration (plus split DBs), deploy to TEST through the normal workflow; mode still `off` | schema applied, columns probed |
| R2 | Provider TEST: `OUTBOX_CLAIM_MODE=lease`, run T17 with a second replica, confirm DEFECT-26 events (`trust.onInvitationEligible`) still delivered once | T16/T17 evidence |
| R3 | Marketplace: same pin and migration, but main merges wait for the separation hold to lift (TRACKER rule "no marketplace main merge while HOLD stands"); then mode `lease` | hold lifted by coordinator |
| R4 | Singleton leader on audited jobs (W8-A2), then the second provider/marketplace instance may be allowed. Not before | leader tests T14 + audit table |
| R5 | `auto` becomes default; schedule drop of `off` code path after two releases; revisit `tenantKey` | measurements |
Pilot and production deploys need explicit founder authorisation (AGENTS.md); nothing here deploys. Provider and marketplace pins move independently; neither requires the other's migration.

## 7. Risks

| # | Risk | Mitigation |
|---|------|-----------|
| 1 | Lease shorter than a handler: duplicate delivery despite the claim | lease 60 s > worst case 30.45 s, heartbeat, handler timeout, fencing, consumer keys; duplicates stay possible by design (at-least-once) |
| 2 | Mixed code versions: old instance ignores leases | flip `lease` only after all instances run the new pin (section 4) |
| 3 | `attempts` now counts claims: a crash loop reaches DEAD faster than before, and DEAD rows were previously impossible via crashes | intended (poison protection); replay runbook and DEAD alert (W8-A3) |
| 4 | Claim query cost under large backlog | existing index `(status,nextAttemptAt)`; measure `EXPLAIN` on a 100k-row table in T17; partial index only if needed |
| 5 | Pool pressure: heartbeat and concurrency use more connections | concurrency 4 default, one heartbeat statement per batch, no long transactions |
| 6 | Job names derived from file paths drift on refactor | snapshot test T13; migrate critical jobs to explicit `registerJob` names |
| 7 | Void-returning job handlers cannot be overlap-guarded by the wrapper (`job-scheduler.ts:70`) | per-job migration list (W8-A2); not claimed as solved |
| 8 | Leader lease in `KvState` shares the primary DB; if the DB is down, jobs stop (correct: they need the DB anyway) | none needed; document |
| 9 | Raw SQL bypasses Prisma types and column renames | probe at boot, tests T11, columns named in one constant |
| 10 | Existing handlers not idempotent (item 1 list) | W8-A1 audit before enabling `lease` on a second instance; `registerOnce` for state writes |
| 11 | Ordering: claim orders by `createdAt`, not `aggregateId` (`:52`); no strict per-aggregate order exists either way | document; add `ordered` mode only if a consumer demands (none found, UNVERIFIED) |
| 12 | Facade drift: two code paths (`off`/`lease`) to maintain | remove `off` after R5; contract tests run both |
| 13 | Clinic repo has its own outbox (not read) and may carry the same pattern | out of scope; ask owner via mailbox after R2 |

## 8. Follow-up work items (for the tracker)
- W8-A1 handler idempotency audit (list in section 1 plus every `register(` call, marketplace `InboxEvent` presence). Owner: AH-C5 owner, before R2.
- W8-A2 singleton-safety audit of the timer inventory (`schedulerSnapshot()` on TEST for both services gives the real list). Before R4.
- W8-A3 DEAD alert and replay runbook; `svcport:*` KvState sweep is tracked separately in AH-C5 action 8.
- W8-I1 implement R0 in `kiorly-backend-components` (owner: backend-components maintainer, shared components rule), W8-I2 product migrations (provider, then marketplace).
