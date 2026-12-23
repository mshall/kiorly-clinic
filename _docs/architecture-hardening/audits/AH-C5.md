# AH-C5: Asynchronous communication and resilience audit (directive section 16)

Read-only. Auditor: Claude (parallel agent). Date: 2026-12-23.
Labels: CODE-READ (file:line), MEASURED, UNVERIFIED. Nothing here was MEASURED at runtime; this is a static audit.
Paths prefixed `bc:` = `mshall/kiorly-backend-components` main (read via `gh api contents`, current). `ps:` = `mshall/kiorly-provider-services` main (current). `mp-local:` = local checkout of `kiorly-marketplace` at 12116eb5 (Dec 20, STALE, not fetched; used only for greps, each such claim is marked "stale checkout"). Line numbers refer to the fetched file contents.

## Scope
Cross-service calls between Marketplace, Provider Services, the shared signed service-port layer (`bc:src/service-ports/*`), the outbox (`bc:src/outbox/*`, `bc:src/service-ports/owner-access-outbox.ts`), the Clinic link client (`bc:src/kiorly-link/kiorly.client.ts`), pay orchestration (`bc:src/pay/orchestration/pay-orchestrator.service.ts`, `bc:src/pay/psp-breaker.ts`), rate limiting (`bc:src/common/rate-limit.ts`) and the in-process job scheduler (`bc:src/common/job-scheduler.ts`). Provider booking core: `ps:apps/api/src/booking/booking.service.ts`. Not covered: DeepSeek AH-B1/B4/B7/B9, ab6e41e2 AH-B3/B6; AI gateway internals; messaging hub internals; Clinic-side (callee) idempotency; any runtime or failure-injection test (that is directive section 19).
API budget used: about 38 `gh api` calls.

## 1. Inventory: cross-service interactions (CODE-READ unless stated)

| # | Interaction | Transport | Timeout | Retry | Breaker | Idempotency | Sync or async today | Class |
|---|---|---|---|---|---|---|---|---|
| 1 | Service ports (booking, provider-directory, patient-identity, pay, notify, owner-read/write, service-handle, owner token ports) | HMAC-signed HTTP POST, `bc:http-port-transport.ts` | per op 3-10 s (`bc:port-definitions.ts:10-81`) | 2 retries (3 attempts), 150 ms then 300 ms fixed, no jitter (`http-port-transport.ts:35,53`) | per-port, per-process, 5 fails/15 s, single half-open probe (`circuit-breaker.ts`) | key required for mutating ops (client `:25` and server `port-server.ts:34`), stored 24 h in KvState (`idempotent-exec.ts:4`) | sync, plus durable queue for `pay.capture/release/refund` and `notify.send` (`port-definitions.ts:31-38`, `port-clients.ts:61-64`) | see section 2 |
| 2 | Marketplace to Clinic (KiorlyClient) | HMAC HTTP, `bc:kiorly.client.ts` | `KIORLY_TIMEOUT_MS` default 8000 (`config.ts:28`) | none (single attempt; no retry loop in `request()`) | per clinic, in-memory, 5 fails opens 30 s; GET bypasses it (`kiorly.client.ts:45`); no half-open probe | only `createBooking` sends a key (booking id, `:91-92`); `createHold`, `cancelBooking`, `rescheduleBooking`, `depositPaid`, `recordPayout` send none | sync | must-be-sync (hold, confirm); cancel/reschedule must-be-sync with unknown-outcome handling |
| 3 | Provider to marketplace handles (`SVC.availability`, `passportLaunch`, etc.) | service-handle ports (row 1) | 5 s read / 10 s command | as row 1 | as row 1 | per `SERVICE_HANDLE_EXPOSURE` | sync, fails closed for launch gate (`ps:booking.service.ts:233-237`) | must-be-sync for launch gate; others could be cached |
| 4 | Marketplace search to provider directory | port (row 1) | 4 s | as row 1 | as row 1 | n/a (read) | sync with stale cache fallback (`mp-local:marketplace-search.service.ts:29-39`, stale checkout) | already degrades correctly |
| 5 | Outbox relays (in-DB `OutboxEvent`; cross-DB `xdb.*` events; owner-access compensation) | DB rows, 5 s poll | handler-defined | max 8, `min(300 s, 1 s*2^n)`, no jitter (`bc:outbox.service.ts:7,19`) | none | `dedupeKey` unique (`:44`) | async | correct pattern |
| 6 | Pay: PSP calls | adapter HTTP | adapter-defined | max 3 routing attempts per confirm, failover only when the provider provably did nothing (`pay-orchestrator.service.ts:47,59-61`) | per PSP, in-process, half-open single probe (`psp-breaker.ts`) | business key `product:tenant:key`, request-hash check, P2002 re-read (`:141-150`), pg advisory lock (`:165`) | sync create-session; async resolve of UNKNOWN every 60 s (`:77`) | must-be-sync create, async reconcile |
| 7 | Pay product events to product callback | signed webhook POST | present (stale checkout `pay-orchestrator.service.ts:92`) | via `queueProductEvent` outbox | n/a | `X-Kiorly-Event-Id` | async | correct |
| 8 | Growth, catalog analytics, calendar, engagement notify from booking core | in-process calls awaited inline (`ps:booking.service.ts:287-288, 145-147, 713-762`) | n/a | n/a | n/a | dedupeKeys on notify | sync inline (see Finding 5) | could-be-async |
| 9 | Marketplace outbound partners (comms callbacks, rx-relay, feedback, survey, imaging, dental, flags webhook, site-plans, migration-hub, passport clients) | `fetch` / `outboundFetch` with `connection: close` (`bc:outbound-http.ts`) | present at all but two sites (stale checkout grep): `messaging/messaging.hub.ts:300,323` SNS cert fetch has no signal | none seen | `growth/integrations/circuit.ts` only | event ids on webhooks | mixed | mostly could-be-async |

