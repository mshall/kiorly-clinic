# P12-02-5a and P12-02-5d: implementation plan for the Marketplace swap to `notify.sendDirect` (plan, W976)

Author `claude-w976` for `claude-coordinator`, 27 Dec 2026. Task: P12-02 (wave W1, relation 9), PRs **-5a** (8 sites) and **-5d** (1 site) of `_docs/separation/P12_02_MESSAGELOG_WIRING_DESIGN_2026-12-27.md` revision 5 (`d28b37ed5`, W948 APPROVE with conditions B1 to B3 at `ce6063ba5`).

**Docs only. A plan, not a change.** No code, flag, gate, migration, route, config or deployment is changed. Nothing heavy was run: the only execution was W952's read-only scanner against the Marketplace checkout (one pass, output quoted in section 1) and `git show` / `git grep` reads. No secret, no PHI, no real data. Every statement carries one label: `STATIC` (source read at the pin, not executed), `CODE-READ` (a reading of a specific function), `PROPOSAL` (a choice made here, not yet reviewed), `MEASURED` (the one scanner run), `UNVERIFIED`. No AH-C2 criterion is marked MET. Sizes are ESTIMATE.

## 0. Pins read

| Repo | Ref | Note |
|---|---|---|
| Clinic | `origin/main` `6b083cf04` | design rev 5, W948 APPROVE, W952 scanner `_docs/separation/tools/ah-c2-p12-02-sends-scan.mjs` |
| Marketplace | `origin/main` `e7a75dec` | the 15 sites and the 4 consumers read here; `libs.lock.json` pins `@kiorly/platform` `75e4728` (0.44.1) |
| backend-components (BC) | local `claude/w955-p1202-4a`: contract and handlers read at **`74a4aed`** (head is now `85f976d`, a test-only follow-up for W966's T1); `claude/w956-p1202-4b` `f7f120f` (0.49.0, outbox policy) read for the tier names only | **no PR exists for either at the time of reading** (UNVERIFIED that nothing was pushed since) |

Line numbers below are Marketplace `e7a75dec` and match the scanner output (CODE-READ + MEASURED, same lines as design section 2.1).

## 1. What each PR converts

Scanner output at `e7a75dec` (`--expect 15/4/2` OK, MEASURED): 15 uncovered sends, 4 covered, 2 inbound sites.

| PR | Sites (Marketplace `e7a75dec`) | Purpose | Op | Count |
|---|---|---|---|---|
| **-5a** | `passport-v3-g4/link-notification.service.ts:61` | `PUSH_PASSPORT_LINK` | `sendDirect` | 1 |
| | `availability/availability.service.ts:219` | `AVAILABILITY_NOTICE` | `sendDirect` | 1 |
| | `leads/lead-notifier.ts:40` (applicant ack), `:48` (team alert), `:70` (assignee), `:91` (reminder and escalation) | `LEAD_ACK_AND_TEAM_NOTICE` | `sendDirect` | 4 |
| | `ai-gateway/assistant/assistant.cost.service.ts:321` (e-mail), `:336` (SMS and WhatsApp loop) | `AI_COST_ALERT` | `sendDirect` | 2 |
| **-5d** | `partner-leads/lead-alerts.service.ts:143` (`notifier.service.dispatch`, through the shim) | `OPS_LEAD_ALERT` | `sendDirect`, `queue: false` | 1 |
| **total here** | | | | **9 of 15** |
| not here | `channels/whatsapp-booking.service.ts:49`, `assistant.orchestrator.ts:336`, `assistant.router.ts:45`, `:90` | conversational | `sendDirect` | 4, **-5b + -6 pair** (blocked on -6, section 8) |
| not here | `leads/lead-reveal.service.ts:126`, `:197` | SECURITY | `sendSecure` | 2, **-5c** |

Arithmetic: 8 + 1 + 4 + 2 = 15. Scanner expectation after each PR (PROPOSAL, depends on the scanner request in section 4.3): after -5a `7/4/2`, after -5d `6/4/2`; `0/.../0` only after -5b, -5c and -6.

Two of the four lead-notifier lines are not "applicant ack and team alert" only: `:70` is the onboarding-assignee mail and `:91` the reminder and escalation mail. They share the `LEAD_ACK_AND_TEAM_NOTICE` purpose and one purpose-level maximum age (22 h) by the design's closed enum; four different `templateId` values distinguish them (STATIC). A purpose rename would be a reviewed change of the contract file, not made here.

## 2. Findings that change the plan (read before the per-site table)

The design is sound; reading the **built** contract and handlers (`74a4aed`) against the **real** call sites found eight points the design does not state. Each has an owner and a test.

| # | Finding | Evidence | Consequence for -5a / -5d | Owner |
|---|---|---|---|---|
| **F-1** | The owner walk only tries channels that are in the market's failover order **for the purpose's class**, and a single explicit target outside that order is silently skipped: zero attempts, answer `FAILED`, `retryable: false`, nothing sent. The default order is `TRANSACTIONAL [WHATSAPP, SMS, EMAIL]`, `SECURITY [SMS, WHATSAPP]`, `REMINDER [WHATSAPP, SMS]`. `AI_COST_ALERT` is SECURITY by observed class and its first site sends **EMAIL**, so under the default config the cost-cap e-mail would never be sent. Today `hub.send({ channel })` sends on the named channel with no order check. The BC handler spec uses a fake order with EMAIL in SECURITY, so the gap is not covered | CODE-READ `notify-direct-handlers.ts` `walk` (`order = [...].filter((c) => byChannel.has(c))`, `tried === 0` returns the initial FAILED); `messaging-config.ts:76` default order; spec `cfgOrder` line 11 | Site 7 (`:321`) is **red under the default owner config** until BC is fixed. All other 8 sites pass under the default order. A market config that drops a channel from a class breaks the same way, so the red test is generic | **BC follow-up** (section 8, item BC-1): a single explicit `target` is always attempted; the order only sorts several targets; zero attempts is `FAILED` with a distinct non-retryable error code, never a silent empty walk |
| **F-2** | `AVAILABILITY_NOTICE` accepts `TRANSACTIONAL` and `REMINDER`; the site passes `messageClass: klass` where `klass` is `TRANSACTIONAL` or **`MARKETING`** (`availability.service.ts:202`, the admin route `POST :market/launch-notices`, body `messageClass`). The contract refuses MARKETING (BC spec: "a class F question for -5a") | CODE-READ site + `direct-send-sites.contract.unit.spec.ts` | With the flag ON a MARKETING launch notice must **not** cross, and must **not** be downgraded to TRANSACTIONAL (that would send marketing without the consent evidence the MARKETING path checks). It is refused with a typed 409 and no row is touched. LOCAL (flag OFF) is unchanged. Whether a remote marketing send is ever wanted is a **class F** question for the founder's legal path, not decided here | this PR (refusal), class F (future) |
| **F-3** | `sendDirect` has **no** `hashBody`, so the idempotency record stores a plain sha256 of the whole wire body, and the body contains `issuedAt`. A **re-run of the same logical message** (operator re-runs launch notices, a sweeper retries, a crash between send and state update) builds a new `issuedAt`, so the hash differs and the owner answers **409 `IDEMPOTENCY_KEY_REUSED`** instead of replaying the stored answer | CODE-READ `idempotent-exec.ts` (`slot.bodyHash !== hash` throws 409), `port-definitions.ts` (`sendDirect: { mutating, timeoutMs: 5000, durable }`, no `hashBody`), `port-clients.ts` | The re-run is a normal operation for sites 2, 4 (reminders), 5. Two fixes, in order of preference: **(A)** BC adds a `hashBody` for `sendDirect` that excludes `issuedAt` (the same construction as `sendSecure`, no secret fields to hide, so a plain canonical hash is enough); **(B)** fallback in the Marketplace helper: a 409 `IDEMPOTENCY_KEY_REUSED` on a key that embeds an immutable business id is mapped to "already accepted by the owner" and counted, never to a failure and never to a second send. Both need a test; (A) removes the ambiguity | **BC follow-up** BC-2 (A) or this PR (B) |
| **F-4** | `market` is **required** (`/^[A-Z]{2}$/`); `link-notification:61`, all four `lead-notifier` sites and the `OPS_LEAD_ALERT` path pass no `market` today (the hub defaults to `EG`, `messaging.hub.ts:73`). A missing market is a 400 | CODE-READ `direct-send-port.ts` `common()`; hub `config(market = 'EG')`; `config.ts:170` `defaultMarket` | Sites without a market pass `cfg().defaultMarket` (`EG` by default). Observable delta: the owner's `MessageLog.market` is `EG` where the monolith may store null for these rows (UNVERIFIED whether the hub writes the default). Test pins the value | this PR |
| **F-5** | In LOCAL mode `PortClients.call` runs the in-process handler, and the new ops register a handler **only when `SEPARATION_PORT_NOTIFY_<OP>_SERVE=true`** (`isOpServed`, default false). So with the flag OFF a site that calls `ports.get('notify').sendDirect(...)` gets **501 `PORT_OP_NOT_WIRED`** in the Marketplace process, and, if the serve flag were turned on there to avoid that, the LOCAL path would apply the new strict assert and the new abuse budgets (20 per hour per recipient and purpose, 120 per minute per caller, 5 000 per day) to **today's default mode** | CODE-READ `notify-direct-handlers.ts` `onModuleInit`, `port-config.ts` `isOpServed`, `port-clients.ts` | LOCAL must stay **today's code path byte for byte**: the Marketplace helper keeps a LOCAL branch that calls the injected hub exactly as the site does now, and only the REMOTE branch uses the port. Rollback is then exactly "flag to LOCAL" with no behaviour change. Consequence for the scanner: see F-8 | this PR (helper design, section 3) |
| **F-6** | `HubChannelAdapter.send` (used by the notification layer behind `OPS_LEAD_ALERT`) passes fields the contract has no place for: `messageId`, `requestedLocale`, `templateVersion`, `translationVersion`, `translationReview`, `unsubscribeUrl` (`assertSendDirectInput` rejects unknown keys). The shim cannot forward them, so the owner's `MessageLog` row loses them | CODE-READ `notification.bridge.ts:34-48`, `direct-send-port.ts` `noUnknown` list | For `OPS_LEAD_ALERT` the first four are template-rendering metadata stored on the log row (W2-MP-CONTENT) and `messageId` / `unsubscribeUrl` are unset for this alert (`metadata` is `{ sub, templateId }`). Accepted delta in -5d **or** a BC additive minor adding optional `requestedLocale`, `templateVersion` (class A). Recommend recording it as a named delta, not building it | -5d, optional BC-3 |
| **F-7** | The contract constants, `isOpRemote` and `assertSendDirectInput` are **not** exported from `service-ports-public.ts` at `74a4aed` (only `isPortRemote`, `PortClients`, `CallOptions`). The Marketplace already imports sub-paths (`@kiorly/platform/common/config`), so sub-path imports work, but a stable public barrel is the shared-components way | CODE-READ `service-ports-public.ts` | Import via sub-paths in the first cut; ask BC to add a barrel export in BC-1 | BC-1 |
| **F-8** | W952's scanner counts every `hub.send(` line. A LOCAL branch that keeps one `hub.send(` inside the helper is counted as an uncovered send forever, so acceptance measure 2 ("0 sends not routed through the ops") cannot reach 0 while LOCAL exists | CODE-READ scanner, design section 6 | The scanner needs a second bucket: `hub.send(` inside the one helper file that carries the marker comment `// P12-02 LOCAL FALLBACK` is reported as `localFallback` (expected 1), not as `uncovered`. The final acceptance becomes `uncovered 0` and `localFallback 1` until the Marketplace table drop (class G, a later step) retires LOCAL. This is a **request to the scanner owner**, not an edit here | mailbox REQUEST (section 9) |

## 3. The call shape (common to all nine sites)

### 3.1 Where the helper lives (decision D-1, PROPOSAL, class A)

Shared-components rule: write it once. Recommended: a small BC addition (`DirectSendClient`, additive minor, in BC-1 below) that takes a hub-shaped message and returns a hub-shaped result. Fallback if BC-1 is slow: one Marketplace file `apps/api/src/messaging-direct/direct-send.service.ts` with the same API, promoted later (a class A deviation to be recorded). The helper is the **only** place that touches `PortClients`, `isOpRemote` and the hub for these sites.

API (PROPOSAL):

```ts
directSend.send({
  site: 'PUSH_PASSPORT_LINK' | 'AVAILABILITY_NOTICE' | ...,   // the DIRECT_SEND_SITES purpose
  key: string,                  // idempotency key, section 3.3
  msg: HubOutbound,             // exactly what the site passes to hub.send today (channel, to, templateId, locale, body, subject, sub, market, messageClass, data)
  issuedAt?: Date,              // default now
  queue?: boolean,              // default true; false only for OPS_LEAD_ALERT
}): Promise<{ ok: boolean; id?: string; providerRef?: string; error?: string | null; queued?: boolean; retryable?: boolean; replay?: boolean }>
```

- **LOCAL branch** (flag unset or `false`): `return this.hub.send(msg)` with the **same object the site built before the change**; nothing else. This is the only `hub.send(` left (F-5, F-8).
- **REMOTE branch** (flag `true` and the purpose not in the local list, section 6): builds the request, runs `assertSendDirectInput` (imported from the BC contract) **before** the call so a shape bug is a Marketplace-side test failure and never a production 400, then `ports.get('notify').sendDirect(input, { idempotencyKey: key, queue })`.

### 3.2 Request construction (per field)

| Field | Rule (PROPOSAL, CODE-READ against `assertSendDirectInput`) |
|---|---|
| `purpose` | the site's closed enum value; unknown is a Marketplace test failure |
| `templateId`, `locale`, `body`, `subject`, `sub` | exactly the values the site passes today; `body` is **required and non-empty, at most 4096** (every one of the nine renders a body in the code read; a site that could render an empty string is a Marketplace-side refusal, tested); `subject` at most 200; `sub` must match `^[A-Za-z0-9][A-Za-z0-9:_.\-]{0,119}$` (UNVERIFIED for every `OpsStaffContact.sub` and Cognito `sub`; test with a UUID and with a `|`-style subject, which is refused and falls back to omitting `sub`, recorded) |
| `market` | the site's market where it has one (sites 2, 7, 8); otherwise `cfg().defaultMarket` (F-4) |
| `messageClass` | **omitted** where the contract fixes the class (sites 3 to 6, 7, 8, 9: passing it is a 400 for a fixed purpose); passed only where the contract allows a choice (site 1: `TRANSACTIONAL` or `REMINDER`; site 2: `TRANSACTIONAL` only after F-2) |
| address | **always `targets: [{ channel, kind, value }]` with one entry** (explicit channel). A bare `recipient` of kind `PHONE_E164` is mapped by the owner to WhatsApp only (`KIND_CHANNEL`), so an SMS send **must** use `targets`. `kind`: `EMAIL` for e-mail, `PHONE_E164` for SMS and WhatsApp (`+20...` after `normalizeContact`, which already yields `+20` and ten digits, CODE-READ), `DEVICE_TOKEN` for PUSH (`targets` accepts `DEVICE_TOKEN` or `SUB` for PUSH). A value that fails the owner's shape check is a Marketplace-side refusal, counted, not sent |
| `data` | site 1 only: `{ i, v: 1, collapseId }` exactly as `buildLockScreenPayload` builds it (the contract checks `li_` plus 22 characters, `v === 1`, `kx:` plus 16 hex); no other site passes `data` |
| `issuedAt` | `new Date().toISOString()` once, when the command is built, before any enqueue (design section 2.3); the future bound is 60 s |
| `variables` | omitted (every site renders its own body; the WhatsApp template variables of the notification layer are the one exception, site 9) |

### 3.3 Idempotency key rule

The key must be 8 to 120 characters of `[A-Za-z0-9:_.-]`, built from the **business event**, never from the body or a digest of values. A part that can hold other characters (an e-mail address, a `sub`) is replaced by `h` plus the first 16 hex characters of the keyed `addressHash` (the same helper the hub uses), never the raw address. One test per site asserts length, alphabet and that two different recipients give two different keys and one recipient gives one key.

### 3.4 Answer mapping (all sites)

| Owner answer | Helper result (hub-shaped) | Note |
|---|---|---|
| `SENT` | `ok: true`, `id: messageLogId` | |
| `ACCEPTED` | `ok: true`, `id` | |
| `SUPPRESSED` | `ok: false`, `error: 'ADDRESS_SUPPRESSED'` | same string the hub gives today |
| `FAILED`, not retryable | `ok: false`, `error: 'SEND_FAILED'` | |
| `{ queued: true, reason }` (owner unreachable, durable op, `queue` not false) | `ok: false`, `queued: true`, `error: 'QUEUED'` | **not an error**; each site decides what a queued message means (section 5) |
| `invalidToken: true` | the result carries `invalidToken: true`; the **caller** revokes its own `DeviceToken` row (sites 1 and 9) | design R4, C3 |
| 409 `IDEMPOTENCY_KEY_REUSED` (F-3, fallback B) | `ok: true`, `replay: true` | counted in a metric; never a second send |
| `PortUnavailableError` (503 `PORT_*`, only when `queue: false` or no outbox) | `ok: false`, `error: 'OWNER_UNAVAILABLE'` | typed, never thrown into a user request (sites are "never throws") |
| 501 `PORT_OP_NOT_WIRED` | `ok: false`, `error: 'DIRECT_SEND_NOT_WIRED'`, logged once with the purpose | the flag is ON in the caller and the owner has not served the op: a deployment mistake, never queued |
| 400 / 403 | `ok: false`, `error: <code>` | logged with purpose and code only, never recipient, body or variables |

## 4. Per-site plan

All lines are Marketplace `e7a75dec`. "Today" is what the code does now (CODE-READ). The tier column needs -4b (section 8): before -4b every durable site shares the default policy, a buffer of about 254 s (design section 2.3, W948 C1).

### 4.1 Site 1: `passport-v3-g4/link-notification.service.ts:61` (`PUSH_PASSPORT_LINK`)

| Item | Plan |
|---|---|
| Today | inside `if (dispatchOn())`, per bound device: `await this.hub.send({ channel: 'PUSH', sub, to: d.token, templateId: payload.templateId, locale: effective(locale), body: payload.body, subject: payload.title, data: { ...payload.data, collapseId: payload.collapseId }, messageClass })`; the result is **ignored**, `deliveries++` for every device; the dedupe row is already `SENT` before any send (claim first) |
| Call | `directSend.send({ site: 'PUSH_PASSPORT_LINK', key: 'plink:' + dedupe.slice(0, 40) + ':' + d.id, msg: <same object> + market })`; `targets: [{ channel: 'PUSH', kind: 'DEVICE_TOKEN', value: d.token }]`; `messageClass` kept (`REMINDER` when `entryFor(kind).notify === 'REMINDER'`, else `TRANSACTIONAL`, both allowed); `data` exactly `{ i, v: 1, collapseId }` (`dedupeKey` is a 64-hex sha256, so the key is about 14 + 40 + 1 + id length, under 120; UNVERIFIED `DeviceToken.id` length, asserted by the key test) |
| Tier | `hour` (max age 1 h, 18 attempts, cap 300 s) once -4b is on main; before: the 254 s buffer |
| Owner down | `queued` is returned as a normal answer, so `deliveries++` is **unchanged** and `plan()` returns as today. After the buffer (or the tier age) the row goes DEAD with a count-only alert at the owner; the dedupe row stays `SENT`, so a lost push is not re-sent, which is **the same outcome as a provider failure today**. No typed 503 reaches `plan()` |
| Other errors | 400 / 403 / 501 are caught and logged (purpose and code only); `deliveries` counts only accepted or queued sends (new, on the error path only; today a thrown hub error would propagate, a provider `ok:false` was ignored) |
| `invalidToken` | on `true` the site revokes exactly that `DeviceToken` row: `updateMany({ where: { id: d.id, revokedAt: null }, data: { revokedAt: new Date() } })` (today the hub does this in its own database, `messaging.hub.ts:177`) |
| Tests, red first | (1) LOCAL golden: hub spy receives the same object for a fixture of each kind and both classes (written green against unchanged code); (2) REMOTE: `assertSendDirectInput` accepts the built input for every `IntentKind`; (3) no `hub.send` call when REMOTE; (4) key shape, length, one key per device; (5) owner down (spy throws `PortUnavailableError`, real `PortClients` queues) gives `deliveries === n`, no throw; (6) `invalidToken` revokes exactly one row on a scratch database and no other; (7) a refused `data` (extra key) is a Marketplace-side error, not a send; (8) the neutral-payload violation path (`lockScreenViolations`) is unchanged and runs before any send |

### 4.2 Site 2: `availability/availability.service.ts:219` (`AVAILABILITY_NOTICE`)

| Item | Plan |
|---|---|
| Today | admin route `POST :market/launch-notices` (`SuperAdminOnly`), loop over up to 500 `LaunchInterest` rows: `res = await this.hub.send({ channel: contactKind === 'EMAIL' ? 'EMAIL' : 'SMS', to, templateId: 'launch_notice_v1_proposed', locale, body, subject: 'Kiorly', market: cc, messageClass: klass }).catch(() => ({ ok: false }))`; `ok === false` counts failed; otherwise `notifiedAt` is set and `sent++`; sandbox rule `assertLaunchNoticeSandbox` (SMS and EMAIL must both be mock) runs first |
| Call | `key = 'launch-notice:' + r.id`; EMAIL: `targets: [{ channel: 'EMAIL', kind: 'EMAIL', value: to }]`; phone: **`targets: [{ channel: 'SMS', kind: 'PHONE_E164', value: to }]`** (not a bare `recipient`: it would go to WhatsApp, section 3.2); `market: cc`; `messageClass` omitted for TRANSACTIONAL (the purpose default; passing `TRANSACTIONAL` explicitly is also allowed because the purpose has a choice list, pick one and pin it) |
| F-2 | with the flag ON and `klass === 'MARKETING'`: throw `conflict('LAUNCH_NOTICE_MARKETING_NOT_REMOTE', ...)` **before** the loop, nothing sent, no `notifiedAt`; dry run unchanged. A test covers both flag states |
| Sandbox rule | `assertLaunchNoticeSandbox` reads `this.hub.channelMode(...)` in the Marketplace environment while the **owner** decides the real mode. Keep the check, add one assertion in the scratch pair that the two agree (design section 2.4 R7 pattern); never relax it |
| Tier | `notice` (22 h, 49 attempts, cap 1 800 s) after -4b; before: 254 s |
| Owner down | `queued` for each row: **do not set `notifiedAt`, do not count as sent**; add `queued` to the return object (additive field). A re-run of the route re-enqueues the same keys, which the outbox dedupes by key; if the owner has meanwhile answered, F-3 decides: fixed by BC-2 it replays, otherwise the helper maps the 409 to "accepted" and **now** `notifiedAt` is set. The operator-visible result is `{ sent, failed, queued }` instead of `{ sent, failed }` |
| Other errors | `ADDRESS_SUPPRESSED` and `SEND_FAILED` count `failed` as today; the old `.catch(() => ({ ok: false }))` is kept as the last line of defence |
| Tests, red first | (1) LOCAL golden for both channels (and for MARKETING with the flag off); (2) REMOTE accepted by `assertSendDirectInput` for e-mail and SMS, `targets` channel is `SMS` for a phone; (3) MARKETING is refused with the flag on and **nothing is sent, nothing marked**; (4) owner down gives `queued` counted, no `notifiedAt`; (5) re-run of the same route twice: no second send (F-3 variant under test); (6) mock-only rule still enforced; (7) key length and alphabet for 500 rows (distinct keys); (8) the `+20` normalised phone passes the E.164 check for every valid `normalizeContact` output |

### 4.3 Sites 3 to 6: `leads/lead-notifier.ts:40, 48, 70, 91` (`LEAD_ACK_AND_TEAM_NOTICE`)

All four are EMAIL, TRANSACTIONAL (class fixed, **omit** `messageClass`), caller-rendered `subject` and `body` (reference and provider type only, no contact details), inside `try { ... } catch { log.warn }` ("never throws"). `onNewLead` is called `void` from `leads.service.ts:146` (fire and forget), `onOnboardingAssigned` from `lead-onboarding.service.ts:100` (inside its own `try`), `onLeadReminder` from `lead-routing.service.ts:174, 179` (inside the sweeper, after an `updateMany` claim, `claim.count === 1`).

| Site | Key (PROPOSAL) | Address | Today's result use |
|---|---|---|---|
| `:40` applicant ack | `lead-ack:{n.id}` | `n.email` | `ack = r.ok`; event `NOTIFY { to: 'applicant', channel: 'EMAIL', ok }` |
| `:48` team alert, per staff (take 20) | `lead-team:{n.id}:{safe(s.sub)}` | `s.email`, `sub: s.sub` | `team++` when `r.ok`; one event with the count |
| `:70` assignee | `lead-assigned:{n.leadId}:{n.requestId}:{safe(n.assigneeSub)}` | `s.email`, `sub` | `{ sent: r.ok }`; event `NOTIFY { to: 'assignee', sent }` |
| `:91` reminder or escalation | `lead-remind:{n.leadId}:{n.level}:{safe(s.sub)}` (the sweeper's claim makes a level fire once per lead; the first task of the PR is to read `lead-routing.service.ts` around `:160-180` and confirm the key granularity matches that guard, UNVERIFIED) | `s.email`, `sub` | `sent++` when `r.ok`; event `REMINDER { recipients, sent }` |

| Item | Plan |
|---|---|
| Tier | `notice` (22 h): the applicant and team mails are still useful hours later; after -4b. Before: 254 s |
| Owner down | the loops stay inside the existing `try`: `queued` results count as **not sent** in the returned numbers and are added to the event data as `queued: n` (additive JSON key on `LeadEvent.data`, no schema change); the applicant request is never delayed because `onNewLead` is not awaited. The first failing calls wait up to the transport deadline (2 x 5 s) until the breaker opens (5 failures, 15 s), then fail fast and queue: a team alert to 20 staff costs at most about 5 x 10 s of background time on the first outage burst (CODE-READ `http-port-transport.ts`, ESTIMATE) |
| `sub` | passed as `sub` for sites 4 to 6 (the hub uses it for preference lookups); the safe-id check from section 3.2 applies |
| Tests, red first | per site: (1) LOCAL golden of the exact argument object; (2) REMOTE input accepted by the contract assert, class omitted, `targets` EMAIL, `market` = default; (3) the event data and the returned numbers for `SENT`, `SUPPRESSED`, `FAILED`, `queued`; (4) `try/catch` still swallows a thrown `PortError`; (5) 20 staff, owner down: bounded wall time with a fake transport and the real breaker; (6) key test; plus one cross-site test that the four sites use four different key prefixes so a reminder can never collide with an ack |

### 4.4 Sites 7 and 8: `ai-gateway/assistant/assistant.cost.service.ts:321, 336` (`AI_COST_ALERT`)

`notify()` is called from `record` at `:289, 295` with `await`. It builds one bilingual body, then one EMAIL job per address in `COST_CAP_ALERT_EMAILS` and, per phone in `COST_CAP_ALERT_PHONES`, one SMS and one WhatsApp job; class **SECURITY** as observed; `.catch` logs a warning per job; `Promise.allSettled`.

| Item | Plan |
|---|---|
| Call, site 7 | `targets: [{ channel: 'EMAIL', kind: 'EMAIL', value: to }]`, `subject`, `body`, `market: o.market`; `messageClass` omitted (fixed `SECURITY`) |
| Call, site 8 | per phone, **two** calls: `targets: [{ channel: 'SMS', ... }]` and `targets: [{ channel: 'WHATSAPP', ... }]` (kind `PHONE_E164`; the configured phones must be E.164, a malformed entry is refused Marketplace-side and counted); `body.slice(0, 900)` kept |
| Key | `cost-cap:{kind}:{market}:{day}:{costMinor}:{channel}:h{addressHash16}` (`costMinor` at the crossing is unique per crossing, so a breaker reset followed by a second trip the same day makes a new key; without it the second trip would hit F-3's 409 or be suppressed as a replay) |
| Tier | `hours4` (4 h, 17 attempts, cap 1 800 s) after -4b; before: 254 s |
| F-1 | site 7 is **red until BC-1** under the default owner config (SECURITY order has no EMAIL). It is the one site of the nine that must not be switched on, even on TEST, before BC-1 |
| Owner down | queued; the request path is currently delayed by `await this.notify(...)` up to the transport deadline until the breaker opens. Recommendation (PROPOSAL, behaviour-neutral for results): do not await the owner on the assistant cost path, i.e. `void this.notify(...)` with the existing per-job `.catch`, consistent with the method's own comment "Fire-and-forget ops alerts"; if reviewers prefer parity, keep `await` and measure with a test (budget: the cost-record path completes within 3 s with the owner down after the breaker is open) |
| Tests, red first | (1) LOCAL golden for e-mail, SMS, WhatsApp; (2) REMOTE accepted by the assert with the fixed SECURITY class; (3) **default-order test against the real `failoverOrderFor` defaults**: an EMAIL SECURITY target must produce one attempt (red until BC-1); (4) key uniqueness across WARN and TRIPPED, channels, recipients and a reset-then-retrip; (5) owner down: queued, no throw, bounded path time; (6) no address in any log line (grep of captured output) |

### 4.5 Site 9 (**-5d**): `partner-leads/lead-alerts.service.ts:143` (`OPS_LEAD_ALERT`)

The call is `this.notifier.service.dispatch({ type: 'OPS_LEAD_ALERT', severity: 'IMPORTANT', recipient: { id, phone, email, deviceIds, locale }, params, channels: [channel], idempotencyKey: `${d.id}:${scheduledFor}`, metadata: { sub, templateId: 'ops.lead_alert' } })`, followed by `outcomeOf` into the five alert states. `notifier` is built in the constructor by `createPlatformNotifier(hub, prefsStore)`. `createPlatformNotifier` already takes `Pick<MessagingHub, 'send' | 'channelMode'>` at `74a4aed` (CODE-READ `notification.layer.ts:136`), which answers the design's UNVERIFIED about what the layer uses.

**Change (PROPOSAL):** keep `createPlatformNotifier`; replace its first argument with `directSendShim` (the identifier must contain `shim` for the scanner, F-8 note). The shim implements exactly `send(m)` and `channelMode(ch)`:

- `send(m)`: maps the layer's `OutboundMessage` to `directSend.send({ site: 'OPS_LEAD_ALERT', queue: false, key, msg })`, `targets: [{ channel: m.channel, kind, value: m.to }]` with `kind` `EMAIL`, `PHONE_E164` (WhatsApp) or `DEVICE_TOKEN` (PUSH); `messageClass` omitted (fixed `TRANSACTIONAL`); `templateId` `m.templateId` (`ops.lead_alert`, allowed by the id pattern); `market` default; `sub: m.sub`. **Returns exactly `{ ok, providerRef, error }`** (what the hub path gives the layer; design C3), nothing more.
- Key: `ops-alert:{notificationId}:{channel}:{n}` where `notificationId` is the layer's id and `n` is the shim's own per-notification call counter (so a layer-level retry is a new logical call rather than a 409 under F-3; UNVERIFIED that the layer retries and that `notificationId` is stable, tested). At-least-once on a timeout is accepted for a staff alert and stated.
- On `invalidToken: true` the shim itself runs `deviceToken.updateMany({ where: { token: m.to, revokedAt: null }, data: { revokedAt: new Date() } })` on the Marketplace database (the layer never sees the flag).
- `channelMode(ch)`: reads the Marketplace environment as `hub.channelMode` does today; one scratch-pair assertion that it agrees with the owner (a mismatch changes the mock `device:<sub>` token branch in `devices()`, `:204-207`). `devices()` keeps using the injected hub's `channelMode` directly; the constructor keeps its `MessagingHub` parameter (the hub stays mounted and `@Global`).

| Item | Plan |
|---|---|
| Queue | **`queue: false`** (the alert state machine owns its retry; an outbox retry on top would double-send). No outbox row for an alert (a test) |
| Tier | none (never queued) |
| Owner down | the **only typed-503 path of the nine**: with `queue: false` the transport's `PortUnavailableError` (503 `PORT_*`) reaches the shim, which maps it to `{ ok: false, error: 'OWNER_UNAVAILABLE' }`; the layer records a failed attempt, `outcomeOf` gives `FAILED`, and `deliver` sets the delivery row to `FAILED` with that reason. **No retry mapping is added** (design 2.4): a failed send is `FAILED` with no retry today, so the outcome is the same as a provider failure today. **Decision D-2 (class A, ask):** this means a short owner outage turns every alert in that window into a permanent `FAILED` row, a failure mode that does not exist in the monolith. Option B (recommended if the coordinator agrees; it changes the design text of 2.4): `deliver` maps reason `OWNER_UNAVAILABLE` to "stay `SCHEDULED`, `scheduledFor = now + 60 s`, at most 5 times" (the row has a `reason` column; a counter needs one more column or a parse of `reason`, so the cap is carried in `reason` as `OWNER_UNAVAILABLE:n`, no migration). Default if no answer: option A (parity) |
| Five outcomes | `SENT`, `DEFERRED` (quiet hours, decided by the layer before any send, unchanged), `SKIPPED_CONSENT`, `SKIPPED_OPTOUT`, `FAILED` (including `NO_*` becoming `SKIPPED`): all five must be identical to today on the fixture |
| Parity gaps | F-6 (the log row loses `requestedLocale`, `templateVersion`, translation fields); a malformed `u.phone` that is not E.164 is a 400 where the mock accepted any string (a fixture test with `0100...` and `+20...`); `PUSH` without a token in non-mock mode stays `NO_DEVICE` before the shim |
| Tests, red first | (1) LOCAL golden: the layer produces the same hub arguments with the shim in LOCAL mode as with the real hub (spy on the hub, assert deep equality of the call list for the three channels); (2) the five-outcome table with the shim in REMOTE mode against a fake owner; (3) `queue: false` asserted on every call and **no outbox row** (real outbox on a scratch DB); (4) owner down: `FAILED` with `OWNER_UNAVAILABLE`, no throw out of `deliver`, no second send; (5) `invalidToken` revokes exactly one `DeviceToken` row; (6) shim exposes only `send` and `channelMode` (a test enumerates its own keys, so a later layer change that needs a third member fails loudly); (7) key uniqueness across a layer retry; (8) channel-mode agreement assertion in the scratch pair; (9) scan: the file's `createPlatformNotifier(` first argument is the shim, so `notifier.service.dispatch` is not counted |

## 5. Failure behaviour when the owner is down, per site

The design says "typed 503" for `sendSecure`; for `sendDirect` the behaviour depends on the call option, and **it is a queued answer, not a 503, for eight of the nine sites** (CODE-READ `port-clients.ts` `call`: a `PortUnavailableError` on a durable op with `queue !== false`, an idempotency key and an injected outbox returns `{ queued: true, reason }`; otherwise it throws the 503). Transport behaviour first: 1 + 2 attempts with the same key, per-attempt timeout 5 s, total deadline 2 x 5 s, `Retry-After` honoured up to 10 s, a per-port circuit breaker (5 failures, 15 s) and a retry-token budget; a 429 or 5xx (including the owner's own `502 DIRECT_SEND_RETRYABLE_FAILURE`) is a `PortUnavailableError`.

| # | Site | Today (monolith, hub in process) | Owner down, flag ON, before -4b | Owner down, flag ON, after -4b | What the user or operator sees |
|---|---|---|---|---|---|
| 1 | passport push | hub result ignored; provider failure invisible | queued, 254 s buffer, then DEAD with a count-only owner alert; `deliveries` unchanged | queued, up to 1 h | nothing (as a provider failure today); the dedupe row stays `SENT` |
| 2 | launch notices | `ok:false` counts failed; success sets `notifiedAt` | queued, 254 s | queued, up to 22 h | admin result gains `queued`; no `notifiedAt` until the owner answers |
| 3 | applicant ack | `ack = r.ok`, event `ok` | queued; `ack = false`, event `queued` | up to 22 h | applicant request never delayed (`void`) |
| 4 | team alert | `team` count | queued; count excludes queued | up to 22 h | event shows `queued: n` |
| 5 | assignee | `sent = r.ok` | queued; `sent: false` | up to 22 h | event `sent: 0, queued: 1` |
| 6 | reminder / escalation | `sent` count | queued; excluded from `sent` | up to 22 h | `REMINDER` event shows `queued` |
| 7 | cost-cap e-mail | per-job `.catch` log | queued (after BC-1 only) | up to 4 h | banner and audit unchanged |
| 8 | cost-cap SMS / WhatsApp | per-job `.catch` log | queued | up to 4 h | as above |
| 9 | ops lead alert | provider failure becomes `FAILED`, no retry | **typed `PortUnavailableError` 503, mapped to `FAILED` with `OWNER_UNAVAILABLE`**, no outbox row (D-2 option A); option B keeps the row `SCHEDULED` | same | staff alert not delivered in A; delivered after the outage in B |

Owner returns an error (owner up): 429 and `502 DIRECT_SEND_RETRYABLE_FAILURE` queue (durable sites) or fail (site 9); `400 DIRECT_SEND_STALE` goes DEAD at once once -4b's non-retryable signal exists, and before it exhausts the 8 attempts; `403 DIRECT_SEND_CALLER_NOT_ALLOWED` and `501` are configuration errors, logged with purpose and code only, never queued.

## 6. Flags

| Flag | Owner of the definition | Default | Effect |
|---|---|---|---|
| **`SEPARATION_PORT_NOTIFY_SENDDIRECT_REMOTE`** | BC `OP_REMOTE_FLAGS`, defined in -4a (CODE-READ `port-config.ts`) | unset = LOCAL; any value other than `true` or `false` is a start-up error | the **single** transport switch for every `sendDirect` site converted by -5a and -5d (and by -5b later). Nothing in these PRs sets it |
| `SEPARATION_PORT_NOTIFY_SENDDIRECT_SERVE` | BC, owner side | unset = 501 | set on the owner for TEST only; not a Marketplace setting |
| `SEPARATION_PORT_ALLOWED_CALLERS`, `SEPARATION_PORT_SECRET`, peer URL for `SHARED` | existing | existing | the owner allow-list must include `marketplace` before the first REMOTE call (a probe) |
| **`SEPARATION_NOTIFY_SENDDIRECT_LOCAL_PURPOSES`** (PROPOSAL, optional, class A) | Marketplace helper | empty | comma-separated purposes forced to LOCAL even when the op flag is on (for example `AVAILABILITY_NOTICE` while F-2 is a legal question, or `AI_COST_ALERT` until BC-1). Gives per-purpose rollback without a BC change; the op flag alone covers all 13 `sendDirect` purposes at once. Unknown names are a start-up error |

Rollback of -5a and -5d: set the op flag to `false` (or list the purpose). Valid only while the Marketplace `MessageLog` table and its admin view exist (design 8.2); nothing in -5a or -5d changes that. The conversational sites (-5b) additionally require `WA_CONVERSATION_REMOTE` and are **not** switched by this flag alone (design 3.4): the helper's REMOTE test for those four sites is `isOpRemote(...) && waConversationRemote`.

## 7. Red-first test method (all sites)

Per site, in this order, each step a separate commit so the red state is reviewable:

1. **LOCAL golden, written first and green against unchanged code**: captures, from the unmodified source at `e7a75dec`, the exact object each site hands to `hub.send` (and the returned numbers and events). This is the parity oracle and must stay green after every later commit.
2. **REMOTE contract test, red**: the built input passes the BC contract's own `assertSendDirectInput` (import it; do not re-implement), class omitted where fixed, `targets` form, `market` present, key valid.
3. **No hub call in REMOTE, red**: `hub.send` spy count is 0 and the port spy count is 1 with `{ idempotencyKey, queue }`.
4. **Failure matrix, red**: the rows of section 5 for that site against the real `PortClients`, a fake transport and a scratch outbox (no real owner).
5. **Mutation checks** (each must turn a test red): drop the key, pass `messageClass` where fixed, use `recipient` instead of `targets` for SMS, send MARKETING remotely, set `queue` true on site 9, mark a queued launch notice as notified, forget to revoke a dead token, log a recipient.
6. **Scratch-pair integration** (MEASURED-SCRATCH, mock providers, synthetic recipients only, owner on a scratch database): one run per purpose; Marketplace `MessageLog` rows added: 0; owner rows: 1 per send. Two-service specs live beside `apps/api/test-two-service/` (new `direct-send-5a.int.spec.ts`, `direct-send-5d.int.spec.ts`). The existing `apps/api/test/partner-lead-alerts.int.spec.ts` is **unchanged** (it tests LOCAL).

Evidence labels for the PRs: FIXTURE_TESTED for CI, MEASURED-SCRATCH for the pair. TEST evidence is a separate status; no LIVE step is requested; no MFA-gated or LAUNCH_LOCKED flag is touched; providers stay mock.

## 8. Dependencies, blockers and order

| Dependency | Needed by | State at reading | Blocks |
|---|---|---|---|
| **-4a merged on BC main and released** (contract, handlers, `sendDirect`, `isOpRemote`, `queue`) | -5a, -5d (code compile and pin) | local `claude/w955-p1202-4a`, head `85f976d`; W966 CHANGES (test-only) fixed by T1; risk-4 second family (Kimi or DeepSeek) pending per W974; **no PR** | the Marketplace pin bump; -5a and -5d cannot be opened as non-draft before it |
| **Marketplace pin bump** (`libs.lock.json` `platform.ref`, the guard in `platform-package.unit.spec.ts`) | -5a, -5d | pin `75e4728` (0.44.1); the DeepSeek shared bump (P12-28-Q) is in flight | union rule: regenerate, never hand-merge |
| **BC-1** (F-1, F-7): an explicit single target is always attempted; zero attempts is a distinct non-retryable code; export the contract and `isOpRemote` from the public barrel; optional `DirectSendClient` helper (D-1) | **site 7 flag-on** (and every site under a changed market order); the helper if D-1 is BC | not started; PROPOSAL; class A, additive minor, risk 3 | -5a may merge with the flag OFF; **site 7 must not be enabled on TEST until BC-1** |
| **BC-2** (F-3): `hashBody` for `sendDirect` excluding `issuedAt` | re-run safety of sites 2, 5, 6 | not started; PROPOSAL; fallback B in the helper | flag-on of those sites if B is not accepted |
| **BC-3** (F-6, optional): optional `requestedLocale`, `templateVersion` on `sendDirect` | -5d parity | optional; the delta is recorded instead | none |
| **-4b** (per-tier retry, non-retryable stale, scrub) | **durable behaviour beyond 254 s** for sites 1 to 8 | local `claude/w956-p1202-4b` `f7f120f` (0.49.0, flag OFF); not merged | **flag ON** for the durable sites (design: "-5a durable behaviour beyond the 4 minute default also needs -4b"). Code may merge with the flag OFF; if -4b is slow, the written fallback is "4 minute buffer, notices rely on the caller's own retry", to be accepted explicitly by the coordinator before any flag flip |
| **Scanner request** (F-8) | acceptance counts | REQUEST in section 9 | the `7/4/2` and `6/4/2` expectations |
| **-6 (HELD relay and `receiveInbound`)** | -5b only | design accepted, waits for -4b | **not a dependency of -5a or -5d**; the four conversational sites stay out of both PRs |
| **P12-08 (edge rules)** | exclusions only | local | **not a dependency** of -5a or -5d: sends travel on the signed owner port, not through an admin route (UNVERIFIED that the TEST edge passes the port path; one probe in the first TEST window) |
| -5c, -3b, -7, -8, -9 | n/a | n/a | independent of these two PRs |

PR layout (PROPOSAL): **-5a** is one PR, one commit pair per site (red tests, then swap), after one helper commit; risk 3, two distinct reviewers, M. If reviewers prefer, split the helper and the pin bump into a first PR with no site converted (flag OFF, golden tests only). **-5d** is a separate PR (risk 3, two reviewers, S) because its parity oracle (the five outcomes through the layer) is a different review. Order: -4a, pin bump, -5a and -5d in either order (they share only the helper), BC-1 before site 7 is enabled, -4b before any durable flag flip. A TEST window is a separate coordinator grant; this plan requests none.

## 9. Open decisions and requests

| # | Item | Class | Proposed default |
|---|---|---|---|
| D-1 | helper in BC (`DirectSendClient`) or Marketplace-local first | A | BC, additive minor with BC-1; Marketplace-local if BC-1 slips (recorded deviation) |
| D-2 | owner outage on `OPS_LEAD_ALERT`: permanent `FAILED` (parity) or bounded reschedule (option B) | A | A unless the coordinator answers; B is recommended because a short outage should not silently drop team alerts |
| D-3 | site 8 and the cost path: keep `await` or `void` | A | keep `await` in the first cut (parity), measure; `void` as a follow-up if the measured path delay is above the 3 s budget |
| D-4 | purpose-level LOCAL list flag | A | add it (small, default empty) |
| D-5 | `AVAILABILITY_NOTICE` with `MARKETING` ever crossing | **F** (legal wording and consent evidence) | refused when REMOTE; not decided here |
| R-1 | scanner second bucket `localFallback` for the one helper file (F-8) | A | REQUEST to the owner of `ah-c2-p12-02-sends-scan.mjs` (W952, reviewed by DeepSeek), new file or small edit with its test |
| R-2 | BC-1, BC-2 (and optional BC-3) as a small BC PR after -4a | A | REQUEST to W955 (author of -4a), or the coordinator assigns |

Founder questions expected: **0** from these two PRs (D-5 is parked and not needed to proceed).

## 10. Not claimed

This is a plan from a read of source at the pins named in section 0. Nothing was built, run against a service, deployed, merged or flagged. UNVERIFIED: that BC `claude/w955-p1202-4a` or `-4b` changed after the heads read; the exact key lengths (`DeviceToken.id`, `OpsStaffContact.sub`); the `sub` character set at the owner; that `notificationId` is stable across a layer retry; that the reminder sweeper's guard matches the proposed key; that the hub writes a default market on the log row; that the TEST edge passes the signed port path; the measured wall time of the breaker burst (ESTIMATE from the code); and every runtime behaviour in sections 3 to 5. The F-1 reading depends on the **default** messaging config (`messaging-config.ts:76`); the TEST owner's maker-checker configuration was not read. No AH-C2 criterion is MET and no relation is removed.
