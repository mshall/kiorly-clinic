# P12-02 `MessageLog` wiring: decisions for the raw sends, the inbound path, the admin routes, tests, PR split (design, W945)

Task **P12-02** (wave W1, relation 9) of `_docs/separation/AH_C2_PHASE_B_12_RELATIONS_TASKS_2026-12-27.md`. Author `claude-w945` for `claude-coordinator`, 27 Dec 2026.

**Docs only.** No code, flag, gate, migration, route, config or deployment is changed. Nothing was run against a service, TEST or LIVE. No secret, no PHI, no real data. Every statement below is labelled `STATIC` (source read at the pins, not executed), `PROPOSAL` (a choice made here, not yet reviewed or built), or `UNVERIFIED`. No AH-C2 criterion is marked MET. Sizes and counts of PRs are ESTIMATE.

## 0. How this relates to the notes already on main

| Existing note | What it decides | What this note adds |
|---|---|---|
| `AH_C2_P12_01_W1_CALLSITE_INVENTORY_2026-12-27.md` (+ JSON, script; PR 763) | the 238 W1 call sites, 0 uncategorised | nothing re-counted; W942's `MessageLog` slice (mailbox `20261226T1955Z-claude-w942-...`) is used for the 18 sends |
| `AH_C2_P12_02_MESSAGELOG_WIRING_DESIGN_2026-12-27.md` (DeepSeek) | the template path (`EngagementService.notify` routed to `notify.send`), timer guards, `CommsWebhooksModule` decoupling (option A), `MessagingOwnerModule`, PRs P12-02-1, -2, -3a, -3b, six probes, decisions D1 to D6 | does **not** repeat them; this note decides what that note left open: **D5** (raw sends, inbound), **D6** (the `ops` views), the guards, the tests and seed, the three meanings of "17", the open questions of W942, and PR numbering for P12-02-4 to -8 |

Where this note and the DeepSeek design disagree, the disagreement is named in section 9 and nothing is silently overridden. The DeepSeek D1 (not one PR; first cut -1, -2, -3a, -3b), D2 (option A), D3 (durable queue, empty list) and D4 (V7-I guard blocks the patient-notice path) are taken as given.

Pins read (STATIC):

| Repo | Ref | Note |
|---|---|---|
| Clinic | `origin/main` `7fa5bbed` | tasks file, W942 mailbox, both P12 notes |
| Marketplace | `origin/main` `56f072b7` (PR 617) | `libs.lock.json` still pins `@kiorly/platform` `e1b680de` (0.34.0), as W942 read |
| backend-components (BC) | `origin/main` `b903a8c0` (0.46.0) | diff to the DeepSeek pin `362001a0` is 0 lines in `src/messaging`, `src/ops`, `src/comms`, `src/engagement`; 5 files in `src/service-ports` (owner-clients, port-contract), none touching `notify`. Line numbers of `messaging.hub.ts` (`:168` create, `:237` inbound create) hold. |

## 1. Decision summary

| # | Question | Decision (class A, PROPOSAL) | Reversible by |
|---|---|---|---|
| 1 | The 14 sends `notify.send` cannot carry | **New additive S1 op `notify.sendDirect` on the existing `notify` port**, a closed `purpose` enum, not "leave on the owner" | flag back to LOCAL: callers keep a local `MessagingHub` until the exclusions are applied |
| 2 | Inbound `hub.receive` and `hub.onInbound` | **Owner records the row through a new op `notify.receiveInbound`; the Marketplace keeps the HTTP ingress and runs the booking handler itself**, with a Marketplace-side handled marker. No owner-to-Marketplace relay is needed for the one real ingress. | same flag |
| 3 | The 4 unnamed `OpsController` routes plus the 2 named | **S5**, one extracted owner controller; guards copied by decorator and proven equal by a metadata test and a role-pair probe; edge rules after P12-08 | remove exclusion first, then edge rules |
| 4 | Tests and demo seed | 15 spec files keep running unchanged in LOCAL mode; new REMOTE-mode specs on the two-service fixture; `seed-demo.ts` stops writing `MessageLog` in the same PR as the first exclusion | revert the PR |
| 5 | "17" | split into four named measures (section 6) | wording only |
| 6 | PR split | 9 PRs after the DeepSeek first cut (section 8), 0 founder questions expected | n/a |

## 2. The 14 raw sends: a new owner op, not "leave on the owner" (decision 1)

### 2.1 Why not "leave them on the owner process"

STATIC: the 14 sites are ordinary Marketplace modules (`channels` 1, `partner-leads` 1, `passport-v3-g4` 1, `ai-gateway` 4, `availability` 1, `leads` 6; W942 section 3). They hold Marketplace-owned data (`ChannelConversation`, `Lead`, booking state) and Marketplace-owned copy. "Leaving them on the owner" would mean running those modules on the owner, which moves Marketplace business logic to the platform process and reverses the separation. It is also impossible while the same modules call `catalog`, `booking` and `waitlist` handles of the Marketplace zone. Rejected. Keeping them calling a local `MessagingHub` is the "today" state and is the explicit LOCAL fallback (rollback), not the target.

### 2.2 Where the op lives

`notify.sendDirect` is **an additive op on the existing `notify` port** (`service-ports/port-definitions.ts`, handler registry in `shared-port-handlers.ts`), not a new port and not an op of `comms-owner`.