Connection pools (CODE-READ, stale checkout): Prisma 7 + pg adapter, `connection_limit` URL param, else `DB_POOL_MAX`, else 10 (`mp-local:apps/api/.env.example:20-21`). One pool per service process; no separate pool for the outbox, rate limiter, port inbox (KvState), jobs or request path. Alarm at 80% of max_connections exists in `infra/tofu/modules/aws/observability/main.tf:10-20` (stale checkout). Outbound HTTP opens a new connection per request on purpose (`bc:outbound-http.ts:11-14`).

Correlation id: no correlation or request-id header is set or propagated by the port transport (`bc:port-signing.ts:12-18` builds only signature, nonce, idempotency headers) or by `KiorlyClient` (`kiorly.client.ts:52-54`). Greps of `apps/api/src` in the stale marketplace checkout for `x-request-id|x-correlation|correlationId` hit only test files. GitHub code search returned 0 for all three repos but that index is unreliable (it also returned 0 for known strings), so absence is CODE-READ for the two transports and UNVERIFIED repo-wide.

## 2. Must-be-sync vs could-be-async

Must-be-sync (an authoritative answer is needed now):
- `booking.hold`, `booking.confirm`, `booking.quote`, `booking.statusByReference` (patient-facing slot truth). Failure must be a typed 503, never a false confirmation (already so, see Finding 9).
- Launch-gate and market-state handle for NEW marketplace bookings (fails closed, `ps:booking.service.ts:233-237`).
- `pay.createDeposit`, `pay.intentForBooking` (checkout URL needed). Note `intentForBooking` is called inside `present()` for every booking view with a deposit (`ps:booking.service.ts:161`): a read path that depends on pay.
- `patient-identity` consent/guardian checks.

Could be async / already async and right:
- `pay.capture/release/refund`, `notify.send` (durable, outbox, key-deduped).
- Directory search (stale cache, correct).
- Pay UNKNOWN resolution (correct).

