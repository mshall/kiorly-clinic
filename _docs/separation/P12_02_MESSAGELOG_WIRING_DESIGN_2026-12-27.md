# P12-02 `MessageLog` wiring (revision 5): decisions for the raw sends, the inbound path, the admin routes, tests, PR split (design, W945)

Task **P12-02** (wave W1, relation 9) of `_docs/separation/AH_C2_PHASE_B_12_RELATIONS_TASKS_2026-12-27.md`. Author `claude-w945` for `claude-coordinator`, 27 Dec 2026. **Revision 5** after four W948 reviews (CHANGES on revision 1 at `03b0e7cb7`, on revision 2 at `26ea83bc3`, on revision 3 at `e36584adb`, on revision 4 at `25e1001f5`); section 1.1 maps every finding, section 1.2 the round-2 items N1 to N7, section 1.3 the round-3 items R1 to R7, section 1.4 the round-4 items C1 to C3.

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

## 1. Decision summary (revision 5)

| # | Question | Decision (class A, PROPOSAL) | Reversible by |
|---|---|---|---|
| 1 | The **15** Marketplace sends `notify.send` cannot carry (14 `hub.send` / `sendWithFailover` lines plus 1 notifier path) | **Two new additive ops on the existing `notify` port**: `notify.sendDirect` (durable, 13 sites: 12 purpose sites plus `partner-leads` through a notifier shim) and `notify.sendSecure` (non-durable, no transport retry, the 2 SECURITY sites) | per-op flag back to LOCAL, valid only while the Marketplace `MessageLog` table and its admin view exist (section 8.2) |
| 2 | Inbound: `hub.receive`, `hub.onInbound`, **two** ingresses | Owner records the row (`notify.receiveInbound` for the Marketplace route; the existing owner webhook path for the provider). **Both converge on one Marketplace handler through one marker**: the Marketplace route calls the owner then runs the handler; the owner's provider webhook relays a signed event to the Marketplace. One flag with the WhatsApp replies | the WhatsApp-conversation flag |
| 3 | The ops routes (4 unnamed plus 2 named, plus `/admin/messages`) | S5, one extracted owner controller; guards proven equal **including every `APP_GUARD` of the composed owner graph**; unused injections removed; route-once test over three profiles; exclusions wait for P12-08 | remove the exclusion first, then the edge rows |
| 4 | Tests and demo seed | as revision 1, with the scan pattern fixed | revert |
| 5 | "17" | replaced by measures that cannot pass vacuously (section 6) | wording only |
| 6 | PR split | P12-02-0, -4, -5a, -5b(+6), -5c, -5d, -7, -8, -9 with a rollback column (section 8); counts sum to 15 | n/a |

**D1 clarification (W948).** The DeepSeek first cut (-1, -2, -3a, -3b) is **not complete** without P12-08: -3b and the exclusion step of -7 wait for it, and P12-08 is local only at the last read. "First cut merged" must not be read as "first cut done".

### 1.1 Revision log: every W948 finding and where it is resolved

| W948 | Resolution (PROPOSAL) | Section |
|---|---|---|
| 1 / F8 (15, not 14) | count and tables corrected: 14 lines + 1 notifier; `AI_ASSISTANT_REPLY` 3 sites; `partner-leads` decided | 2.1, 2.4, 8 |
| F1 (OTP behind a plain sha256 in the idempotency store) | keyed HMAC of the non-secret fields through a new `hashBody` hook; the code is excluded from the hashed value | 2.5 |
| F2 (`durable` is per op; no outbox purge exists) | separate non-durable op `sendSecure`; a purpose/op binding test; the purge claim removed, replaced by a payload scrub hook for `sendDirect` | 2.2, 2.6 |
| F3 (15 min `issuedAt` vs durable retry) | two freshness rules: 23 h for durable `sendDirect` with a retry cap below it; 60 s for `sendSecure` | 2.3 |
| F4 (429 and retryable FAILED cached under the key) | `PortError.cacheable=false` for 429; retryable provider failure is answered as a typed 502 (key released); only definitive answers are stored | 2.7 |
| F5 (timeout 5 s, failover walk) | `sendSecure` own timeout; the walk stops on the owner-clock deadline built from the transport's relative header (revision 3, N4); caller treats a timeout as UNKNOWN | 2.5 |
| F6 (second inbound ingress) | owner webhook inbound is relayed to the Marketplace; one handler, one marker | 3 |
| F7 (-5b and -6 one cycle) | one flag, merged PR pair, boot assertion | 3.4, 8 |
| F9 (suppression too strict, row lost) | class-aware, row kept, default OFF, failover walk continues | 2.8 |
| F10 (mock body holds the code) | `logBody` redaction for SECURITY purposes | 2.5 |
| F11, F16 (guards, DI) | effective `APP_GUARD` enumeration, emergency probe, injections removed, route-once test | 4.2 |
| F12 (rollback) | per-op flags, rollback column, LOCAL survives until the class G table drop | 8.2 |
| F13 (scan pattern) | exact patterns and read-only allow-list | 5 |
| F14 (abuse budget, `occurredAtMs`) | per-recipient AND per-caller AND global budgets with a code ceiling; the op takes no caller time | 2.9, 3.2 |
| F15 (marker lease) | claim TTL and two tests | 3.2 |

### 1.2 Revision 3: the W948 re-review items (all PROPOSAL)

| W948 | Resolution | Section |
|---|---|---|
| N1 limiter order double-counts retries | replay lookup first (a stored answer spends nothing), limiter **inside** the claimed run: non-incrementing `blocked()` check, then one `hit()` per scope; `cacheable:false` on 429; test "three transport attempts, one budget unit" | 2.7 |
| N2 `sendSecure` retried by the transport | additive per-op `retries: 0` (no 429 wait) for `sendSecure`; caller maps 429 and 503 to a user error, no queue; for `sendDirect` the queueing of 429 and 502 is stated as intended | 2.5, 2.7 |
| N3 stale durable conversational replies | per-purpose maximum age table | 2.3 |
| N4 `deadlineAt` mixes clocks | dropped; relative `x-kiorly-deadline-ms` header and owner receive time; `sendSecure` freshness from the signed transport timestamp | 2.5 |
| N5 outbox PII | opt-in scrub on `SENT` and on `DEAD` after 7 days; the relay row never holds a plaintext phone or text in real mode (field encryption) | 2.6, 3.2 |
| N6 inbound crash window and new public ingress | relay row written in the same transaction as the IN row, re-enqueue on the duplicate branch; receiver hardening checklist; owner registers the relay hook | 3.2 |
| N7 `partner-leads` | `notify.send` branch removed; `createPlatformNotifier` stays, with an injected hub-shaped shim whose `send` calls `sendDirect` without queueing; the template id is a class C human item | 2.4, 8 |
| F14 distinct-recipient budget | built on the existing limiter with a first-seen key per recipient hash; no new table | 2.9 |
| HKDF during secret rotation | one rule | 2.5 |
| minor | "13 sites" count, stale references, section 11 | 2.2, 9, 11 |

### 1.3 Revision 4: the W948 round-3 items (all PROPOSAL)

| W948 | Resolution | Section |
|---|---|---|
| R1 durable horizon is about 255 s, not 22 h | opt-in per-tier retry policy for `sendDirect` (tiers by purpose age), computed and tested; fallback: restate durability as a ~4 minute buffer; `DIRECT_SEND_STALE` goes DEAD at once | 2.3 |
| R2 relay decision cannot be a hook | decision lives inside `receive`: IN row and a HELD relay row in one transaction, released or cancelled after the reply routers, duplicate branch re-runs the release step, guarded sweeper | 3.2 |
| R3 distinct-recipient budget bypass | peek first (`blocked()` on both keys), spend the first-seen key only after both checks pass; red test at the cap | 2.9 |
| R4 invalid push token lost across the boundary | answer carries `invalidToken`; the caller or shim revokes its own `DeviceToken` row | 2.6, 2.4 |
| R5 BC plumbing | listed in the -4 scope: deadline and receive time in the call context, verifying secret returned, `cacheable`, `retries`, `queue:false`, `isOpRemote`, per-tier retry types, notifier hub type widened | 8.1 |
| R6 where relay ciphertext is decrypted | at delivery time at the owner; plaintext travels in the signed HTTPS body; the Marketplace never holds the key; `providerRef` stays plaintext | 3.2 |
| R7 `OPS_LEAD_ALERT` push | PUSH with `DEVICE_TOKEN` added; `channelMode` agreement assertion | 2.4 |
| minor (racing `hit()`) | a refused `hit()` after a passing `blocked()` is also a `cacheable:false` 429; over-count by one unit accepted | 2.7 |

### 1.4 Revision 5: the W948 round-4 items (all PROPOSAL)