Reasons (STATIC): the `notify` port already has the signed transport, the 24 h idempotency store (`execIdempotent`: same key and body = stored answer, same key and other body = `409 IDEMPOTENCY_KEY_REUSED`, in flight = `409 REQUEST_IN_FLIGHT`), the `durable` outbox mode and the `SEPARATION_PORT_NOTIFY_REMOTE` switch, and the `comms-owner` port states "Sends stay on the `notify` port" (header of `common/ports/comms-owner-port.ts`). The contract itself follows the **owner-port pattern (S1)** of `pay-owner` and `comms-owner`: a pure types-and-rules file with an `assertDirectSendCall` run on both sides of the wire, a closed enum, a command `issuedAt` no older than 15 minutes (so a key replayed after the 24 h record expired is refused, not re-run), typed errors, a fail-closed REMOTE client (never an empty success), LOCAL as the default, anything but `true` or `false` in the flag is a start-up error.

New files (PROPOSAL, BC, additive): `src/common/ports/direct-send-port.ts` (types, enum, limits, `assertDirectSendCall`), the handler registration beside `notify.send` in `shared-port-handlers.ts` (one new `registry.register('notify', 'sendDirect', ...)`), a REMOTE client method on `PortClients`, a LOCAL implementation that calls the same owner function in process. `notify.send` is not edited.

### 2.3 The op contract (PROPOSAL)

**Request** (all fields validated by `assertDirectSendCall` before any state is touched; unknown fields are rejected, not ignored):

| Field | Rule |
|---|---|
| idempotency key (transport header, mirrored in `dedupeKey`) | required, 8 to 120 safe characters, **one per logical message, owned by the caller and built from the business event** (e.g. `lead-reveal-otp:<leadId>:<attemptNo>`), never a digest of the values (the DEFECT-19 lesson of the G2 design: ON, OFF, ON must be three effects) |
| `issuedAt` | ISO time, at most 15 minutes old and 60 s in the future |
| `purpose` | closed enum, section 2.4; sets the channels allowed, the message class, `durable` or not, the rate limit and whether `body` is accepted |
| `recipient` | `{ kind, value }` with `kind` one of `PHONE_E164` (WhatsApp, SMS), `EMAIL`, `DEVICE_TOKEN` (opaque), `SUB` (a subject id the owner resolves; no address crosses the wire). Format checked per kind; one recipient per call, or `targets` (at most 4, one per channel) for the failover form. A bulk list is rejected (no list-all, no fan-out larger than 4) |
| `channel` or `targets` | must be inside the channels the `purpose` allows; `PUSH` accepts only `DEVICE_TOKEN` or `SUB` |
| `templateId` | must be on the allow-list of the `purpose`; unknown id is `400 DIRECT_SEND_BAD_INPUT` |
| `locale` | `ar`, `en`, `fr`, `es` |
| `variables` | map of string to string, at most 20 keys, each value at most 500 characters |
| `body` | accepted only for purposes flagged `conversational` or `renderedByCaller` (today every caller passes a rendered body); at most 4096 characters; the end state is owner-side rendering from `CommsTemplate` (P12-29), after which the field is removed by a minor version |
| `data` | PUSH deep-link data, ids only; keys on a fixed allow-list; never PHI |
| `market` | ISO 3166-1 alpha-2, default `EG` |

`messageClass`, `conversational`, `sender`, `unsubscribeUrl` and `providerOrder` are **not** request fields: they are derived from `purpose` at the owner (a caller cannot ask for a more permissive class). `MARKETING` is **not allowed** on this op in v1.

**Answer** (never carries a recipient, a body, a code or a link): `{ outcome: 'SENT' | 'FAILED' | 'SUPPRESSED' | 'ACCEPTED', channel, messageLogId, retryable }`. `messageLogId` is the owner row id (an opaque string, see open question Q5).