Non-critical operations currently on a core request path (CODE-READ, `ps:apps/api/src/booking/booking.service.ts`):
- `growth.onIntent` and `catalog.track('hold_created')` are awaited BEFORE the Clinic hold in `createIntent` (lines 287-288). A failure or latency in growth or analytics delays or fails slot holding. Whether `growth.onIntent` swallows errors is UNVERIFIED (implementation behind `BOOKING_GROWTH` port, not read).
- `move()` (every status transition) awaits `growthFact` and `syncCalendar` and `addresses.scheduleMask` after the status write and outside a try/catch (lines 130-139). A throw leaves the status committed but the caller sees an error. In `confirmLocked` the catch re-reads and returns the booking if it has moved on (lines 404-409), which masks it, but `cancel`, `reschedule` and webhook `applyEvent` have no such guard.
- `sideEffects` (notify, reminders, catalog track, deposit capture/release) is wrapped in try/catch and logged (lines 706-770): correct isolation, but it runs in-request after the transition, not through the outbox; a crash between transition and side effect loses the notification (no replay). UNVERIFIED whether `engagement.notify` itself persists durably.
- Marketplace comms and AI gateway on request path: UNVERIFIED (not traced; AI gateway has 47 files, timeouts exist in `ai-gateway.service.ts` and `openai-compat.model.ts` per stale grep).

## Findings (ranked)

### F1 (P0 candidate). Outbox relay has no claim/lease and no overlap guard: duplicate delivery with 2 instances or a slow batch
`bc:src/outbox/outbox.service.ts:49-82, 110-114`. CODE-READ.
- `processBatch` does `findMany` of PENDING/FAILED rows then delivers sequentially; no `FOR UPDATE SKIP LOCKED`, no status flip to IN_PROGRESS before the handler runs. Two app instances (or two overlapping ticks of the same process: `setInterval` fires every 5 s regardless of the previous run finishing, no re-entrancy flag) deliver the same row twice.
- Row is marked SENT only after the handler returns, so a crash after the handler also redelivers (at-least-once). Safety then rests entirely on every handler being idempotent. Port handlers are (same key replayed, `port-clients.ts:37`); `pay.deposit_captured` / `pay.review_resolved` handlers (`ps:booking.service.ts:102-103`) were not shown to be idempotent: UNVERIFIED.
- Head-of-line blocking: one slow handler (a timeout of up to 3 attempts x 10 s through the port transport) stalls the rest of the 50-row batch; backoff is deterministic (no jitter), so rows that failed together retry together.
- Ordering is `aggregateId asc, createdAt asc` (line 52), which sorts by aggregate id string rather than preserving per-aggregate order; a failed earlier event does not block a later one for the same aggregate. Consumers that need ordering must be state-guarded.
- `register()` stores one handler per type in a Map (line 28, 34): a second registration silently replaces the first. `INTERNAL_CONTRACT_EVENTS`/`RECORD_ONLY_EVENTS` are registered as no-ops and marked SENT (line 31): events with no subscriber are "delivered" to nobody and are not replayable by status.
- This is separate from DeepSeek's DEFECT-26 (relay off on TEST because `JOBS_ENABLED=false`, see below). Even with the relay on, F1 applies.