| W948 | Resolution | Section |
|---|---|---|
| C1 tier numbers wrong, test self-contradictory, cap is global in four places, stale = DEAD has no mechanism | numbers recomputed (hour 18, hours4 17); two-sided test on the right quantities; the four places named; the outbox work is its own **risk-4 PR -4b**; explicit non-retryable signal; replay never extends the age | 2.3, 8 |
| C2 HELD row claimable after the hold; sweeper; transaction; stale hook sentence; gating field; cut-over | the relay handler itself is the sweeper (never posts a HELD row); `wouldRoute` pure check split from `routeReply`; duplicate re-read outside the transaction; hook sentence deleted; gate on `callbackUrl` only, never `replyRouting`; named cut-over case | 3.2 |
| C3 shim cannot carry `invalidToken` or `retryable` | the shim returns `{ ok, providerRef, error }` like today, revokes the Marketplace `DeviceToken` row itself; the "DEFERRED path" mapping is deleted | 2.4, 2.6 |
| N1 `first:` refusal | a refused `first:` hit means "already seen", never a 429 | 2.9 |
| N2, N3 | section 11 updated; -4 split into -4a and -4b with the dependency rule | 8, 11 |

**Startable now:** P12-02-0 and **P12-02-4a** (contracts, `sendSecure`, limiter, deadline plumbing, `invalidToken`). **Waiting:** -4b (outbox per-type policy, risk 4) and -6 (HELD relay) wait for this revision to be accepted.

## 2. The 15 uncovered sends: new owner ops, not "leave on the owner" (decision 1)

### 2.1 The count (STATIC, W948 section 1, checked against the call lines)

`notify.send` carries 4 sends. **15 sends are not covered: 14 direct `hub.send` / `sendWithFailover` lines plus 1 notifier path.** W942 (14) and revision 1 (14) were wrong: W942 missed `ai-gateway/assistant/assistant.router.ts:90` (the `rate_limited` conversational WhatsApp reply) and counted `partner-leads`; the 15th is `partner-leads/lead-alerts.service.ts:143`, `notifier.service.dispatch` of a `createPlatformNotifier(hub, ...)` notifier (BC `engagement/notification.layer.ts:135`), which reaches `hub.send` inside the library and is invisible to a `hub.send` grep.

| Group | Sites at Marketplace `56f072b7` | Count |
|---|---|---|
| `channels` | `whatsapp-booking.service.ts:49` | 1 |
| `passport-v3-g4` | `link-notification.service.ts:61` | 1 |
| `availability` | `availability.service.ts:219` | 1 |
| `leads` | `lead-notifier.ts:40, 48, 70, 91`; `lead-reveal.service.ts:126, 197` | 6 |
| `ai-gateway` | `assistant.cost.service.ts:321, 336`; `assistant.orchestrator.ts:336`; `assistant.router.ts:45, 90` | 5 |
| direct `hub.send` lines | | **14** |
| `partner-leads` (notifier) | `lead-alerts.service.ts:143` | **1** |
| **total uncovered** | | **15** (4 covered by `notify.send`) |

"Leave them on the owner" is rejected as in revision 1: the modules hold Marketplace data and copy and call Marketplace-zone handles; moving them reverses the separation. A local `MessagingHub` is the LOCAL fallback (rollback), not the target.

### 2.2 Where the ops live: three ops, two with different properties

All three are **additive ops on the existing `notify` port** (`service-ports/port-definitions.ts`; handlers beside `notify.send` in `shared-port-handlers.ts`), following the owner-port pattern (S1): a pure contract file `common/ports/direct-send-port.ts` with `assertDirectSendCall` run on both sides, a closed enum, typed errors, a fail-closed REMOTE client, LOCAL as default. `notify.send` is not edited.

| Op | Durable | Timeout | Purposes | Freshness (`issuedAt`) |
|---|---|---|---|---|
| `notify.sendDirect` | **yes** (`durable: true`, outbox retry; a call may opt **out** of queueing, never in) | 5 s (the notify default) | the 13 sites: 12 non-SECURITY purpose sites plus `partner-leads` | per-purpose age, 5 min to 22 h (section 2.3) |
| `notify.sendSecure` | **no** (`durable: false`, `retries: 0`; `PortClients.call` enqueues only when `opDef.durable`, STATIC `port-clients.ts`) | 8 s, owner deadline from the relative header, at most 6 s (section 2.5) | `LEAD_REVEAL_LINK`, `LEAD_REVEAL_OTP` only | signed transport timestamp (section 2.5) |
| `notify.receiveInbound` | no (the provider retries) | 5 s | n/a | owner stamps time itself (section 3.2) |

`durable` is a property of the op in the port definition (W948 F2, confirmed: `PORT_DEFS[port].ops[op].durable`), so "purpose decides durable" has no mechanism. The binding is made structural instead: `sendDirect` **rejects** the two SECURITY purposes with `400 DIRECT_SEND_BAD_INPUT`, and `sendSecure` rejects every other purpose; a unit test enumerates `PORT_DEFS` and fails if any `durable` op accepts a SECURITY purpose; a second test fails if the outbox `enqueue` of a `svc.port.notify.sendDirect` payload carries a SECURITY purpose. A SECURITY request can therefore never enter an outbox, whatever the caller code does.

The G2 header rule "Sends stay on the `notify` port" is respected (the ops are on `notify`, not on `comms-owner`).

### 2.3 Freshness, per-purpose age and the durable retry (W948 F3, N3)

The comms-owner 15 minute `issuedAt` rule exists because comms-owner commands are not durable; it does not transfer unchanged. A single 23 h age would let a conversational reply be delivered hours late, after the booking state moved or the 24 h window closed. Each `sendDirect` purpose therefore has a **maximum age** enforced by the same `issuedAt` check at the owner (`issuedAt` is set once, when the caller builds the command, before any enqueue; the future bound is 60 s):

| Purpose | Max age | After the age |
|---|---|---|
| `WA_BOOKING_REPLY`, `AI_ASSISTANT_REPLY` (conversational) | **5 min** | `400 DIRECT_SEND_STALE`, the outbox row goes DEAD with a count-only alert; never delivered late |
| `PUSH_PASSPORT_LINK` | 1 h | same |
| `OPS_LEAD_ALERT` (via the shim, section 2.4; never queued) | 1 h | a failed send is `FAILED` in the alert's state machine, as today (no retry is added) |
| `AI_COST_ALERT` | 4 h | same as the first row |
| `AVAILABILITY_NOTICE`, `LEAD_ACK_AND_TEAM_NOTICE` | **22 h** (upper bound: the idempotency record lives 24 h, `IDEMPOTENCY_TTL_MS`, 2 h margin) | same as the first row |

**Enforcement of the ages (R1).** STATIC (W948): the outbox is global, `OUTBOX_MAX_ATTEMPTS = 8` with backoff `min(300 s, 1 s * 2^attempt)` (`outbox.service.ts:32`, `outbox-claim.ts:74`), so the last attempt falls about **255 s** after the first and the row is then DEAD. Revision 3's "22 h" was therefore not true of the code, and a DEAD row replayed by ops would be refused as stale. Decision, in P12-02-4:

1. An additive, **opt-in per-type retry policy** `{ maxAttempts, capSeconds }` in the outbox (no other event type changes), and `PortClients` registers one outbox type **per age tier** of `sendDirect` instead of one per op (`svc.port.notify.sendDirect:<tier>`, additive; the caller picks the tier from the purpose). Delay after attempt `k` is `min(cap, 2^k)` seconds, so the last attempt falls `sum(k = 1..n-1) min(cap, 2^k)` seconds after the first (W948's 254 s for the default 8 attempts is `2 + 4 + ... + 128`). Values recomputed in revision 5 (STATIC, formula results, not measurements):

| Tier | Purposes | Max age | `maxAttempts` / cap | Last attempt, no jitter | Share of age | Mean with jitter (x0.75) |
|---|---|---|---|---|---|---|
| `conv` | `WA_BOOKING_REPLY`, `AI_ASSISTANT_REPLY` | 5 min | 8 / 300 s (the default policy) | 254 s | 84.7 % | 63.5 % |
| `hour` | `PUSH_PASSPORT_LINK` | 1 h | **18** / 300 s | 3 210 s | 89.2 % | 66.9 % |
| `hours4` | `AI_COST_ALERT` | 4 h | **17** / 1 800 s | 12 846 s | 89.2 % | 66.9 % |
| `notice` | `AVAILABILITY_NOTICE`, `LEAD_ACK_AND_TEAM_NOTICE` | 22 h | 49 / 1 800 s | 70 446 s | 88.9 % | 66.7 % |

(`OPS_LEAD_ALERT` is never queued, section 2.4.) Revision 4's numbers were wrong (`hours4` computed to 7 446 s, not 12 000 s) and its test ("at most 90 % and at least 50 %") failed its own `hour` and `hours4` rows and **cannot be satisfied with jitter on**, because jitter (x0.5 to x1, default on in the lease path, `OUTBOX_JITTER`, `outbox-claim.ts:63`; off in the default `OUTBOX_CLAIM_MODE=off` path, `outbox.service.ts:345`) makes the minimum half of the maximum. The unit test is therefore two-sided on the right quantities and runs per delivery mode: **(a) the no-jitter maximum is at most 90 % of the tier's max age** (a retry never falls past the age), and **(b) the mean (x0.75) is at least 40 % of it** (the buffer survives a realistic outage). A mutation that applies one tier's policy to another event type must turn a test red.
2. **The attempt cap is global in four places, so this is not a small additive change.** The claim SQL (`AND attempts < $maxAttempts`, `outbox-claim.ts:150-164`), `expireExhaustedOutboxLeases(.., c.maxAttempts ..)` (`outbox.service.ts:261`), `deliverClaimed` (`:324-325`) and the `deliverOne` path (`:343-345`) must each read the per-type policy, in both delivery modes. This is shared relay hot-path code, so it is **its own PR, P12-02-4b, risk 4** (section 8), independent of P12-02-4a (ops, idempotency, limiter, contracts, plumbing).
3. **If -4b is slow or rejected**, the fallback is stated and is mergeable alone: `sendDirect` durability is a **buffer of about 4 minutes** (the default policy, 254 s); the 22 h wording, the ages above 5 min and the tier table are dropped, and notices that need longer survive only as the caller's own retry. Class A either way; I recommend the policy.
4. **Stale = DEAD at once needs a mechanism; it has none today.** `deliverClaimed` marks a row DEAD only when `attempts >= maxAttempts`, and any thrown error is retried. -4b adds an additive **non-retryable signal** (`NonRetryableOutboxError`) handled in both delivery paths: the handler throws it for `400 DIRECT_SEND_STALE` and the row goes DEAD immediately with a count-only alert, burning no further attempts.
5. **Replay never extends the age.** `OutboxService.replay` resets `attempts: 0` and `nextAttemptAt` (`:358`). An ops replay of a stale row is refused only because the **owner** rejects it by age (`issuedAt` is set once, when the caller builds the command, and replay does not change it); the replay endpoint shows the age. An event that exhausts its age or retries goes DEAD with the count-only alert; it is never silently dropped and never re-sent past the idempotency window. The ages are starting values (UNVERIFIED), config below a code ceiling of 22 h.

`sendSecure` has no `issuedAt` and no age: freshness is the signed transport timestamp the transport already verifies (section 2.5).

### 2.4 The `purpose` enum (PROPOSAL; per-site confirmation is the first task of P12-02-4)

| `purpose` | Op | Marketplace sites | Channels | Class | `body` |
|---|---|---|---|---|---|
| `WA_BOOKING_REPLY` | `sendDirect` | `channels/whatsapp-booking.service.ts:49` | WHATSAPP | TRANSACTIONAL, conversational | caller-rendered |
| `PUSH_PASSPORT_LINK` | `sendDirect` | `passport-v3-g4/link-notification.service.ts:61` | PUSH | TRANSACTIONAL | no (template) |
| `AI_ASSISTANT_REPLY` | `sendDirect` | `assistant.orchestrator.ts:336`, `assistant.router.ts:45`, `assistant.router.ts:90` (**3 sites**) | WHATSAPP | TRANSACTIONAL, conversational | caller-rendered |
| `AI_COST_ALERT` | `sendDirect` | `assistant.cost.service.ts:321, 336` | EMAIL, SMS, WHATSAPP (staff) | TRANSACTIONAL | no |
| `AVAILABILITY_NOTICE` | `sendDirect` | `availability/availability.service.ts:219` | EMAIL, SMS, WHATSAPP | REMINDER | no |
| `LEAD_ACK_AND_TEAM_NOTICE` | `sendDirect` | `leads/lead-notifier.ts:40, 48, 70, 91` | EMAIL | TRANSACTIONAL | no |
| `LEAD_REVEAL_LINK`, `LEAD_REVEAL_OTP` | `sendSecure` | `leads/lead-reveal.service.ts:126, 197` | EMAIL, SMS, WHATSAPP (failover form) | SECURITY | **caller-rendered until P12-29**; section 2.5 applies to that body |
| `OPS_LEAD_ALERT` | `sendDirect` through a notifier shim (see below), **never queued** | `partner-leads/lead-alerts.service.ts:143` | EMAIL, SMS, WHATSAPP, **PUSH** (staff; PUSH recipient kind `DEVICE_TOKEN`, with `invalidToken` of section 2.6) | TRANSACTIONAL | caller-rendered by the notification layer |

Site arithmetic: 1 + 1 + 3 + 2 + 1 + 4 + 2 + 1 = **15**. The enum is closed; an unknown purpose is a 400; a new value is a reviewed change of the contract file.

**`partner-leads` (W948 F8, N7).** The `notify.send` branch of revision 2 is **withdrawn**: `EngagementService.notify` resolves the address from a patient profile (`profileBySub`, `engagement.service.ts:129,165,187`), while the staff phone, e-mail, `leadAlerts` consent, channels and quiet hours live in the Marketplace `OpsStaffContact` (`lead-alerts.service.ts:36-41`); the alert state machine also needs a synchronous outcome (`SENT`, `DEFERRED`, `SKIPPED_CONSENT`, `SKIPPED_OPTOUT`, `FAILED`, `:150-157`) while `notify.send` returns queued ids. Decision (no behaviour delta): **keep `createPlatformNotifier(hub, prefs)` in the Marketplace** (BC `engagement/notification.layer.ts:135`; its preference store already reads `OpsStaffContact`, so consent, quiet hours and `outcomeOf` stay identical) and pass it a **hub-shaped shim** whose `send` calls `notify.sendDirect` with purpose `OPS_LEAD_ALERT`, **without queueing** (call option `queue: false`; the alert machine owns its own retry, so an outbox retry on top would double-send). **The shim returns exactly what the hub path gives the layer today: `{ ok, providerRef, error }`** (`HubChannelAdapter.send` returns only those three fields, `notification.bridge.ts:48`; it drops `invalidToken` and `retryable`, so the layer never saw them). `SENT` is `ok: true`; `FAILED`, `SUPPRESSED`, a 429 or any 5xx are `ok: false` with an error code. **No retry mapping is added**: `DEFERRED` in the alert state machine comes from the layer's quiet-hours step before any send, and a failed send is `FAILED` with no retry today (`lead-alerts.service.ts:150-157`), so the outcomes stay identical. On `invalidToken: true` in the `sendDirect` answer **the shim itself revokes the Marketplace row**: `deviceToken.updateMany({ where: { token: m.to, revokedAt: null }, data: { revokedAt: new Date() } })`, the same statement the hub ran in its own database. UNVERIFIED, first read of PR -5d: that the layer uses nothing of `hub` but `send` (the signature takes the whole `MessagingHub`); if it does, the shim implements that member too or the PR stops and reports. **Typing (R7).** `createPlatformNotifier` builds `HubChannelAdapter(channel, hub)` which needs `Pick<MessagingHub, 'send' | 'channelMode'>` (`messaging/notification.bridge.ts:33`); that answers the UNVERIFIED above: the shim implements exactly `send` and `channelMode`, and the exported parameter type of `createPlatformNotifier` is widened to that `Pick` (additive BC change in -4, or a cast in -5d). `lead-alerts.service.ts` also delivers `PUSH` (device tokens read from the Marketplace database), so PUSH is in the channel list above. The shim's `channelMode` is read from the Marketplace environment while the owner decides the real mode: one assertion in the scratch pair checks that the two agree (a mismatch changes the mock `device:<sub>` token branch). The scan baseline allows `createPlatformNotifier(` when its first argument is the shim (section 5). Human item, **class C, not resolved here**: the alert template id is `TODO_NEEDS_HUMAN_ops_lead_alert` (`templates.ts:56`); a person must supply the approved id and wording before a real provider is used (mock is unaffected).

### 2.5 The SECURITY op `notify.sendSecure` (W948 F1, F5, F10)

**No code in the idempotency store.** `execIdempotent` stores `bodyHash` (plain sha256 of the whole request body; `port-signing.ts bodyHash`, and the LOCAL path in `port-clients.ts`) next to the answer. A 6-digit code behind an unsalted hash of an otherwise known body is brute-forceable offline from that row. Design:

1. Add an additive hook `opDef.hashBody?: (input, body) => string` (BC, `port-contract.ts`; default = today's sha256, so no other op changes). Both adapters call it through `execIdempotent`.
2. For `sendSecure` the hook returns `HMAC-SHA256(k, canonical({ purpose, templateId, locale, market, channel set, recipientKeyedHash, dedupeKey }))` with `k` derived from `SEPARATION_PORT_SECRET` by HKDF with the label `notify.sendSecure.bodyhash` (a per-op derived key, never the transport secret itself). **The code, the rendered body and the link are not in the hashed value.** The recipient enters only as the keyed `addressHash` the hub already uses.
3. Consequence for reuse detection: same key and same non-secret fields is a replay, even if the code differs. That is safe because the key is built from the business event **including the attempt number** (`lead-reveal-otp:<leadId>:<attemptNo>`): a new code is a new attempt and a new key. A caller that reuses a key with a new code gets the stored answer and **no second send**, which is the intended fail-safe.
4. The replay answer is produced **without the code**: the stored answer is `{ outcome, channel, messageLogId }` only (`redactStored` keeps those three fields; `replayBody` returns them; `ttlMs` 15 minutes). The first call answers the same shape, so there is no code in any answer.
5. The transport signature covers sha256 of the body inside an HMAC with the port secret (STATIC `port-signing.ts`); the hash itself is not stored, and an observer without the secret cannot test guesses against it. The edge and access logs must not record the `X-Kiorly-*` signature headers (UNVERIFIED for the TEST edge; checked in P12-02-7 as one probe).

**Timeout, retries and the failover walk (F5, N2, N4).** The port timeout is **5 s** (STATIC `port-definitions.ts`; revision 1 said 10 s, wrong). `sendWithFailover` walks WhatsApp then SMS sequentially, so `sendSecure` has its own `timeoutMs: 8000`. The transport (`http-port-transport.ts`) retries a mutating call on timeout, 5xx and 429 with the **same key**, up to 1 + 2 attempts, and may wait on `Retry-After`; for an OTP a retry after a 502 or a 429 would run a second provider send and multiply the abuse budget. Therefore:

- an additive per-op transport option **`retries: 0`** (and no `Retry-After` wait) for `sendSecure`; `sendDirect` keeps the default, and its 429 and 502 become `PortUnavailableError`, which `PortClients.call` queues because the op is durable (intended, section 2.7);
- the caller maps `429`, `502`, `503` and a timeout of `sendSecure` to a user-facing error with **no queue and no automatic resend**;
- **deadline on one clock (N4).** `deadlineAt` (revision 2) compared a caller clock with the owner clock under a 60 s allowed skew (`PORT_MAX_SKEW_MS`) and is dropped. The transport already sends the **relative** header `x-kiorly-deadline-ms` (`DEADLINE_HEADER`, from the attempt timeout). The owner computes `deadline = receiveTime + min(6000, header)` on its own clock and checks it **before each channel attempt** (the walk stops with `FAILED retryable`, no further channel); per-attempt provider timeout 3 s, at most 2 channels;
- **freshness of `sendSecure`** is the signed timestamp and nonce the transport verifies (allowed skew 60 s, nonce replay protection, STATIC `port-signing.ts`); the request carries no `issuedAt`;
- the caller treats a timeout as **UNKNOWN**: it does not resend before the previous code has expired, and the verifier accepts **only the latest** code per lead (a Marketplace-side rule, tested). At-least-once window: provider accepted, owner crashes before the idempotency write; the 5 min in-flight claim expires and a retry sends again, which for an OTP means two live codes, hence "latest only".

**Key rotation (HKDF).** `port-signing.ts` accepts a list of secrets for rotation. The per-op hash key is derived from **the secret that verified the request on the callee** (on the caller: the primary). A rotation between a call and its replay changes the derived key, so the replay answers `409 IDEMPOTENCY_KEY_REUSED` instead of the stored answer: benign and fail-safe (no second send), stated rather than avoided.

**Mock rows (F10).** In mock mode `MessageLog.body` holds the rendered body, so the code and link sit in the row and `GET /admin/messaging/log` returns `body` "only in mock mode" to `OpsOnly`. For the SECURITY purposes the owner passes an additive `OutboundMessage.logBody` (the body with the `variables.code` occurrences and the link token replaced by a fixed mask) that the hub writes to the row; the adapter still gets the real body. A test asserts that no `MessageLog` row, no log line and no answer of a SECURITY purpose contains the test code. Residual: in mock mode the in-memory dev outbox of the adapter holds the real body for the dev inbox only (TEST, mock, never real data).

### 2.6 `sendDirect` request, answer, errors (unchanged shape, tightened)

Request fields are validated before any state is touched; unknown fields are rejected:

| Field | Rule |
|---|---|
| idempotency key | required, 8 to 120 safe characters, one per logical message, built from the business event (never a digest of the values) |
| `issuedAt` | section 2.3 |
| `purpose`, `templateId`, `locale` (`ar`, `en`, `fr`, `es`), `market` | closed lists per purpose |
| `recipient` | `{ kind, value }`, `kind` in `PHONE_E164`, `EMAIL`, `DEVICE_TOKEN`, `SUB`; one recipient, or `targets` (at most 4, one per channel) for failover; no list |
| `variables` | at most 20 keys, 500 characters each |
| `body` | only for `conversational` or caller-rendered purposes, at most 4096; removed by a minor version after P12-29 |
| `data` | PUSH ids only, fixed key allow-list |

`messageClass`, `conversational`, `sender`, `unsubscribeUrl`, `providerOrder` are derived from the purpose at the owner, never request fields. `MARKETING` is not accepted. Answer: `{ outcome: 'SENT' | 'FAILED' | 'SUPPRESSED' | 'ACCEPTED', channel, messageLogId, retryable, invalidToken }`, never a recipient, body or code. **`invalidToken` (R4):** `MessagingHub.send` revokes a dead push token with `deviceToken.updateMany` in the hub's own database (`messaging.hub.ts:177`), but the Marketplace reads `DeviceToken` from its own database (`lead-alerts.service.ts:161`, `link-notification.service.ts:59`), so after REMOTE the owner would update a table the Marketplace does not read and a dead token would be retried forever. The answer therefore carries a boolean `invalidToken` (true only when the provider reported the token dead; no token value, the caller knows what it sent), and the **caller revokes its own `DeviceToken` row** (the direct caller `PUSH_PASSPORT_LINK`, and the notifier shim for `OPS_LEAD_ALERT`, which performs the revocation itself because the layer never receives the flag). Test: an invalid token answer revokes exactly that row on the Marketplace database and no other. Errors: `400 DIRECT_SEND_BAD_INPUT`, `403 DIRECT_SEND_CALLER_NOT_ALLOWED` (owner allow-list `SEPARATION_PORT_ALLOWED_CALLERS`; also a probe), `409 IDEMPOTENCY_KEY_REUSED`, `409 REQUEST_IN_FLIGHT`, `429 DIRECT_SEND_RATE_LIMITED`, `502 DIRECT_SEND_RETRYABLE_FAILURE`, `503 DIRECT_SEND_UNAVAILABLE`.

**Durable payload retention (N5).** STATIC: no outbox purge exists (rows go `SENT` and keep `payload`, `outbox.service.ts`), so revision 1's purge claim is withdrawn. An additive, **opt-in per event type** hook in P12-02-4b (no other event type changes) scrubs `svc.port.notify.sendDirect` payloads on `SENT` to `{ purpose, dedupeKeyHash }` **and scrubs `DEAD` and `FAILED` rows after 7 days** to the same shape (a DEAD row keeps its content for 7 days for diagnosis). If the hook is rejected the residual is stated in the PR: contact data of leads already lives in the Marketplace database, and no SECURITY payload can be there (section 2.2).

**Logging.** The handler logs `purpose`, `channel`, outcome code and `messageLogId`; never a recipient, body, variables or `data`.

### 2.7 Idempotency answers that must not be cached (W948 F4)

`execIdempotent` stores every `PortError` with status below 500 for the whole TTL and every 200 answer. Therefore:

- `429 DIRECT_SEND_RATE_LIMITED` is thrown with `cacheable: false` (additive field on `PortError`; `execIdempotent` releases the key instead of storing when `cacheable === false`). A retry after `Retry-After` can send.
- A **retryable** provider failure (`FAILED` with `retryable`) is not returned as a stored 200: the handler throws `502 DIRECT_SEND_RETRYABLE_FAILURE` with `extra: { messageLogId }`, a 5xx, so the key is released and a retry with the same key runs again (the failed `MessageLog` row stays, the retry makes a new attempt row, as today's retry does).
- Stored (definitive): `SENT`, `ACCEPTED`, non-retryable `FAILED`, `SUPPRESSED`, and the 400 family.
- **Limiter order (N1).** Revision 2 put the limiter before the idempotency claim; that double-counts every transport retry and every replay, and it conflicts with `cacheable:false` (which only makes sense inside the claimed run). The order is: (1) `execIdempotent` looks up the key: a stored answer is returned and **spends nothing**; (2) on a first claim, inside `runRaw`: a non-incrementing `blocked()` check on every scope (any blocked scope throws 429 `cacheable:false`, which releases the claim and spends nothing); (3) otherwise one `hit()` per scope, then the send. A transport retry that reaches the owner after the first call completed finds the stored answer (step 1); one that arrives while the first is running gets `409 REQUEST_IN_FLIGHT`. Test: three transport attempts for one key (timeout, timeout, then success after the owner completed the first) spend **one** budget unit per scope. For `sendDirect` a retry after a 502 re-runs the send and spends a second unit, which is the intended second attempt; `sendSecure` never retries (section 2.5).
- **Transport behaviour, stated (N2).** For `sendDirect`, 429 and 502 become `PortUnavailableError` and `PortClients.call` queues the call (durable) with the same key and the original `issuedAt`; the purpose age of section 2.3 bounds the delay.

Same key twice therefore gives one `MessageLog` row per outbound channel attempt for the logical call and zero rows on a replay of a stored answer.

### 2.8 Suppression and consent parity, class-aware (W948 F9)

Today only EMAIL `BOUNCE`/`COMPLAINT` blocks (`hardSuppressed`) and the hub still writes a `FAILED / ADDRESS_SUPPRESSED` row. The one-click unsubscribe and the STOP keyword write the same table without a message class, so a blanket owner check would stop lead acknowledgements and staff alerts for someone who only opted out of marketing, and would remove the audit row. Decision:

| Purpose class | Rule at the owner |
|---|---|
| TRANSACTIONAL (including staff alerts) and SECURITY | today's rule only (EMAIL bounce/complaint) |
| REMINDER and conversational | enforce an active STOP or `ALL` suppression for the channel |
| any suppressed outcome | the hub still writes the `FAILED / ADDRESS_SUPPRESSED` row (audit kept); the answer is `outcome: 'SUPPRESSED'` |
| failover form (`targets`) | a suppressed channel falls through to the next channel; the walk does not stop |

The stricter part is behind `DIRECT_SEND_ENFORCE_SUPPRESSION`, **default OFF in the first cut**; the parity matrix must show 0 differences with it off, the delta rows are recorded with it on, and it is switched on only after that proof (class A switch, not a founder question).

### 2.9 Rate limits and abuse budgets (W948 F14)

Limiter: `PgRateLimiter` (`common/rate-limit.ts`, shared across instances), keys are keyed hashes (`addressHash`), never an address. Values are starting values in config **below code ceilings** that config cannot raise.

| Scope | `sendDirect` | `sendSecure` |
|---|---|---|
| per recipient hash and purpose | 20 / hour | **3 / hour, 10 / day** |
| per recipient hash across purposes | 60 / day | 10 / day |
| per caller and purpose | 120 / minute | **20 / minute** |
| per caller and purpose, global budget | 5 000 / day | **300 / hour, 2 000 / day** |
| distinct new recipient hashes per caller and purpose | n/a | **200 / hour**, mechanism below |

**Distinct-recipient budget mechanism (R3).** `PgRateLimiter.hit(key, limit, windowMs)` counts a key and has no set semantics; `blocked(key, limit, windowMs)` peeks without counting. Built from existing primitives, no new table, **peek first and spend last** (revision 3's order marked a number as seen before the cap was checked, so a capped caller could retry the same number later without ever spending the `new:` budget): inside the claimed run (section 2.7), (1) `blocked('first:<purpose>:<caller>:<recipientHash>', 1, 1 h)`: blocked means the recipient was already seen this hour; (2) if not seen, `blocked('new:<purpose>:<caller>', 200, 1 h)`: blocked means 429 with nothing spent; (3) only when all checks of every scope pass, `hit` both keys (the `first:` key and, for a new recipient, the `new:` counter). Red test: at the cap, a number refused once is refused again on retry. A `hit()` refused after its `blocked()` passed (two requests racing; `hit` is atomic) is also a `cacheable:false` 429 **for the budget scopes only**: a refused `first:` hit means "already seen" and the call continues (two concurrent calls for the same new number must not make the second a spurious 429); the scopes already spent by that request are over-counted by one unit, accepted. Storage is one `RateLimitBucket` row per recipient hash and hour, removed by `sweep()`; keys are keyed hashes, never addresses. A compromised or buggy caller therefore cannot pump 120 OTPs per minute to rotating numbers: the distinct-recipient and hourly budgets cap toll-fraud exposure. An alert fires at 80 % of a budget (count and purpose only, no recipient). Limited requests: 429, no `MessageLog` row, not cached (section 2.7).

The limiter values are UNVERIFIED starting values. **Mock only.** The owner runs the same `MessagingHub.send`, so mock or real is decided by the environment; every test and TEST evidence of this task uses mock providers, a synthetic recipient and a synthetic code; a test asserts the REMOTE client refuses to start against a real-mode owner in the scratch pair.

### 2.10 Not covered

`CommunicationSuppression` writes and `DeviceToken` reads are other W1 relations (the 35 gap sites of the W1 note). `hub.setConfigSource` is Q4 (section 7).

## 3. The inbound path (decision 2, W948 F6, F7, F15, F14)

### 3.1 Findings (STATIC, corrected)

1. **There are two real inbound ingresses**, not one.
   - (a) The Marketplace route `POST channels/whatsapp/booking-intents` (normalised body, HMAC with `WHATSAPP_WEBHOOK_SECRET`, flag `kiorly.whatsapp_booking`) calling `hub.receive` (`channels.controller.ts:44`).
   - (b) The provider webhook at the owner: `messaging/webhooks/:channel` → `hub.handleStatusWebhook`, which loops `mapping.parseInbound(rawBody)` and calls `this.receive(...)` (`messaging.hub.ts:325`; the Meta mapping sets `parseInbound`). Revision 1 said this controller was status-only; that was wrong.
2. `hub.receive` is replay-safe on `providerRef`, writes the IN row, stamps the 24 h WhatsApp window (`windows.touch`), applies STOP, runs the `replyRouters`, then the in-process handler registered with `onInbound`. The only `onInbound` registration in Marketplace source is `whatsapp-booking.service.ts:46`; the only Marketplace caller of `hub.receive` is `channels.controller.ts:44`.
3. After the change the owner process has no booking handler (it does not mount `WhatsAppBookingService`). Path (b) would store an IN row and the bot would stay silent, which is a behaviour regression against the monolith today.

### 3.2 Decision: one handler, one marker, two feeders

**Ownership.** The owner owns the IN row, the 24 h window stamp, STOP suppression and the reply routers (all inside `hub.receive`). The Marketplace owns the booking handler and the marker.

**Feeder (a), the Marketplace route (PROPOSAL).** Verify the HMAC; claim the marker; call `notify.receiveInbound`; run the handler; mark done.

**Feeder (b), the provider webhook (PROPOSAL; W948 N5, N6).** The owner's `receive` runs (row, window, STOP) and, inside `receive` itself (not a hook, see the next bullet), creates a signed relay event `MessagingInboundReceived` for the product `marketplace`, through the existing outbox callback mechanism (`callbackUrl`, per-product secret, `X-Kiorly-Event-Id`, the transport of `CommunicationReply`; one new event type, no new transport). Pinning the Meta callback URL to the Marketplace route is rejected: the verification secret and mapping live at the owner. The relay is created **only when the product `marketplace` has `callbackUrl` configured** at the owner (`PUT admin/comms/products/:product`, super_admin). It is **not** gated on `replyRouting`: that field means "this product serves `{callbackUrl}/replies`" and switching it on changes `routeReply` for **every** communication of that product (`comms.service.ts:449-452`), while the relay posts to the base callback (`comms.service.ts:376`); if a separate switch is wanted, a new explicit field (`relayInbound`) is added, never a reuse; that registration is part of the TEST fixture, and without it the owner records the row and logs a count-only warning (the Marketplace boot assertion cannot see the owner's setup).

- **No lost message, and no relay for a claimed message (N6, R2, C2).** In `receive` (`messaging.hub.ts:230-262`) the IN row is created first, then the window, STOP and the ADR-101 `replyRouters`; a router that claims the message (a reply to a product's own message) returns before any handler, and the duplicate-`providerRef` branch returns at line 232 before any handler. The relay decision therefore lives **inside `receive`** (BC, P12-02-6), with a HELD row:
  1. `receive` creates the IN row and a relay outbox row (`dedupeKey = providerRef`) with `held: true` and `nextAttemptAt` after a 120 s hold (no schema change). If an interactive transaction is used, note that a `P2002` **aborts the transaction**, so the existing duplicate re-read catch (`messaging.hub.ts:240-241`) moves **outside** the transaction and runs after the rollback; the pre-create `findFirst` already covers the common case.
  2. After the window, STOP and `replyRouters`: a router claim **cancels** the relay row (it completes as DEAD with reason `ROUTER_CLAIMED` and is scrubbed; a cancel is a completion, not a failed attempt); no claim **releases** it (`held` false, `nextAttemptAt` now).
  3. The duplicate branch re-runs the release step for the same `dedupeKey` outside the transaction: a HELD or missing row is evaluated with `wouldRoute` below; a released or cancelled row is left alone. Routers are not run twice.
  4. **The relay handler is the sweeper (the HELD row is claimable after the hold).** After 120 s the normal relay claims the row with no check (`status IN (PENDING, FAILED) AND nextAttemptAt <= now`), so a crash between steps 1 and 2 would post a router-claimed message. Therefore the relay handler, on delivery, checks `payload.held`: if it is still true it evaluates `wouldRoute(m)` and posts only when no router would claim the message, otherwise it cancels as in step 2; **it never posts a HELD row unchecked**.
  5. **`wouldRoute` is a pure check split out of `routeReply`.** STATIC (W948): `routeReply` lines 444-452 are reads (a `communication` with a recent non-failed attempt, `commsProductConfig.callbackUrl`, `replyRouting`); only the `outbox.enqueue` and `audit` act. P12-02-6 extracts `wouldRoute(m)` and both `routeReply` and the relay handler use it, so the earlier "fail-safe cancel until it is split" is no longer needed and the UNVERIFIED about check and act is removed.
  6. **Cut-over case (named).** A message recorded before this change and delivered again finds no relay row, is evaluated by `wouldRoute` and relayed once; the Marketplace marker is empty at cut-over, so an already-handled message can run the handler a second time. The booking confirm is idempotent (Idempotency-Key); the case is a row of the failure table, not an unknown.
  7. Tests: crash after the IN row before the router decision (the handler cancels or posts correctly after the hold); crash after a router claim before the cancel; a router-claimed message creates no posted relay; a duplicate delivery releases exactly once; `wouldRoute` equals the decision of `routeReply` on a fixture matrix; the cut-over duplicate; double delivery creates 0 duplicate holds.
- **No PII at rest in the relay row (N5c).** In real mode the hub stores neither recipient nor body in the IN row (`receive` writes them only in mock mode). The relay row would undo that, so in real mode `from` and `text` are carried only as **field-encrypted ciphertext** (the owner's existing `encryptField`, which `routeReply` already uses for `dataEnc` in the outbox row, "decrypted only when signed and sent", `comms.service.ts:455-456`); the row holds no plaintext phone or text and is scrubbed on delivery (`SENT`) and after 7 days when `DEAD`, with the opt-in hook of section 2.6. Mock mode may carry plaintext (TEST only). **Where it is decrypted (R6):** at **delivery time at the owner**: the relay worker decrypts `from` and `text` and posts the plaintext inside the signed HTTPS body; the Marketplace never holds the owner's field key, and the key is not shared between services. `providerRef` (a provider message id) stays plaintext as the `dedupeKey` and in the event id.
- **The Marketplace receiver is a new public ingress; checklist.** (1) fail closed when the product secret is not configured; (2) reject a stale or future timestamp (the `comms.guard.ts` rule); (3) signature over timestamp and body, constant-time compare; (4) deduplicate by `X-Kiorly-Event-Id` and by the marker; (5) per-source rate limit; (6) body never logged; (7) an edge allow-list row for its path. Items 1 and 2 block -6. **Edge rows wait on P12-08** like every other route row: until P12-08 is merged and active on TEST the receiver is not exposed beyond the internal owner-to-Marketplace path, and the WhatsApp flag is not switched on.

**`receiveInbound` request** has **no caller time**: the owner stamps `receivedAt` itself and uses it for the window (W948 F14; a caller could otherwise open a 24 h window for a number that never wrote). On feeder (b) the provider's own `occurredAtMs` from the signed payload is still used by the owner as today (`min(occurredAtMs, now)`), because it is inside the verified body. The answer is `{ logId, duplicate, stopHandled }`.

**The marker and its lease (F15).** A Marketplace-owned table or the existing idempotency store, key `providerRef`: states `CLAIMED(expiresAt)` and `DONE`. Claim TTL **120 s** (above the handler's p99 on the fixture, to be measured). Rules, each a test:

| Case | Result |
|---|---|
| first delivery | claim, owner call, handler, `DONE`, 200 |
| duplicate while `CLAIMED` and not expired | `503 INBOUND_IN_PROGRESS`, the provider or the relay retries; never 200 |
| duplicate after `DONE` | 200 with the stored `logId`, handler not run |
| `CLAIMED` and expired (crash) | takeover: owner call (returns `duplicate: true`), handler runs, `DONE` |
| owner down | 503, marker released, retry is a first delivery |
| handler throws | existing `fail(...)` path; retry re-enters; double delivery of every state creates 0 duplicate holds (the booking confirm carries an Idempotency-Key) |
| no `providerRef` | no dedupe possible (as today); the Marketplace generates a per-request key; documented |

### 3.3 Dev routes

`dev/messaging/inbound` stays on the owner (LOCAL behaviour; `devRoutesEnabled` guard unchanged). To drive the bot in TEST the helper posts a signed body to the Marketplace route (P12-02-8).

### 3.4 One cycle with the WhatsApp replies (F7)

The 24 h window is stamped at inbound (`messaging.hub.ts:244`) and enforced by the Meta adapter in the hub that **sends** (`meta.adapter.ts:83`). If inbound moved to the owner while replies still used the Marketplace-local hub, every conversational reply would be refused (`WA_WINDOW_CLOSED`) once a real provider is on. Therefore **one flag**, `WA_CONVERSATION_REMOTE` (PROPOSAL name), covers: feeder (a) calling `receiveInbound`, feeder (b)'s relay receiver, and the three conversational purposes (`WA_BOOKING_REPLY`, `AI_ASSISTANT_REPLY` with its 3 sites) using `sendDirect`. A boot assertion fails the start when any of the pieces is remote and the others are not; with the flag OFF all of it is LOCAL. P12-02-5b and P12-02-6 are therefore **one merged PR pair released together** (either may merge first with the flag OFF; neither may be switched on alone).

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
   - **effective guard enumeration (W948 F11).** `APP_GUARD` providers come from several modules (`AuthModule`, `ControlPlaneModule`, `SnapshotFlagsModule` with `FlagGuard`, and `ControlCenterEmergencyGuard` registered in `OpsModule`, `ops.module.ts:132`), so an owner graph that composes only `MessagingOwnerModule` may lack one. P12-02-7 enumerates the `APP_GUARD` providers of the composed monolith, Marketplace-business and owner graphs and asserts, **per moved route**, that the effective ordered guard list at the owner equals the monolith's; a probe with an emergency switch set pins the result (STATIC today: `control-center-emergency-gates.ts` names no messaging route, so the delta is nil now and the test keeps it nil). The metadata test alone cannot see a missing global guard.
   - **route-once test.** Enumerate every `(method, path)` of the compiled route table for three profiles (monolith, Marketplace business, owner); each appears once in the monolith, and the union of the other two equals it with no overlap. Nest and Express do not fail on a duplicate route (the first registered wins), so removal of the five methods from `OpsController` is the real protection and this test is its proof.
   - **dead injections.** After the move `OpsController` no longer uses `EngagementService` or `MessagingHub` (only the five moved methods did); both constructor injections are removed in the same PR (the hub is `@Global` and stays mounted, so nothing breaks, but leftovers hide a later regression).
   - a caller not on `SEPARATION_PORT_ALLOWED_CALLERS` gets 403 on the owner port path (probe).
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
| 3 spec files in `apps/api/test-two-service/*` | extended: a send matrix (template and the `purpose` values), idempotency, rate limit, suppression, SECURITY not queued, inbound crash windows, ops route role pairs, all with the owner on a scratch database and Marketplace rows counted before and after (must stay 0 added) | P12-02-5, -6, -7 |
| new BC unit specs | `direct-send-port.contract.unit.spec.ts` (assert function, enum closure, limits, redaction), REMOTE client fail-closed, LOCAL parity | P12-02-4a |
| static scan | extend `ah-c2-p12-01-w1-callsites.mjs` (or a sibling) with **exact** patterns: `hub.send(`, `hub.sendWithFailover(`, `hub.adapter(<x>).send`, `createPlatformNotifier(` and notifier `.dispatch(`, `hub.receive(`, `hub.onInbound(`. A bare `adapter(` is **not** used: it matches unrelated `GrowthAdapter` code (`growth/integrations/integration.service.ts:46,87,161`, `integrations-admin.controller.ts:33`) and zero would be unreachable. A read-only allow-list is not counted: `hub.adapter('WHATSAPP').mode`, `hub.channelMode`, `.mode`; `hub.setConfigSource` is tracked separately (Q4). `createPlatformNotifier(` counts as an uncovered send **unless its first argument is the port-backed shim** of section 2.4. Baseline 15 uncovered sends, 4 covered, 2 inbound sites; target 0 after -5a to -6 | P12-02-0 |
| `apps/api/prisma/demo/seed-demo.ts:64` (`DELETE FROM "MessageLog"`) and `:211` (`messageLog` createMany) | a **direct writer** on the Marketplace connection. In the same PR as the first container exclusion (P12-02-3b), the Marketplace seed stops touching `MessageLog` and the demo rows move to a BC demo seed run against the owner database (additive, mock data only, no real address or name). Until then the lines stay behind the existing demo-only gate. Demo data only: nothing touches Dr Ahmed's data or any real record | P12-02-8 |

Evidence labels for these tests: FIXTURE_TESTED where CI runs them, MEASURED-SCRATCH for the two-service and T-A8 harness runs. TEST evidence is a separate status and is required per PR in section 8.

## 6. Replacing "17" in acceptance text (decision 5, W948 3d)

The bare number is banned in P12-02 acceptance. Two measures that revision 1 proposed would pass vacuously ("0 direct `messageLog` delegate sites under `apps/api/src`" is already 0 today), so they are replaced by runtime and send-path measures:

| # | Acceptance measure | How measured | Baseline |
|---|---|---|---|
| 1 | Marketplace-process `MessageLog` writes in the request matrix: **0** | row counts and write counters on the Marketplace connection, scratch pair, 3 of 3 runs | not zero until -5a to -6 |
| 2 | Marketplace sends not routed through `notify.send`, `notify.sendDirect` or `notify.sendSecure`: **0** | script patterns of section 5 | **15** (14 lines + 1 notifier), 4 covered |
| 3 | Marketplace `hub.receive` and `hub.onInbound` call sites: **0**, and the inbound path (the Marketplace route and the owner provider webhook relay) proven end to end on the fixture | script + fixture | 2 sites, 2 ingresses |
| 4 | Name the model ("`MessageLog`, row 9") and state the W1 list digest whenever a total is quoted | wording | n/a |

What the old "17" meant, kept only to prevent confusion: 17 modules with a direct W1 delegate call (2 of them touch `MessageLog`: `comms`, `messaging`); 17 relations in `phase-b-waves.json` `W1.relations` against 19 models in the W1 note; "17 modules that reach `MessageLog`" is undefined (9 by send or inbound: 6 inside the 17 modules and 3 outside it); 17 of the 23 sites are lines of `messaging.hub.ts`. `Dependant` is relation 17 and `P12-17` is a closed id; neither is a count.

## 7. Open questions of W942, each with a resolution (all class A, PROPOSAL)

| # | Open question | Proposed resolution |
|---|---|---|
| Q1 | New op for non-user sends; does the parity matrix cover recipients without `sub`? | Yes: sections 2.6 and 2.8. The matrix axes for `sendDirect` are purpose, channel, recipient kind (`PHONE_E164`, `EMAIL`, `DEVICE_TOKEN`, `SUB`), suppression present or absent, replay on or off, rate limit hit or not. Recipients without `sub` have no preference row, so the suppression check is the only gate and the matrix says so |
| Q2 | SECURITY sends and latency | Synchronous, non-durable `notify.sendSecure`, 503 on owner down (section 2.5) |
| Q3 | `simulate` and `delivery-tick` are `OpsOnly`; no step-up on the `SuperAdminOnly` writes | Guards copied unchanged and proven equal (section 4.2); the observation goes to the specialist review as an observation. No change here |
| Q4 | `hub.setConfigSource` (per-market channel config read from Marketplace maker-checker) | **The owner pulls**, not the Marketplace pushes: the owner needs the config on every send, and a push can be lost while the Marketplace is down. Mechanism: the existing S3 replica path (`ReplicaService.publishChange` in the same transaction as the maker-checker activation, as P12-05 and P12-22 do) with a read-only config source on the owner; fallback is the existing signed reverse read. This is a separate PR (P12-02-9) because it needs the replica pattern; until it lands the owner uses its own `MESSAGING_CHANNELS` environment config, which is the behaviour of a LOCAL monolith today (UNVERIFIED that the two configs are equal on TEST; the PR must diff them). Marketplace-side `binder` then stops calling `setConfigSource` |
| Q5 | `LifecycleMessageDecision.messageLogId` holds a `Message` id | Keep the column and its data (additive-only rule). Treat it as an opaque id of the notify result, not a `MessageLog` foreign key: add a comment and a contract test that no code joins it to `MessageLog`; add a nullable `messageRef` column in a follow-up if a clean name is wanted; no rename, no data change. `notify.send` returns `Message` ids and `sendDirect` returns `MessageLog` ids, and the two stay in separately named fields |
| Q6 | `dev/messaging/*` is `@Public()`; is it reachable in LIVE? | **Corrected STATIC reading:** the controller does have an environment guard: `guard()` throws 404 unless `cfg().devRoutesEnabled`, which is false when `NODE_ENV=production`, when any of SMS, EMAIL, WHATSAPP provider is in real mode, or when `MESSAGING_MODE=real` (`common/config.ts:69`); W942's "no guard visible in the controller" was a controller-file-only reading. Resolution: keep the guard, add (a) a unit test pinning `devRoutesEnabled === false` for those three conditions, (b) an edge deny row for `^/api/v1/dev/` on LIVE, (c) a TEST probe that `/dev/messaging/outbox` answers 404 with the LIVE-like env. Whether LIVE actually sets `NODE_ENV=production` is UNVERIFIED and is checked by (c), not assumed. Same for `dev/channels/whatsapp/conversation`. W948 notes the comparison is case-sensitive (`Production` would leave dev routes on) and PUSH is not in the real-mode list; the pinning test covers both. Repo templates set `NODE_ENV=production` for the Marketplace image, `kx-test.env.template` and the tofu vars; CI and the scratch harness run `development` (dev routes on by design) |
| Q7 | The Marketplace schema still declares `MessageLog` and `CommunicationAttempt.messageLogId` | **Keep the declaration dormant in P12-02**; no migration. The acceptance "rows added to the W1 tables on the Marketplace database: 0" is measured by row counts and write counters on the Marketplace connection (a trigger-free before/after count in the scratch pair), not by the table's absence. Removal is a separate, later step with its own gate: after 3 of 3 scratch runs and a TEST run show 0 writes, the model is removed from the Marketplace `schema.prisma` in a PR that also rewrites the 12 specs; dropping the physical table is irreversible data deletion and is class G (section 9), never part of P12-02 |

## 8. Task split into PRs

Reviewer rule (V22.0 pattern, tasks file): risk 1 to 2 one reviewer; risk 3 two distinct reviewers; risk 4 two distinct reviewers plus the `SPECIALIST_REVIEW_POLICY.md` checklist; authors never review their own PR. Sizes ESTIMATE. TEST evidence is a separate status from MERGED. No LIVE step is requested here; no MFA-gated or LAUNCH_LOCKED flag is touched.

### 8.1 The PRs

Send counts per PR sum to **15**: 8 + 4 + 2 + 1 = 15.

| PR | Repo | Scope | Sites | Risk / size | Reviewers | Depends on | TEST evidence | Rollback |
|---|---|---|---|---|---|---|---|---|
| -0 | Clinic (`_docs/separation/tools`) | extend the P12-01 script with the patterns of section 5; self-test | n/a | 1 / S | 1 | none | counts equal 15 / 4 / 2 at the pins; exit 0 | revert |
| -1, -2, -3a, -3b | BC, Marketplace | as in the DeepSeek design | n/a | 3 / M each | 2 each | per that note; -3b waits for P12-08 | per that note | per that note |
| -4a | BC | `sendDirect`, `sendSecure`, `receiveInbound` contracts, assert function, handlers, LOCAL and REMOTE clients, `hashBody` hook, `PortError.cacheable` and the `execIdempotent` branch, `logBody`, per-op `retries` and `queue:false` call option, `isOpRemote` in `PortClients.call`, `invalidToken` in the answer (acceptance: the shim and direct callers revoke their own row, C3), per-purpose ages enforced at the owner, relative-deadline walk with `port-server.ts` reading `x-kiorly-deadline-ms` and `PortCallContext` gaining receive time and deadline (LOCAL default 6 s), `verifyPortRequest` returning the verifying secret index, first-seen budget keys in peek order (the `first:` refusal is not a 429, N1), widened `createPlatformNotifier` hub parameter type, per-site purpose confirmation, minor version. **Startable now** | n/a | 3, **4** for `sendSecure` / M | 2 + security checklist | BC main | contract specs; mutation checks (drop the key, skip the allow-list, log a recipient, store a code in the idempotency record, cache a 429, let a durable op accept a SECURITY purpose) each turn a test red; same key twice = 1 row per channel; three transport attempts = one budget unit; OTP never sent twice by retry | revert (additive ops, no caller) |
| -4b | BC | the outbox work only: per-type retry policy read in the **four** places (claim SQL, `expireExhaustedOutboxLeases`, `deliverClaimed`, `deliverOne`) in both delivery modes, per-tier types registered by `PortClients`, `NonRetryableOutboxError` (stale = DEAD at once), opt-in scrub (SENT, DEAD and FAILED after 7 days), the two-sided retry test of section 2.3. **Waits for this revision** | n/a | **4** / M (shared relay hot path) | 2 + the specialist checklist | BC main; independent of -4a | tier numbers recomputed by the test in both modes (no-jitter max at most 90 %, mean at least 40 %); non-retryable DEAD; per-type isolation (a tier applied to another type turns a test red); owner down 10 minutes: rows survive for their tier age; other event types unchanged | revert; fallback: the 4 minute buffer (section 2.3 item 3), mergeable without -4b |
| -5a | Marketplace | swap to `sendDirect`: `passport-v3-g4` 1, `availability` 1, `leads` notifier 4, `ai-gateway` cost 2 | **8** | 3 / M | 2 | -4a (and -4b for durable behaviour beyond the 4 minute default), pin | send matrix per purpose; Marketplace rows added 0; suppression parity with the flag OFF: 0 differences | per-op flag `SEPARATION_PORT_NOTIFY_SENDDIRECT_REMOTE` to LOCAL |
| -5b + -6 (pair, one flag) | Marketplace + BC | the three conversational purposes: `channels` 1, `ai-gateway` 3; inbound: `receiveInbound`, feeder (b) relay event and receiver, marker with lease, boot assertion | **4** | 3 / M + M | 2 each | -4a, -4b (HELD relay and tiers), the `wouldRoute` split | the failure table of 3.2; window parity (reply inside and outside the 24 h window after an inbound recorded at the owner); double delivery creates 0 duplicate holds; Marketplace IN rows added 0 | `WA_CONVERSATION_REMOTE` OFF (all pieces together) |
| -5c | Marketplace | `leads/lead-reveal.service.ts:126, 197` to `sendSecure` | **2** | **4** / S | 2 + security checklist | -4a (with F1, F2, F5, F10 designs) | code never in outbox, idempotency record, logs, mock row (grep of captured output: 0 hits of the synthetic code); the 4th request in an hour = 429 and caches nothing; owner down = 503, 0 queued rows; timeout = UNKNOWN rule; "latest code only" verifier test | `SEPARATION_PORT_NOTIFY_SENDSECURE_REMOTE` to LOCAL |
| -5d | Marketplace | `partner-leads`: keep `createPlatformNotifier`, inject the shim whose `send` calls `sendDirect` with `queue: false`; read the notifier's use of `hub` first | **1** | 3 / S | 2 | -4a | layer parity (preference, consent, quiet hours, the five alert outcomes) 0 differences on the fixture; no outbox row for an alert | revert |
| -7 | BC + Marketplace | `OpsMessagingController` extraction, guard proofs of 4.2, edge row, `dev/*` deny, `devRoutesEnabled` pin | n/a | 3 / M | 2 | -3a; P12-08 merged before any exclusion | OpenAPI diff 0; effective guards equal; route-once over 3 profiles; role-pair probe; the 6 comms probes plus 5 ops probes: 0 of 11 answer 5xx; `MessageLog` missing 0 of 3 | remove the exclusion first, then the edge rows (TEST only) |
| -8 | Marketplace | tests table, seed split, BC demo seed, scan wired into CI report-only | n/a | 2 / M | 1 | -5a to -7 | script counts 0; seed leaves 0 `MessageLog` rows on a scratch Marketplace DB | revert |
| -9 | BC + Marketplace | `hub.setConfigSource` owner pull (Q4) | n/a | 3 / M | 2 | -4a, replica pattern | config parity diff 0 | revert |

Order: **-0 and -4a start now, in parallel**; -4b and -6 wait for the acceptance of this revision; -5a and -5d after -4a (-5a durable behaviour beyond the 4 minute default also needs -4b); -5c after -4a and the security checklist (`sendSecure` is not durable, so it never needs -4b); -5b + -6 as a pair after -4a and -4b; -3a then -7; exclusions wait for P12-08; -8 after -5a to -7; -9 last. Longest chain: -4a, then -4b, then the -5b + -6 pair, then -8 (4 sequential steps), plus the P12-08 wait. Shared files (`libs.lock.json`, `app.module.ts`, `service-bootstrap.ts`, `service-route-map.json`, generated zone files) follow the union rule: regenerate, never hand-merge.

### 8.2 Rollback granularity (W948 F12)

- **Per-op flags**, each default unset = LOCAL, each a start-up error on any value but `true` or `false`: `SEPARATION_PORT_NOTIFY_SENDDIRECT_REMOTE`, `..._SENDSECURE_REMOTE`, `..._RECEIVEINBOUND_REMOTE`, coupled with `WA_CONVERSATION_REMOTE` as in 3.4. The global `SEPARATION_PORT_NOTIFY_REMOTE` stays for `notify.send`. An additive `isOpRemote(port, op, env)` reads them; rolling back the OTP op does not touch the other ops.
- **Validity window.** LOCAL fallback is real only while (i) the Marketplace `MessageLog` table still exists and (ii) its admin view is still served by the Marketplace. After the exclusions of -3b and -7 the admin routes and the log live only at the owner, so a LOCAL fallback would write rows into a table nobody can read; the rollback procedure therefore removes the exclusion first (restoring the Marketplace admin routes) and then flips the op flag. LOCAL stays supported **until the Marketplace table is dropped, which is class G and a later separate step** (Q7); that drop is never part of P12-02 and needs the founder.
- After the drop LOCAL cannot write at all; at that point rollback means restoring the owner, not the flag, and the step carries its own gate.

## 9. Founder questions

**Expected: 0.** Every choice above is class A (reversible engineering inside the approved architecture) or class C. What would turn one into a founder question:

| Trigger | Class | Where it would appear |
|---|---|---|
| `AVAILABILITY_NOTICE` or any `purpose` is in truth marketing to people without consent evidence, or a send needs consent or opt-out wording | F (legal or clinical wording and consent) | section 2.4, P12-02-5a |
| Any OTP, reveal link, privacy, consent or opt-out **text** has to change to make the op work (the op passes caller text through; it must not rewrite it) | F | P12-02-4, -5c |
| A real provider (SMS, WhatsApp, e-mail) is switched on, a vendor contract or a paid quota is needed for the test pair | E (new financial commitment) and a real-credential rule | section 2.9 mock rule; TEST uses mock only |
| Dropping the physical `MessageLog` table or any row deletion on the Marketplace database | G (irreversible data deletion) | Q7, a later separate step |
| Widening a guard (for instance adding or removing a step-up) or enabling an MFA-gated or LAUNCH_LOCKED flag | D, and a security-policy change | section 4.2 item 3: not done here |
| The launch guard, G01 to G20, or any bypass is needed to deploy | G | not needed by this design |

If the coordinator disagrees with the stricter suppression behaviour of section 2.8, that is a class A switch (`DIRECT_SEND_ENFORCE_SUPPRESSION`), not a founder question.

## 10. Differences from the DeepSeek design, named

1. **D5 (raw sends and inbound)** is decided here: `notify.sendDirect`, `notify.sendSecure`, `notify.receiveInbound`, the relay for the provider ingress, and one WhatsApp flag.
2. **D6 (ops views)** is decided: the five methods move in P12-02-7, the P12-08 wait is on the exclusion step only.
3. `dev/messaging/*` has an environment guard (Q6); the edge deny row is added.
4. **The count is 15** (14 lines + 1 notifier). DeepSeek's 15 was right; W942's 14 and revision 1 were wrong (W948).
5. D1: the first cut is not complete without P12-08 (section 1).

## 11. Not claimed

Added in revisions 2 to 5: the HMAC `hashBody` construction, the per-op timeouts, `retries: 0`, the per-purpose ages and the tier policy, the HELD relay with `wouldRoute`, and the shim are designs, not built. W948 reviewed revisions 1 to 4 (CHANGES each); the round-4 items C1 to C3 and N1 to N3 are addressed in revision 5 and a re-review of revision 5 is pending. UNVERIFIED: the marker TTL, the budget and age values, the edge-log header handling, the retry figures (formula results, not measurements; the outbox claim SQL beyond the `attempts <` clause was not read), the outbox completion semantics of a cancel, and that the notification layer uses only `send` and `channelMode` of the hub (now supported by the `Pick` type at `notification.bridge.ts:33`).

No criterion is MET. No relation is removed. The `purpose` mapping, the per-site classes, the owner issuer parity, the effective guards, `NODE_ENV` on LIVE, the equality of the owner and Marketplace channel config, and every runtime behaviour in sections 2 to 8 are UNVERIFIED until built and run. Counts are STATIC lower bounds for the patterns the P12-01 script and W942's `git grep` know. Rate-limit numbers are starting values. Nothing here was run, deployed, merged or flagged.