**Errors** (typed, stable codes): `400 DIRECT_SEND_BAD_INPUT`, `403 DIRECT_SEND_CALLER_NOT_ALLOWED` (the owner's allow-list of callers, `SEPARATION_PORT_ALLOWED_CALLERS`), `409 IDEMPOTENCY_KEY_REUSED`, `409 REQUEST_IN_FLIGHT` (retryable with the same key), `429 DIRECT_SEND_RATE_LIMITED` (with `Retry-After`), `503 DIRECT_SEND_UNAVAILABLE` (owner down and the `purpose` is not durable). The REMOTE client never turns a failure into a success and never falls back to a local hub.

**Idempotency** (STATIC basis `idempotent-exec.ts`): the stored copy holds the body hash and the answer only; for the SECURITY purposes `redactStored` is set so a stored copy never holds a link or code, `ttlMs` is capped at 15 minutes for them. A definitive 4xx is stored, a 5xx or exception releases the key. Two calls with the same key and body produce **one** `MessageLog` row per outbound channel attempt (a failover call produces one row per attempted channel, as `sendWithFailover` does today) and zero rows on the replay.

**Rate limits** (PROPOSAL, owner side, using the existing `common/rate-limit.ts`; numbers are starting values to be confirmed in the PR and are config, not hard-coded): per `(caller, purpose)` 120 per minute; per `(purpose, recipient hash)` 5 per hour for `SECURITY` purposes, 20 per hour for the others; per recipient hash 60 per day across purposes. The limiter key is a **keyed hash of the recipient** (the hub's `addressHash`), never the address. Exceeding a limit is `429`, writes no `MessageLog` row, and is logged as a count with the purpose only.

**No PII in logs** (rules the PR must test): the handler logs `purpose`, `channel`, outcome code and `messageLogId` only; no recipient, no body, no variables, no `data`. The `MessageLog` row keeps today's behaviour (`recipient` and `body` only in mock mode, masked recipient otherwise). The idempotency store and the Marketplace outbox (durable queue) never contain a response with an address. The request payload of a durable call sits in the caller's outbox until done: for that reason the SECURITY purposes are **not durable** (section 2.4) and the outbox purge removes the payload on `DONE`.

**Mock providers only** (STATIC rule for every Kiorly agent): the op runs the same `MessagingHub.send` code as today, so `MESSAGING_MODE` and the per-channel provider mode decide mock or real. No real provider, credential or recipient is used in any test or TEST evidence of this task; the fixture owner runs in mock mode, and a test asserts the op refuses to start a REMOTE client against a real-mode owner in the scratch pair.

**Suppression and consent parity** (PROPOSAL, one behaviour delta, stated openly): today a raw `hub.send` only checks the EMAIL hard-bounce suppression (`hardSuppressed` in `messaging.hub.ts`); WhatsApp and SMS opt-outs (`STOP`) are checked, if at all, by the caller. The owner op adds one check before the hub call for every purpose except the SECURITY ones: an active `CommunicationSuppression` row (`liftedAt` null) for the address hash on the channel or `ALL` gives `outcome: 'SUPPRESSED'`, no adapter call and no `MessageLog` row. This is stricter than today and is the reading of the acceptance "a suppressed recipient is never sent to". It is a class A choice (it only withholds a message); if the coordinator prefers byte-identical behaviour, the check is a flag `DIRECT_SEND_ENFORCE_SUPPRESSION` (default on in REMOTE, off in LOCAL) and the parity matrix records the delta as a known row. SECURITY purposes (OTP, reveal link) keep today's behaviour (a person who just asked for a code is not blocked by an old marketing opt-out) and are limited by the rate limits instead.

### 2.4 The `purpose` enum (PROPOSAL; mapping UNVERIFIED until PR P12-02-4 reads each site)

W942 identified the sites but not their per-site classes. The mapping below is built from W942 section 3 and the file names; **each row must be confirmed by reading the call site in P12-02-4** and the enum may gain a value, never a free-text purpose.

| `purpose` | Marketplace sites (W942) | Channels | Class | `durable` | `body` | Rate limit tier |
|---|---|---|---|---|---|---|
| `WA_BOOKING_REPLY` | `channels/whatsapp-booking.service.ts:49` | WHATSAPP | TRANSACTIONAL, conversational | yes | caller-rendered | normal |
| `PUSH_PASSPORT_LINK` | `passport-v3-g4/link-notification.service.ts:61` | PUSH | TRANSACTIONAL | yes | no (template) | normal |
| `OPS_LEAD_ALERT` | `partner-leads/lead-alerts.service.ts:143` | EMAIL, WHATSAPP (staff) | TRANSACTIONAL | yes | no | normal |
| `AI_ASSISTANT_REPLY` | `ai-gateway/assistant/assistant.router.ts:45`, `assistant.orchestrator.ts:336` | WHATSAPP | TRANSACTIONAL, conversational | yes | caller-rendered | normal |
| `AI_COST_ALERT` | `assistant.cost.service.ts:321, 336` | EMAIL, SMS, WHATSAPP (staff) | TRANSACTIONAL | yes | no | normal |
| `AVAILABILITY_NOTICE` | `availability/availability.service.ts:219` | EMAIL, SMS, WHATSAPP | REMINDER (people who asked) | yes | no | normal |
| `LEAD_ACK_AND_TEAM_NOTICE` | `leads/lead-notifier.ts:40, 48, 70, 91` | EMAIL | TRANSACTIONAL | yes | no | normal |
| `LEAD_REVEAL_LINK`, `LEAD_REVEAL_OTP` | `leads/lead-reveal.service.ts:126, 197` (`sendWithFailover`) | EMAIL, SMS, WHATSAPP (failover form) | **SECURITY** | **no** | no | strict |

Count check: 1 + 1 + 1 + 2 + 2 + 1 + 4 + 2 = 14 sites. The `AI_ASSISTANT_REPLY` and `AI_COST_ALERT` split across the 4 `ai-gateway` sites, and the `availability` class (`REMINDER` versus `MARKETING`), are the two places where the mapping is least certain (UNVERIFIED). **Trigger for a founder question** (section 9): if `AVAILABILITY_NOTICE` turns out to be marketing, the op does not accept it and the send stays blocked until consent evidence exists, which is class F (legal wording or consent).

Open question 2 of W942 (SECURITY sends and latency): decision **synchronous, non-durable** for the two SECURITY purposes. A delayed one-time code or reveal link is useless and unsafe, `sendWithFailover` is synchronous today, and the 10 s port timeout is above the provider path. If the owner is down the caller gets `503 DIRECT_SEND_UNAVAILABLE` and the existing user-facing error path; no queued payload with a code is created. Class A.

### 2.5 What the op does not cover

`CommunicationSuppression` writes (`channels` STOP, `growth`, `patient`) and `DeviceToken` reads are other W1 relations (the 35 gap sites of the W1 note) and are not part of this op; the STOP path of the booking handler is addressed in section 3.3 only as far as the inbound op touches it. `hub.setConfigSource` (open question 4) is decided in section 7.

## 3. The inbound path (decision 2)

### 3.1 Findings (STATIC)

1. **There is exactly one real inbound ingress**, in the Marketplace: `channels/channels.controller.ts` `POST channels/whatsapp/booking-intents` (HMAC-signed with `WHATSAPP_WEBHOOK_SECRET`, flag `kiorly.whatsapp_booking`), which calls `hub.receive` (`:44`). The library's provider webhook `messaging/webhooks/:channel` handles **delivery status only** (`handleStatusWebhook`), not inbound text; `dev/messaging/inbound` is the dev simulation of the same call. The Meta payload mapping for real inbound is a go-live item named in the controller's own comment (UNVERIFIED how far it is done).
2. `hub.receive` (`messaging.hub.ts:229-262`) is replay-safe on `providerRef`, writes the IN row, stamps the WhatsApp 24 h window, performs the STOP-keyword suppression, runs the `replyRouters` (ADR-101 reply forwarding to the product that sent a message) and finally the in-process handler registered with `onInbound`.
3. The handler is `WhatsAppBookingService.handle` (Marketplace), a state machine over `ChannelConversation`, booking, catalog and waitlist handles, with replies sent by `hub.send` (the `WA_BOOKING_REPLY` purpose of section 2.4).
4. The comms owner already has an owner-to-product event path (`CommunicationReply` through the outbox, `{callbackUrl}/replies`, signed, per product, `replyRouting` flag). It routes a **reply to a message that product sent**; an unsolicited patient message that starts a booking conversation is not a reply to a `Communication`, so that path does not apply without a new event type.

### 3.2 Decision

**Who owns what.** The owner owns the IN row, the window stamp, the STOP suppression and the reply routers (all inside `hub.receive`). The Marketplace owns the HTTP ingress (route, HMAC secret, flag) and the booking handler. This keeps the HMAC secret and the booking logic where they already are and needs no owner-to-Marketplace event at all.

**How the Marketplace receives events.** It does not need to: it calls the owner and then runs its own handler. New op `notify.receiveInbound` (idempotent on `providerRef`, same contract style as section 2.3; request: `channel`, `from`, `text` at most 1000, `buttonPayload` at most 200, `providerRef` at most 100, `occurredAtMs`, `contextRef`, `market`, `kind`; answer: `{ logId, duplicate }`). The owner runs the current `hub.receive` body **minus the `onInbound` handler step** (a REMOTE flag on the owner sets no inbound handler; the dev route keeps its LOCAL behaviour). Because the owner holds the STOP suppression and window, the STOP keyword is handled at the owner and the answer carries `stopHandled: boolean` so the Marketplace handler can skip its second suppression write (the duplicate `suppression.add` at `whatsapp-booking.service.ts:86` is a W1 gap, not a `MessageLog` write, and stays as it is in this task).

**Marketplace side order (PROPOSAL):**

1. verify the HMAC (unchanged), claim `providerRef` in a Marketplace-owned handled marker (insert-if-absent: reuse the existing Marketplace idempotency store, or one additive column on `ChannelConversation`, decided in P12-02-6);
2. call `notify.receiveInbound` (same key = `providerRef`); owner down = `503`, the provider retries the webhook, the marker is not marked done;
3. run `WhatsAppBookingService.handle({ ...m, logId })`;
4. mark the marker done, return `{ inboundId: logId }`.

**Failure modes (PROPOSAL, each becomes a test):**

| Failure | Result |
|---|---|
| owner down at step 2 | 503 to the provider, nothing recorded anywhere, retry later is a first delivery |
| owner recorded, Marketplace crashes before step 3 | retry: marker not done, step 2 returns `duplicate: true`, handler runs (at-least-once handler), marker done |
| handler throws after side effects | existing `fail(...)` path of the state machine; retry re-enters with `duplicate: true`; the handler's booking confirm already carries an Idempotency-Key, and a new test asserts a double delivery of each state creates 0 duplicate holds |
| duplicate delivery after done | marker says done, 200 with the stored `logId`, handler not run (today's `duplicate` behaviour) |
| `providerRef` missing | no dedupe possible (today as well); the op uses a Marketplace-generated key per request and the test documents that a provider without ids can double-deliver |

**Why not the alternative "owner-side webhook plus relay".** It needs the HMAC secret, the flag and the booking handler on the owner or a new signed event type plus a Marketplace receiver (the shared `/webhooks/kiorly` receiver is itself a candidate to move under P12-31, and the D2 option A keeps it mounted only for now). It adds a second delivery hop and a second failure surface for a path whose only ingress is already a Marketplace route. Kept as the fallback if a future real provider posts directly to the owner; then the existing `CommunicationReply` outbox event type is extended, not a new transport.

**Dev route.** `dev/messaging/inbound` stays on the owner (section 5); in a REMOTE Marketplace it posts to the owner and the booking bot would not run (no handler there). The dev flow that drives the bot in TEST uses the Marketplace's `channels/whatsapp/booking-intents` with a signed body instead; the test helper is added in P12-02-8.

## 4. The admin routes: S5 with preserved guards (decision 3)

### 4.1 Routes in scope

| Route | Controller | Guard (STATIC, from decorators) | Moves how |
|---|---|---|---|
| `GET /admin/messaging/channels` and children (named) | `MessagingOpsController`, 10 routes | `OpsOnly` on reads, `SuperAdminOnly` on the writes (`test-send`, `connection-check`, `email/domain-check`, `whatsapp/templates/sync`, `.../submit`, `:channel/webhook/reveal`) | whole controller into `MessagingOwnerModule` (DeepSeek section 4.2) |
| `GET /admin/comms/communications` (named) | `CommsAdminController`, 13 routes | `@Roles('ops_admin','super_admin')` (and `@Roles('super_admin')` on some) | `CommsModule` excluded on the business process (DeepSeek section 4.1) |
| `GET /admin/messaging/log`, `GET /admin/messaging/stats`, `POST /admin/messaging/log/:id/simulate`, `POST /admin/messaging/delivery-tick` (the four unnamed) | `OpsController` (`ops/ops.controller.ts:143-155`), class `@OpsOnly()` | `OPS_ROLES` for all four (`simulate` and `delivery-tick` are writes in mock mode and are **not** `SuperAdminOnly`) | extracted, section 4.2 |
| `GET /admin/messages` (fifth, a `Message` read, name trap `engagement.messageLog`) | `OpsController:141` | `OpsOnly` | extracted with the four, but belongs to the `Message` relation; the move is one extraction, the relation accounting stays under `Message` |

### 4.2 Extraction and guard preservation

1. **One controller, moved not copied.** BC creates `OpsMessagingController` (`@Controller('admin')`, class `@OpsOnly()`) in `MessagingOwnerModule` and **removes the five methods from `OpsController`**. If both classes kept the same method the route would register twice in the owner process. The method bodies, the DTOs (`MessageLogDto`, `MessageLogItemDto`, `MessagingStatsDto`, `DeliveryTickDto`) and the recipient stripping (`const { recipient: _r, ...m }`) are moved byte for byte; the OpenAPI output must be identical (the committed `kiorly-api.v1.openapi.json` shows 0 diff, which is also the proof of the same DTO and decorator surface).
2. **Guards identical at the owner.** The roles come from decorators, but the *effective* gate is the global guard chain (JWT, roles, workspace table `canAccessWorkspace`, step-up). Three checks, all in P12-02-7:
   - a **metadata test**: for each of the 5 + 10 + 13 operations, the reflected `roles` and step-up metadata before the move (taken from `OpsController`, `MessagingOpsController`, `CommsAdminController` at the old commit, stored as a fixture) equal the metadata after the move; a deliberate change of one role must turn it red;
   - a **role-pair probe** on the two-service scratch pair for every route: no token = 401 on both the old single-process path and the owner path, a patient token = 403 on both, an `ops_admin` token = the same 2xx on `OpsOnly` routes and 403 on `SuperAdminOnly` routes, a `super_admin` token = 2xx; status class equality (not body equality) per pair;
   - an assertion that the owner process boots the **same `APP_GUARD` set** (the guard-order comment in `app.module.ts` is kept; `MessagingOwnerModule` adds no `APP_GUARD`) and that the owner validates tokens from the same issuer as the Marketplace (UNVERIFIED at the owner today; P12-02-7 proves it with a token minted by the fixture issuer).
3. **No guard is widened or narrowed.** In particular `simulate` and `delivery-tick` stay `OpsOnly` (broader than `SuperAdminOnly`) and the `SuperAdminOnly` writes keep no `@StepUp`; W942 question 3 (no step-up seen) is **not changed here** and is forwarded to the specialist review (SPECIALIST_REVIEW_POLICY) as an observation, not as a finding (STATIC: decorators only; the effective gate is UNVERIFIED).
4. **Mock-only writes.** `simulate` and `delivery-tick` change rows only in mock mode (STATIC `messaging.hub.ts:272-290`); in a real-mode owner they are no-ops for real rows. A test asserts that on a real-mode scratch owner the two routes answer without touching a `SENT` real row.

### 4.3 Edge path rules and the P12-08 dependency

The Marketplace business container, once `MessagingOwnerModule` and `CommsModule` are excluded, answers 404 for these paths; the edge must send them to the owner **before** the exclusion is set. The rules (DeepSeek section 4.3) are rows in `apps/api/boundaries/service-route-map.json` (`kernelOwnerRules`). This note adds one row for the extracted ops routes: `^/api/v1/admin/(messages|messaging/(stats|log|delivery-tick))(/.*)?$`, which must not match `admin/messaging/channels` (tested both directions, the `channels` pattern is listed before it and the test fails when the order is swapped).

Dependency on P12-08 (STATIC, tasks file status W921): P12-08 (edge path rules, kernel rules fail closed) is LOCAL only (`claude/w905-p12-08` `81f3bc3a`, workspace `claude/w907-caddy` `f5a6a4cf`), not pushed, Kimi second review not recorded. Therefore:

- P12-02-3b (DeepSeek) and P12-02-7 (this note) **may add their rows to the route map** but **may not set `SERVICE_ROOT_EXCLUSIONS`** on any container until P12-08 is merged and its rule file is active on TEST;
- order invariant: edge rules on TEST and probe-verified (non-5xx for the old paths through the owner, 200 on the public probes before, during and after), then the exclusion on the TEST business container; rollback is the reverse (exclusion removed first, then the rules, tested once on TEST, class A, TEST only);
- `dev/messaging/*` is denied at the edge on LIVE (see Q6), added as a deny row, not an owner row.

## 5. Tests and seed-demo scope (decision 4)

| Item (W942 section 6) | Decision | PR |
|---|---|---|
| 12 spec files in `apps/api/test/*.int.spec.ts` reading or writing `prisma.messageLog` (`comms-ingress`, `comms-web-push`, `messaging-real`, `content-i18n` and 8 more) | **unchanged in this task**: they test the LOCAL (single database) mode, which stays the default; the Marketplace schema keeps the model (Q7). Each is listed in a table in P12-02-8 with the reason; none is weakened | P12-02-8 |
| 3 spec files in `apps/api/test-two-service/*` | extended: a send matrix (template and the 14 `purpose` values), idempotency, rate limit, suppression, SECURITY not queued, inbound crash windows, ops route role pairs, all with the owner on a scratch database and Marketplace rows counted before and after (must stay 0 added) | P12-02-5, -6, -7 |
| new BC unit specs | `direct-send-port.contract.unit.spec.ts` (assert function, enum closure, limits, redaction), REMOTE client fail-closed, LOCAL parity | P12-02-4 |
| static scan | script extension of `ah-c2-p12-01-w1-callsites.mjs` (or a sibling script) that counts `hub.send|sendWithFailover|receive|onInbound|adapter(` call sites under `apps/api/src` so the 14 and the inbound pair are reproducible (today they come from `git grep`, not from the script, W942 section 12); target 0 after P12-02-5 and -6 | P12-02-0 |
| `apps/api/prisma/demo/seed-demo.ts:64` (`DELETE FROM "MessageLog"`) and `:211` (`messageLog` createMany) | a **direct writer** on the Marketplace connection. In the same PR as the first container exclusion (P12-02-3b), the Marketplace seed stops touching `MessageLog` and the demo rows move to a BC demo seed run against the owner database (additive, mock data only, no real address or name). Until then the lines stay behind the existing demo-only gate. Demo data only: nothing touches Dr Ahmed's data or any real record | P12-02-8 |

Evidence labels for these tests: FIXTURE_TESTED where CI runs them, MEASURED-SCRATCH for the two-service and T-A8 harness runs. TEST evidence is a separate status and is required per PR in section 8.

## 6. The three (four) meanings of "17" in acceptance text (decision 5)

W942 section 7 lists three; a fourth is a reading hazard in the same text. Acceptance text for P12-02 **must not use the bare number**.

| "17" | What it counts | STATIC value for row 9 | Replace the wording with |
|---|---|---|---|
| 1. 17 modules (task row P12-01, T3 section 6) | module directories with a direct delegate call to any of the W1 models | 17 modules in total; for `MessageLog` only **2** (`comms`, `messaging`), 23 sites, **0 in Marketplace source** | "0 direct `messageLog` delegate sites under `apps/api/src` (script)" |
| 2. 17 relations in `phase-b-waves.json` `W1.relations` | the model list of the wave | 17 listed; the W1 note counts **19** models (adds `DeviceModel`, `InboundEventInbox` from the per-role mapping) | name the model ("`MessageLog` (row 9)"), and state the list digest when a total is quoted |
| 3. "17 modules that reach `MessageLog`" | not defined | by direct call 2; by send or inbound from the Marketplace **9** (`channels`, `continuity`, `growth`, `partner-leads`, `passport-v3-g4`, `patient-trust` in the 17 plus `ai-gateway`, `availability`, `leads` outside it) | "Marketplace modules calling `hub.send`, `sendWithFailover`, `receive`: 0 (script)" and "template sends not routed through `notify.send`: 0" |
| 4. 17 of the 23 sites | the 17 delegate lines in `messaging.hub.ts` | owner side, unchanged by this task | do not quote |

Also: the tasks file row `Dependant` is relation 17 and `P12-17` is a closed task id; neither is a count. The 18 Marketplace sends are 4 covered plus 14 raw (W942); both numbers come from the script after P12-02-0.

## 7. Open questions of W942, each with a resolution (all class A, PROPOSAL)

| # | Open question | Proposed resolution |
|---|---|---|
| Q1 | New op for non-user sends; does the parity matrix cover recipients without `sub`? | Yes: section 2.3. The matrix axes for `sendDirect` are purpose, channel, recipient kind (`PHONE_E164`, `EMAIL`, `DEVICE_TOKEN`, `SUB`), suppression present or absent, replay on or off, rate limit hit or not. Recipients without `sub` have no preference row, so the suppression check is the only gate and the matrix says so |
| Q2 | SECURITY sends and latency | Synchronous, non-durable, 503 on owner down (section 2.4) |
| Q3 | `simulate` and `delivery-tick` are `OpsOnly`; no step-up on the `SuperAdminOnly` writes | Guards copied unchanged and proven equal (section 4.2); the observation goes to the specialist review as an observation. No change here |
| Q4 | `hub.setConfigSource` (per-market channel config read from Marketplace maker-checker) | **The owner pulls**, not the Marketplace pushes: the owner needs the config on every send, and a push can be lost while the Marketplace is down. Mechanism: the existing S3 replica path (`ReplicaService.publishChange` in the same transaction as the maker-checker activation, as P12-05 and P12-22 do) with a read-only config source on the owner; fallback is the existing signed reverse read. This is a separate PR (P12-02-9) because it needs the replica pattern; until it lands the owner uses its own `MESSAGING_CHANNELS` environment config, which is the behaviour of a LOCAL monolith today (UNVERIFIED that the two configs are equal on TEST; the PR must diff them). Marketplace-side `binder` then stops calling `setConfigSource` |
| Q5 | `LifecycleMessageDecision.messageLogId` holds a `Message` id | Keep the column and its data (additive-only rule). Treat it as an opaque id of the notify result, not a `MessageLog` foreign key: add a comment and a contract test that no code joins it to `MessageLog`; add a nullable `messageRef` column in a follow-up if a clean name is wanted; no rename, no data change. `notify.send` returns `Message` ids and `sendDirect` returns `MessageLog` ids, and the two stay in separately named fields |
| Q6 | `dev/messaging/*` is `@Public()`; is it reachable in LIVE? | **Corrected STATIC reading:** the controller does have an environment guard: `guard()` throws 404 unless `cfg().devRoutesEnabled`, which is false when `NODE_ENV=production`, when any of SMS, EMAIL, WHATSAPP provider is in real mode, or when `MESSAGING_MODE=real` (`common/config.ts:69`); W942's "no guard visible in the controller" was a controller-file-only reading. Resolution: keep the guard, add (a) a unit test pinning `devRoutesEnabled === false` for those three conditions, (b) an edge deny row for `^/api/v1/dev/` on LIVE, (c) a TEST probe that `/dev/messaging/outbox` answers 404 with the LIVE-like env. Whether LIVE actually sets `NODE_ENV=production` is UNVERIFIED and is checked by (c), not assumed. Same for `dev/channels/whatsapp/conversation` |
| Q7 | The Marketplace schema still declares `MessageLog` and `CommunicationAttempt.messageLogId` | **Keep the declaration dormant in P12-02**; no migration. The acceptance "rows added to the W1 tables on the Marketplace database: 0" is measured by row counts and write counters on the Marketplace connection (a trigger-free before/after count in the scratch pair), not by the table's absence. Removal is a separate, later step with its own gate: after 3 of 3 scratch runs and a TEST run show 0 writes, the model is removed from the Marketplace `schema.prisma` in a PR that also rewrites the 12 specs; dropping the physical table is irreversible data deletion and is class G (section 9), never part of P12-02 |

## 8. Task split into PRs

Reviewer rule (V22.0 pattern, tasks file): risk 1 to 2 one reviewer; risk 3 two distinct reviewers; risk 4 two distinct reviewers plus the specialist checklist; authors never review their own PR. Sizes are ESTIMATE. "TEST evidence" is what must exist before the PR counts as TEST-deployed (a separate status from MERGED); no LIVE step is requested here, the routine TEST then LIVE rule of the founder deployment directive applies per capability after the whole first cut is TEST-green, and no flag marked MFA-gated or LAUNCH_LOCKED is touched.

| PR | Repo | Scope | Risk / size | Reviewers | Depends on | TEST evidence required |
|---|---|---|---|---|---|---|
| P12-02-0 | Clinic (`_docs/separation/tools`) | extend the P12-01 script: count `hub.send`, `sendWithFailover`, `receive`, `onInbound`, `adapter(` under the Marketplace source; self-test; JSON column for `purpose` mapping | 1 / S | 1 | none | script exit 0, drift 0, counts equal W942 (18 sends, 14 raw, 2 inbound) at the same pins; MEASURED-STATIC |
| P12-02-1, -2, -3a, -3b | BC, Marketplace | **as in the DeepSeek design** (template route step and timers, Marketplace pin and config, `MessagingOwnerModule` and `CommsWebhooksModule`, roots and edge rows) | 3 / M each | 2 each | per DeepSeek section 6; -3b waits for P12-08 | per DeepSeek section 5.3 |
| P12-02-4 | BC | `notify.sendDirect` and `notify.receiveInbound`: contract file, assert function, handlers, LOCAL and REMOTE clients, rate limits, redaction, per-site confirmation of the `purpose` mapping, version bump (minor) | 3, 4 for the SECURITY purposes / M | 2 plus security checklist (OTP, link, rate limit, no PII in logs) | BC main; independent of -1 | contract specs 0 failures; mutation checks (drop the key, skip the allow-list, log a recipient, store an OTP) each turn a test red; two-service fixture: same key twice = 1 row per channel, 0 on replay |
| P12-02-5a | Marketplace | swap the 8 non-conversational sends to `sendDirect` (`partner-leads` 1, `passport-v3-g4` 1, `availability` 1, `leads` notifier 4, `ai-gateway` cost 2 where non-conversational), pin bump | 3 / M | 2 | -4, pin | send matrix per purpose on the fixture; Marketplace rows added 0; suppressed recipient: 0 adapter calls |
| P12-02-5b | Marketplace | swap `channels` reply (1) and `ai-gateway` conversational replies (2); keeps the 24 h window and conversational flag at the owner | 3 / S | 2 | -4, -6 for the window stamp | WhatsApp reply inside and outside the window parity |
| P12-02-5c | Marketplace | swap `lead-reveal.service.ts:126, 197` (SECURITY, non-durable, strict limits) | 4 / S | 2 plus security checklist | -4 | OTP and link never in outbox, idempotency store, logs (grep of captured logs: 0 hits of the test code); 6th request in the hour = 429; owner down = 503, 0 queued rows |
| P12-02-6 | BC + Marketplace (two PRs) | inbound: owner `receiveInbound` wiring flag (no in-process handler in REMOTE), Marketplace controller order of section 3.2, handled marker (additive), dev helper | 3 / M | 2 | -4 | the five failure rows of section 3.2 as tests; double delivery creates 0 duplicate holds; Marketplace IN rows added 0 |
| P12-02-7 | BC + Marketplace (two PRs) | `OpsMessagingController` extraction (5 methods removed from `OpsController`), metadata and role-pair tests, edge row, `dev/*` deny and `devRoutesEnabled` pin | 3 / M | 2 | -3a; P12-08 merged before any exclusion | OpenAPI diff 0; roles metadata equal; role-pair probe 0 mismatches; the 6 comms probes plus the 5 ops probes: 0 of 11 answer 5xx; `MessageLog` missing 0 of 3 runs |
| P12-02-8 | Marketplace | tests table of section 5, seed-demo split, BC demo seed, static scan wired into CI as report-only first | 2 / M | 1 | -5a to -7 | script counts 0 (sends, receive, onInbound, `messageLog` delegates); seed run on a scratch Marketplace DB leaves 0 `MessageLog` rows |
| P12-02-9 | BC + Marketplace | `hub.setConfigSource` owner pull over the replica path (Q4) | 3 / M | 2 | P12-05 pattern merged (it is), -4 | config parity diff 0 on a fixture of the market overrides; stale config ignored |

Order and critical path (ESTIMATE, in PRs): `-0` and `-4` start now in parallel; `-1`, `-2` continue; `-5a`, `-6` after `-4`; `-5b` after `-6`; `-5c` after `-4` and the security checklist; `-3a` then `-7`; `-3b` and `-7` exclusions wait for P12-08; `-8` after `-5a`..`-7`; `-9` last. Longest chain: `-4` then `-6` then `-5b` then `-8` (4 sequential PRs), plus the P12-08 wait on the exclusion step. The claim for `libs.lock.json`, `app.module.ts`, `service-bootstrap.ts` and `service-route-map.json` follows the union rule of the conflict policy (regenerate generated files, never hand-merge); BC versions are taken in merge order.

**Acceptance for the whole row (unchanged from the tasks file, restated against the split):** same idempotency key twice = 1 row at the owner (-4, -5a, -6); rows added to the W1 tables on the Marketplace database 0 (-1 to -8, measured by counters; the model stays declared, Q7); consent and suppression parity matrix 0 differences with the one declared delta of section 2.3; `MessageLog` missing in 0 of 3 runs (-3b, -7, -8); 6 comms probes 0 of 6 answer 5xx (-7). None of these is claimed by this note (UNVERIFIED).

## 9. Founder questions

**Expected: 0.** Every choice above is class A (reversible engineering inside the approved architecture) or class C. What would turn one into a founder question:

| Trigger | Class | Where it would appear |
|---|---|---|
| `AVAILABILITY_NOTICE` or any `purpose` is in truth marketing to people without consent evidence, or a send needs consent or opt-out wording | F (legal or clinical wording and consent) | section 2.4, P12-02-5a |
| Any OTP, reveal link, privacy, consent or opt-out **text** has to change to make the op work (the op passes caller text through; it must not rewrite it) | F | P12-02-4, -5c |
| A real provider (SMS, WhatsApp, e-mail) is switched on, a vendor contract or a paid quota is needed for the test pair | E (new financial commitment) and a real-credential rule | section 2.3 mock rule; TEST uses mock only |
| Dropping the physical `MessageLog` table or any row deletion on the Marketplace database | G (irreversible data deletion) | Q7, a later separate step |
| Widening a guard (for instance adding or removing a step-up) or enabling an MFA-gated or LAUNCH_LOCKED flag | D, and a security-policy change | section 4.2 item 3: not done here |
| The launch guard, G01 to G20, or any bypass is needed to deploy | G | not needed by this design |

If the coordinator disagrees with the stricter suppression behaviour of section 2.3, that is a class A switch (`DIRECT_SEND_ENFORCE_SUPPRESSION`), not a founder question.

## 10. Differences from the DeepSeek design, named

1. **D5 (raw sends and inbound)** is decided here instead of left open: `notify.sendDirect` and `notify.receiveInbound`, no relay.
2. **D6 (ops views)** is decided: the five `ops` methods move in P12-02-7, not as a later follow-up, with the P12-08 wait on the exclusion step only.
3. The DeepSeek note says the `dev/messaging` route has no environment guard in W942's reading; it has one (Q6). The DeepSeek design's `MessagingOwnerModule` move of `DevMessagingController` stays valid and the edge deny row is added.
4. DeepSeek's section 4.4 counts 15 raw senders; W942 counts 14 not covered by `notify.send` (re-run at newer pins). The difference is not reconciled here (UNVERIFIED which site is the 15th); the 14 of W942 are used and P12-02-0 makes the number reproducible.

## 11. Not claimed

No criterion is MET. No relation is removed. The `purpose` mapping, the per-site classes, the owner issuer parity, the effective guards, `NODE_ENV` on LIVE, the equality of the owner and Marketplace channel config, and every runtime behaviour in sections 2 to 8 are UNVERIFIED until built and run. Counts are STATIC lower bounds for the patterns the P12-01 script and W942's `git grep` know. Rate-limit numbers are starting values. Nothing here was run, deployed, merged or flagged.