### F2 (P0 candidate). Every in-process timer, including the outbox relay, runs on every instance; the single global switch `JOBS_ENABLED` turns all of it off at once
`bc:src/common/job-scheduler.ts:1-15, 41` and `bc:outbox.service.ts:111` (`cfg().jobsEnabled`, default true, `config.ts:171`). CODE-READ.
- About 45 `setInterval` jobs (comment line 4) with no leader election, no per-job lease, no per-job enable flag. Consequence 1: scaling to N instances multiplies every job (outbox, `expireHolds` every 30 s at `ps:booking.service.ts:110`, nightly reconcile, pay resolveUnknown every 60 s). Consequence 2: DEFECT-26 is the same switch seen from the other side: `JOBS_ENABLED=false` on the provider service disabled the outbox relay and all jobs together, so `trust.onInvitationEligible` was never delivered (DeepSeek mailbox `_docs/agent-mailbox/20261223T0120Z-deepseek-to-claude-ah-b4-merged-b1-pending.md`, clinic main). Reference only; not re-audited here (fix: ws #489 merge 8016a0df per that message, UNVERIFIED by me).
- `expireHolds`/`reconcileNightly` safety on multi-instance not read: UNVERIFIED.

### F3 (P1). Service-port retry policy is fixed-delay without jitter, applies to every attempt of every caller, with no retry budget; worst-case latency chains
`bc:src/service-ports/http-port-transport.ts:35,53` and `port-definitions.ts`. CODE-READ.
- 3 attempts, delays 150 ms and 300 ms, no jitter. On a peer brown-out each caller retries in lockstep. The breaker (5 fails, 15 s) limits it per process and per port name, not per op, so a failing slow op can open the circuit for fast reads on the same port (`booking.quote` vs `booking.confirm` share one breaker keyed by port name, `:29`).
- Worst case for one `booking.confirm` is 3 x 10 s + 0.45 s = 30.45 s; for `pay.createDeposit` the same; a caller doing `confirm` then `createDeposit` can hold a request for about 60 s with no end-to-end deadline or timeout budget propagated downward. The directive asks for timeout budgets: none exist.
- Retry decision treats 429 and all 5xx (except 501 and the one domain code) as unavailable and retries, without honouring `Retry-After`. 429 retried after 150 ms amplifies the overload the 429 signals.
- Breaker is in-memory per process: N instances need 5N failures to all open; no shared state. Half-open lets exactly one probe (good) but a blocked caller gets PORT_CIRCUIT_OPEN instantly (good; load shedding at the client).
- No bulkhead: ports share one process, one Prisma pool (default 10), one event loop. A slow `booking` peer ties up request handlers (each up to 30 s) and can exhaust the pool for unrelated routes. UNVERIFIED whether handlers hold a DB connection during the remote call (the code comments say the owner access flow avoids this).

### F4 (P1). Duplicate-hold risk: `createIntent` has no client idempotency key; a retry after an unknown outcome creates a second BookingIntent and a second Clinic hold
`ps:apps/api/src/booking/booking.service.ts:240-326`. CODE-READ.
- `const id = newId('kx_bk')` (line ~276) on every call; `holdExternalRef` derives from that id. A patient double-tap, or a client retry of the 503 `CLINIC_SYSTEM_BUSY {retryable:true}` (lines 267, 313-314), is a NEW intent with a NEW external ref, so the Clinic cannot dedupe the second hold. No unique constraint on (sub, providerId, startsAt) is visible in the code read (schema not read: UNVERIFIED).
- On hold timeout the code marks the intent EXPIRED with `CLINIC_SYSTEM_BUSY` (lines 313-314) without a follow-up lookup, while the Clinic may have created the hold ("outcome unknown"). A ghost hold then blocks the slot until the Clinic expires it (default `holdMinutes`). `releaseHold` is only called by the patient-release path (line 325) and OUT_OF_COVERAGE.
- Contrast: `confirm` does this correctly (lease CAS on `callState`, UNCERTAIN state, GET by ref before retry, key = booking id; lines 329-460). That protects against duplicate CONFIRMED bookings (the severe case). Duplicate hold is a lower-severity availability leak, not a duplicate booking.

### F5 (P1). `cancel` and `reschedule` to the Clinic have no idempotency key and no unknown-outcome handling
`bc:kiorly.client.ts:101-103, 135-137`; `ps:booking.service.ts:505-535`. CODE-READ for client and caller; Clinic-side behaviour UNVERIFIED.
- Any KiorlyTransientError (timeout, 5xx, circuit open) becomes a retryable 503 with no state mark (no UNCERTAIN, no lookup). If the Clinic applied the reschedule and the response was lost, the patient's retry hits a slot that is the patient's own new slot and gets 409, which the provider reports as `SLOT_TAKEN` (lines ~523-525) while the Clinic has the reschedule. Divergence is resolved only by later events or nightly reconcile (`reconcileNightly`, UNVERIFIED depth).
- `depositPaid` (`kiorly.client.ts:138-139`) also has no key; relies on `paymentRef` natural dedupe on the Clinic side: UNVERIFIED.

### F6 (P1). Idempotency store: in-flight reservation turns a legitimate retry into a definitive 4xx; storage is the primary application DB
`bc:idempotent-exec.ts:22,33-37`, `port-state-store.ts:37-47`, `http-port-transport.ts:51`. CODE-READ.
- Scenario: caller times out at 10 s (op timeout) while the handler is still running; transport retries with the same key; callee returns `409 REQUEST_IN_FLIGHT`. In the transport a 409 is `status >= 400`, so it throws `PortError` (definitive) after `br.success()` and is NOT retried (line 51). The caller sees a hard failure although the first call may complete. The comment in `idempotent-exec.ts:14` says "(retryable)" but the transport never retries it. Result: the outcome is unknown to the caller and no automatic re-poll.
- A 5xx/exception releases the key (line 29): if the handler committed partial state before throwing, the retry re-runs the handler; handlers must be internally idempotent. For the Clinic-facing booking confirm this holds; for others UNVERIFIED.
- Every port request writes 2 to 3 KvState rows on the callee primary DB (nonce claim at `port-server.ts:31`, idempotency claim, result write). That is the inbox, sharing the pool and DB with business tables. Expiry cleanup of `svcport:*` rows: not seen (UNVERIFIED), possible unbounded growth.
- Ordering of checks in `port-server.ts` consumes the nonce before parsing: a retry with a fresh nonce is fine; a duplicated delivery with the same nonce gets 409 REPLAYED (a 4xx, definitive).

### F7 (P2). Rate limiting is Postgres-backed on the same DB as core, no load shedding, no per-tenant quota
`bc:src/common/rate-limit.ts` (PgRateLimiter), usage list from stale checkout (`rx-verify-limiter`, `widget-limiter`, `growth-limiter`, `leads`, `comms.guard`, assistant). CODE-READ.
- Each limited request does one atomic upsert on `RateLimitBucket` (good: correct across instances, cannot over-admit) but under attack every refused request still costs one DB round trip from the shared pool of 10; there is no in-memory pre-filter, no concurrency cap, no queue-depth shedding, no per-service in-flight limit, no `Retry-After`-based client backoff in the port transport. Fixed window admits up to 2x at edges (documented, accepted).
- Tenant-level (clinic/provider) quotas and noisy-neighbour protection (directive 17): not found for the service ports or booking endpoints; widgets and assistant have limiters. Booking `createIntent` rate limit by patient: UNVERIFIED.

### F8 (P2). No correlation or trace id on any cross-service hop
Described above. CODE-READ for the two transports. Consequence: a failure in provider reachable only from a marketplace request cannot be joined across logs; directive section 23 requires correlation ids. Idempotency key could serve as a weak join key for mutating ops only.

### F9 (positive, keep). Booking confirm, payment create and the durable-queue path are well designed
- Confirm: in-process chain plus DB compare-and-set lease on `callState` (45 s), others wait 10 s then 503 retryable, post-check to avoid expiring a Clinic-confirmed booking, lookup before retry, key = booking id (`ps:booking.service.ts:329-460`). No false confirmation: unreachable Clinic returns `CLINIC_SYSTEM_BUSY` with status HELD.
- Pay create: request-hash idempotency, P2002 race handling, `pg_advisory_xact_lock`, attempt row committed before the PSP call, PSP call outside a transaction, failover only when the PSP provably did nothing, UNKNOWN resolved only by the original PSP (`bc:pay-orchestrator.service.ts:47-61,136-232`). Duplicate-payment risk through this path is low (CODE-READ). Residual: a patient who gets two checkout sessions through F4 (two intents) pays two deposits; each is tied to its own booking and refundable via the normal path. Duplicate PSP charge for one intent: not found.
- Port durable ops enqueue to the outbox only when the peer is unavailable AND the op is flagged durable AND a key is given, with dedupe key `svc.port:<port>.<op>:<key>` (`port-clients.ts:61-63`): idempotent re-enqueue. Owner-access intent outbox records compensation plans before remote writes with stable keys (`owner-access-outbox.ts:6-19`).
- Marketplace search degrades to a stale cache (row 4).

### F10 (P2). KiorlyClient breaker has no half-open probe and skips GETs
`bc:kiorly.client.ts:22-42, 45`. CODE-READ. After the 30 s open window all callers pass concurrently (no single-probe), and the first failure re-opens (fails stays at or above 5). GET requests (slots, getBooking, getQueueEstimate) bypass the breaker, so reads keep hammering a down Clinic up to the 8 s timeout each, and `lookup()` after an unknown outcome relies on exactly these GETs. No retry in this client (good: no retry storm from it); the retry multiplier comes from patient clients and the port layer.

### F11 (P3). Minor
- `bc:outbound-http.ts` forces `connection: close` on every outbound call: no keep-alive pooling, extra TCP/TLS per call and ephemeral-port pressure under load; documented reason is a macOS/undici socket race, not a production one. MEASURED: no.
- SNS certificate fetch in `mp-local:messaging/messaging.hub.ts:300,323` has no abort signal (stale checkout; other outbound sites have timeouts).
- `OUTBOX_MAX_ATTEMPTS` 8 with `min(300 s, 2^n s)` gives a total delivery window of about 8.5 minutes before DEAD (1+2+4+...+128 s = 255 s plus the 5 s poll; arithmetic, not measured). A peer outage longer than that kills `pay.capture` and `notify.send` events; recovery is manual `replay(id)` (`outbox.service.ts:85`). DEAD events only produce a log line; `stats()` has `lagAlert` for pending lag but no DEAD-count alert path was seen (UNVERIFIED wiring).

## Retry-storm, duplicate-booking, duplicate-payment risk summary

| Risk | Level | Evidence | Mitigated by |
|---|---|---|---|
| Retry storm on peer brown-out | Medium | F3 (no jitter, no budget, retries 429, per-process breaker), outbox lockstep backoff (F1) | per-port breaker, single probe |
| Duplicate confirmed booking | Low | F9 | lease CAS, key = booking id, lookup before retry |
| Duplicate/ghost hold | Medium | F4 | Clinic hold expiry only |
| Divergent reschedule/cancel after lost response | Medium | F5 | later events and nightly reconcile (UNVERIFIED) |
| Duplicate PSP charge for one intent | Low | F9 | advisory lock, hash, state machine |
| Duplicate outbox delivery | Medium | F1 | handler idempotency (must be audited) |
| Lost event when relay off | High on TEST today | F2 / DEFECT-26 (DeepSeek) | fixed by ws #489 (UNVERIFIED) |

## Risks
1. Scaling to 2+ instances (needed for rolling deploy without downtime, Egypt launch) multiplies all timers and outbox relays (F1, F2) before any multi-instance test has been run.
2. A single wide switch (`JOBS_ENABLED`) couples unrelated safety jobs (outbox, hold expiry, reconcile) so a config mistake silently stops cross-service delivery (already happened, DEFECT-26).
3. Failure experiments in directive section 19 (B Provider offline, D Messaging offline, F payment provider offline) will measure real values for F3/F4 only after the budget/jitter gaps are decided; running them now would document the gaps, not the fix.
4. Static audit only: no request was exercised, no latency or queue depth measured; severity ranks are structural.

## Recommended next actions (proposed owner, priority)
1. P0: Add claim/lease to `OutboxService.processBatch` (`SKIP LOCKED` or CAS to IN_PROGRESS with lease), a re-entrancy guard on the timer, and jitter in `backoffMs`; add a negative test with two relays on one table. Owner: backend-components maintainer (shared component rule, semver minor). Also audit every registered handler (`pay.deposit_captured`, `pay.review_resolved`, xdb subscribers) for idempotency. Priority P0.
2. P0: Replace the single `JOBS_ENABLED` switch with per-job enable plus leader/lease for singleton jobs; add a startup assertion/health signal "outbox relay running" per service (extends DEFECT-26 fix). Owner: backend-components + service owners (provider, marketplace). P0.
3. P1: Port transport: full-jitter backoff, retry budget per port (token bucket), honour `Retry-After` and do not retry 429 immediately, per-op breaker or per op-class breaker (read vs mutating), deadline propagation (timeout budget header) and a cap on total call time. Treat `REQUEST_IN_FLIGHT` as retryable with the same key. Owner: backend-components. P1.
4. P1: Add an idempotency key to booking `createIntent` (client-supplied header persisted with a unique (sub, key)) and a lookup or release-hold step after a hold timeout; mirror UNCERTAIN handling for `cancel` and `reschedule`, and send keys (needs a Clinic-side contract change, coordinate via mailbox with the Clinic owner). Owner: provider-services booking owner. P1.
5. P1: Move non-critical work off the booking request path: wrap `growth.onIntent`, `catalog.track`, `growthFact` in `move()` as best-effort (catch and log) or enqueue via outbox; keep `sideEffects` but write notifications through the outbox in the same transaction as the transition. Owner: provider-services. P1.
6. P2: Add correlation id (`x-correlation-id`, generated at the edge, forwarded in `signPortRequest`, `KiorlyClient`, outbox payload metadata, logged) and include it in the signed headers set. Owner: backend-components. P2.
7. P2: Rate limiting/load shedding: in-process pre-filter and global in-flight cap per service; per-tenant quotas for booking and port endpoints; dedicated small pool (or separate schema pool) for the rate limiter, outbox and port inbox so they cannot starve business traffic; document pool sizing against `max_connections` per directive section 20. Owner: platform/ops. P2.
8. P2: KiorlyClient half-open single probe and breaker on GETs; DEAD-event alerting and replay runbook; `svcport:*` KvState retention sweep. Owner: backend-components. P2.
9. P2: Feed items 1-4 into the section 19 failure-isolation experiments (B, D, F) as expected-behaviour assertions after fixes land. Owner: AH failure-isolation lane. P2.

## Open questions
1. Do the outbox handlers (`pay.deposit_captured`, `pay.review_resolved`, `xdb.*`) tolerate duplicate delivery? Not read.
2. How many instances of provider and marketplace run on TEST and on the pilot today? (determines whether F1/F2 are live or latent.) UNVERIFIED.
3. What do `growth.onIntent`/`growth.fact` and `engagement.notify` do on failure and do they write durably? Behind `BOOKING_GROWTH` and `EngagementService`, not read.
4. Does the Clinic API dedupe `POST /holds` on `externalRef`, and is `POST /bookings/:ref/cancel|reschedule` idempotent? Clinic repo not read (out of task scope).
5. Is there a schema-level uniqueness guard on `BookingIntent` (sub, provider, start)? Schema not read (AH-B3 territory).
6. Is `KvState` expiry swept anywhere? Not found in the files read.
7. Is the marketplace checkout used here (12116eb5, Dec 20) materially behind main? The greps marked "stale checkout" should be re-run on current main by whoever picks up the fixes.
