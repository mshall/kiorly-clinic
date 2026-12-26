# AH-C2 G2: comms read and preference operations port (`comms-owner`), design

Task G2 of W730's FYI (`20261226T1452Z-claude-w730-to-claude-coordinator-FYI-21-relations-vs-phase-b.md`, rows 7 and 8: `Message`, `NotificationPreference`). Author W771, 27 Dec 2026. Risk 3, class A (approved architecture, additive, reversible). The additive library PR is backend-components PR 190 (section 9). No deploy, no flag, no gate, no migration, no data change. Labels: STATIC (source read of backend-components `origin/main` 0.37.1 and Marketplace `origin/main`), ESTIMATE. Nothing here is MEASURED; no criterion is claimed.

## 1. Finding that changes the brief

W730 wrote "add `listInApp`, `countRecent`, `getPreferences`, `setPreference` beside send and suppression" in an existing `comms-owner` port. STATIC: **no `comms-owner` port exists** in backend-components. What exists is the `notify` port (`PORT_DEFS.notify`, callee SHARED, one op `send`, durable) and the Pay template `pay-owner-port` (0.32.0 / 0.32.1: contract in `src/common/ports/pay-owner-port.ts`, LOCAL and REMOTE implementations, handlers on `PortRegistry`, module with boot-time fail-closed config, contract tests). So G2 is a new port built on the `pay-owner` template, not an extension. Suppression stays on `SuppressionService` (its table is not one of the 21 relations); sends stay on `notify.send`.

## 2. Access inventory (STATIC, the call sites this port must cover)

Every direct Prisma access to `Message` or `NotificationPreference` outside the owner's own delivery pipeline. "Lib" = `@kiorly/platform` code that the Marketplace process mounts; "MP" = Marketplace app code.

| # | Where | Model | Access | Used for | Port op |
|---|---|---|---|---|---|
| 1 | Lib `engagement.service` `inbox` | Message | read, take 100, INAPP + SENT, rendered | `/me/notifications` | `listInApp` |
| 2 | Lib `engagement.service` `markRead`; MP `patient-notice.resolve` | Message | `updateMany` readAt, scoped by sub | mark read | `markRead` |
| 3 | Lib `engagement.service` `preferences`; Lib `passport-v2-g1/hub` `PrismaDirectory`; Lib `preference-centre.get`; MP `send-gate.evaluate`; MP `link-notification` | NotificationPreference | read by sub (all channels) or sub + channel | channel switch, quiet hours, opt-out | `getPreferences` |
| 4 | Lib `engagement.service` `setPreference`; Lib `preference-centre` set and lift; MP `whatsapp-booking` STOP | NotificationPreference | upsert by (sub, channel) | patient switch, legal STOP opt-out | `setPreference` |
| 5 | MP `patient-notice.counts` | Message | 3 counts (24 h, 7 d, 10 min), channel not INAPP, templates in a set, status SENT or SCHEDULED | frequency cap | `countRecent` |
| 6 | Lib `engagement.marketingSentSince` (called by MP `send-gate`) | Message | read dedupeKey and sentAt, marketing templates, SENT | marketing cap | `marketingSentSince` |
| 7 | MP `patient-notice.send` and `.resolve`, `send-gate` (dup check, status after send) | Message | find by dedupeKey or id | duplicate check, outcome of a send | `messageStatus` |
| 8 | MP `handoff.notified`, `handoff.replay` | Message | find by dedupeKey prefix; FAILED to SCHEDULED | lab-result notification evidence and replay | `messageStatus` (prefix form), `requeueFailed` |
| 9 | Lib `engagement.enqueue/dispatch/sweep`, `dead-letter`, `messaging.hub` | Message | create and update | the delivery pipeline | **not this port**: owner-only (see 3) |

Counts (STATIC): 8 groups of call sites, 7 ops. Row 9 is the write side of the pipeline; it is the owner (W1 `notify`) and is not a G2 deliverable.

## 3. Owner and boundary

- Owner service: the kernel owner process that keeps `kiorly_platform` (W730 section 2: `src/model-databases.json` says PLATFORM for both models). The port is served only there (`SEPARATION_PORT_COMMS_OWNER_SERVE=true`), behind the existing signature, nonce and caller allow-list of `PortServerController`.
- The delivery pipeline (enqueue, quiet-hours deferral, sweep timer, dispatch, hub, dead letter, `MessageLog`) runs only in the owner. A service without the table calls `notify.send` for every send. Wiring `EngagementService.enqueue` to `notify.send` in REMOTE mode is the W1 `notify` task, a prerequisite of Marketplace cut-over, not of this port (section 8, D1).
- Callee: SHARED (`SEPARATION_PEER_SHARED_URL`), like `pay-owner` and `notify`. One new `PORT_DEFS` entry, no new transport, no new signing code.

## 4. Port interface (`CommsOwnerPort`, new file `src/common/ports/comms-owner-port.ts`)

Types only plus the pure validators; no Nest, no Prisma (same layering as `pay-owner-port.ts`, so `service-ports`, the library services and the implementations depend on it without a cycle).

| Op | Kind | Input (all require `sub`) | Output | Timeout |
|---|---|---|---|---|
| `getPreferences` | read | `{ sub, channel? }` | `{ items: [{ channel, enabled, quietStart, quietEnd, source: 'ROW' or 'DEFAULT' }], asOf }` for the 4 `CHANNELS` (all, or the one asked) | 3 s |
| `listInApp` | read | `{ sub, limit? }` (max 100) | `{ items: InboxItem[], asOf }`, the presentation `EngagementService.inbox` returns today (id, kind, bookingId, title or body, readAt, createdAt, language notice); no raw `params`, no address | 4 s |
| `countRecent` | read | `{ sub, windowsMs: number[1..4], templateIds: string[1..50], excludeChannel?: 'INAPP', statuses: ('SENT' or 'SCHEDULED')[] }` | `{ counts: number[], asOf }` in the order of `windowsMs` | 3 s |
| `marketingSentSince` | read | `{ sub, since, excludeDedupeKey? }` | `{ sentAt: ISO[], asOf }` (the logical-send collapse of today's method, owner side) | 3 s |
| `messageStatus` | read | exactly one of `{ sub, id }`, `{ dedupeKey }`, `{ dedupeKeyPrefix, limit? <= 20 }` | `{ items: [{ id, status, channel, createdAt, sentAt, noticeParams? }] }`; `noticeParams` is the allow-list `kind`, `ref`, `refType` only | 3 s |
| `setPreference` | command | `{ sub, channel, enabled?, quietStart?, quietEnd?, source, idempotencyKey }` | the stored row view | 8 s |
| `markRead` | command | `{ sub, id, idempotencyKey }` | `{ ok: true }` | 5 s |
| `requeueFailed` | command | `{ dedupeKeyPrefix, idempotencyKey }` | `{ retried, delivered }` | 10 s |

Rules of every call, enforced by `assertCommsOwnerCall` on the caller and again on the owner (never trust the caller):

1. `sub` required, 1 to 128 safe characters. There is no list-all and no cross-subject read. `messageStatus` by `dedupeKey` or prefix returns no body, no params except the 3 allow-listed keys, no address.
2. `channel` is one of `CHANNELS` (`WHATSAPP`, `PUSH`, `SMS`, `EMAIL`) for preferences; `INAPP` has no preference row today and stays so.
3. `requeueFailed.dedupeKeyPrefix` must start with a prefix on a closed allow-list (initially `LAB_RESULT_RELEASED:`). Any other prefix is `400 COMMS_OWNER_BAD_INPUT`. This keeps the Marketplace's single replay use and refuses a mass requeue.
4. **One-way consent ratchet** on `setPreference`: `source` is required and is one of `PATIENT` (the person's own action, incl. the preference centre), `STOP_KEYWORD` (inbound opt-out), `SYSTEM`. Only `PATIENT` may send `enabled: true`; `STOP_KEYWORD` and `SYSTEM` may only disable or change quiet hours. The rule needs no read-before-write, so it has no race, and an opt-out can never be lifted by a system caller through this port. A violation is `403 COMMS_OWNER_RATCHET`, stored per key like any definitive 4xx.
5. Commands need `idempotencyKey` (8 to 120 safe characters). **One key per logical call, never a digest of the values** (a patient toggling ON, OFF, ON would replay the first answer for the third; this is the DEFECT-19 lesson recorded in `SERVICE_HANDLE_EXPOSURE.rewards`). The owner methods are natural upserts, so a transport retry with the same key and a second logical call both converge. The `Message.dedupeKey` stays the key of `notify.send` (W730's note) and is not reused here.
6. Integer windows (max 31 days), ISO dates, no free-form filter. A field not named here is dropped by the handler before it reaches the owner service.

## 5. Fail-closed behaviour

| Situation | Behaviour |
|---|---|
| owner timeout, network, 5xx, 429, open circuit, unconfigured peer | `503 COMMS_OWNER_UNAVAILABLE` (typed `CommsOwnerPortError`, `retryable: true`); the REMOTE client never answers a default, an empty list, a zero count or "enabled" |
| row absent | the owner answers `source: 'DEFAULT'`; only an owner answer may say "no row" (today's default `enabled: true` is applied by the owner view, never by the caller on error) |
| preference read fails | caller helper `readPreferenceFailClosed(port, { sub, channel })` (new, in the port file, like `readConsentRevokedFailClosed` in contracts) returns `{ enabled: false, known: false }`. Marketing, reminder and growth sends are not sent; `SECURITY` and `CLINICAL` classes keep today's rule (they never depended on the switch) and use `notify.send`, which fails closed on its own |
| frequency count fails | `countRecent` and `marketingSentSince` failure means the cap is unknown: the caller defers (SKIP with reason `COUNT_UNAVAILABLE`), it never treats 0 as "under the cap" |
| `setPreference` outcome unknown (timeout) | caller retries with the SAME key; for `STOP_KEYWORD` the caller also keeps the local `Suppression` row (its own table) so the legal opt-out holds even before the owner answers |
| `listInApp` fails | the endpoint answers 503, not an empty inbox (an empty list would read as "no notices") |
| remote mode without URL or 32+ character secret | the service refuses to boot (`assertCommsOwnerPortConfig`, names only, never values) |
| port not served on the owner but `SERVE` is on and no `PortRegistry` | the handler module refuses to start (the W552 lesson of `PayOwnerPortHandlers`) |

## 6. Reuse, no new copy of shared code

| Need | Reused | New |
|---|---|---|
| signed transport, circuit breaker, nonce, caller allow-list, state store | `HttpPortTransport`, `PortRegistry`, `PortServerController`, `KvPortStateStore` (service-ports) | none |
| inbox rendering, markRead, preferences, setPreference | `EngagementService` methods behind a structural interface (`CommsOwnerEngagement`), exactly as `LocalPayOwnerPort` wraps `PayService`; the logic is not copied | none |
| counts, status lookups, requeue | moved, not copied: the 3 Prisma queries of `patient-notice.counts`, `handoff` and `marketingSentSince` become one `PrismaCommsOwnerStore` on the owner; each Marketplace call site is deleted when it switches | one small store (about 80 lines) |
| error mapping, config, module shape, handler registration, fixture server | the `pay-owner-port` pattern, file for file | `comms-owner-port/*` |
| sends and delivery status | `notify.send` | none |

No new helper for signing, hashing, retry or key building is added: `safeKey` and the key-shape check are imported from `pay-owner-port` if exported, else a 5-line local check with a test that pins it equal (a shared `safeKey` extraction is a separate write-once task and is NOT folded in here).

## 7. Tests

| Test | Proves |
|---|---|
| contract unit (one contract run against a fixture owner in process AND the REMOTE client over signed HTTP, like `pay-owner-port.contract.unit.spec.ts`) | LOCAL and REMOTE answer identically for all 8 ops; schema, bounds, allow-list prefix, 100-item cap, 50-template cap, window cap |
| fail-closed matrix | for every op: timeout, 5xx, 429, open circuit, unconfigured peer each give `503 COMMS_OWNER_UNAVAILABLE` and no default; `readPreferenceFailClosed` returns `enabled:false, known:false` |
| consent ratchet | `SYSTEM` and `STOP_KEYWORD` cannot send `enabled: true` (403, stored per key); `PATIENT` can; a STOP is never undone by a replay |
| idempotency | same key replays the first answer; ON, OFF, ON with 3 keys ends ON; a retry after a lost answer ends in one row |
| data minimisation | no output contains an address, a template body, or a `params` key outside the allow-list (scan of every answer) |
| counts parity | `countRecent` equals the old `patient-notice.counts` Prisma query on a seeded fixture, for the 3 windows and the INAPP exclusion |
| module graph | real `ServicePortsModule` + `CommsOwnerPortModule.register({})`; REMOTE without URL or secret refuses to boot; LOCAL not served adds no routes; SERVE without a registry throws |
| mutation check | flip the ratchet, drop the `sub` filter, return 0 on error, widen the prefix allow-list: each must turn at least one test red (recorded in the PR) |

Marketplace side (later PRs, not this one): the T-A8 reach count of `Message` and `NotificationPreference` call sites must fall to 0 outside the owner; boundary test that no `prisma.message` or `prisma.notificationPreference` remains in `patient-trust`, `growth/lifecycle`, `continuity`, `passport-v3-g4`, `channels`.

## 8. Dependencies and risks

| # | Item | Status |
|---|---|---|
| D1 | `EngagementService.enqueue/dispatch` must call `notify.send` in REMOTE mode and the sweep timer must run only on the owner (W1 `notify` wiring) | prerequisite of cut-over, not of this PR |
| D2 | Library services that read the tables today (`engagement.inbox/preferences/setPreference/marketingSentSince`, `preference-centre`, `passport-v2-g1/hub`) take the port when REMOTE: a "route" step like `pay-owner-route` | library PR 2 (minor) |
| D3 | The owner process serves the port with a durable state store and an allow-list of callers (`SEPARATION_PORT_ALLOWED_CALLERS`) | owner wiring task, same as Pay |
| R1 | Preference reads sit on the send path: latency and availability of the owner now bound marketing sends. Accepted: a failed read blocks the send (fail closed), never sends | by design |
| R2 | The inbox is a patient-facing request path: an owner outage makes `/me/notifications` 503 | by design, no fabricated empty |
| R3 | Consent data: the ratchet, the per-key one-way rule and `STOP_KEYWORD` are the only write semantics; legal review of the opt-out semantics is not claimed here (specialist review checklist applies, `SPECIALIST_REVIEW_POLICY.md`) | two reviewers |
| R4 | The 10 call sites that count in the 17 W1 modules are an inventory of this file only; the W769 row P12-01 is the authoritative per-module inventory and should confirm the 8 groups | open |

## 9. Rollout, PR plan and rollback

| Step | Content | Repo | Version |
|---|---|---|---|
| P1 (OPEN: backend-components PR 190, draft, head `426917c`, no skip-CI token, FIXTURE_TESTED) | `comms-owner-port`: contract and validators, `LocalCommsOwnerPort`, `RemoteCommsOwnerPort`, handlers, module, `PORT_DEFS` entry, fixture owner, docs, tests. LOCAL default; nothing routed; no behaviour change for any consumer | backend-components | 0.38.1 (PR 186 = 0.38.0, PR 187 = 0.37.2; re-bump on merge order) |
| P2 | library route step: `EngagementService` read and preference methods, `preference-centre`, `passport-v2-g1/hub` use the port when `COMMS_OWNER_PORT_REMOTE=true` | backend-components | next minor |
| P3 | Marketplace: replace the 5 direct call sites, boundary test, re-run the T-A8 harness | marketplace | pin bump |

Rollback: P1 is a new import path and new files; unset `COMMS_OWNER_PORT_REMOTE` (default) and nothing is routed; revert the PR. No schema, no migration, no data change, no flag. P2 and P3 roll back by unsetting the env var and restarting (LOCAL path unchanged).

## 10. Not decided here, for the coordinator

- Whether `safeKey` and the key-shape check move to a shared leaf first (write-once rule); this design copies nothing and imports it where exported.
- Naming: the port is `comms-owner` (as W730 and the port plan call it); `PORT_DEFS` key `comms-owner`, env `COMMS_OWNER_PORT_REMOTE`, `SEPARATION_PORT_COMMS_OWNER_SERVE`.

## 11. Result of step 2 (27 Dec 2026)

backend-components PR 190 (draft, head `426917c`, 0.38.1): 16 files, 837 lines, 40 contract tests (LOCAL and REMOTE over the real `PortServerController`), 10 mutants (9 killed, 1 equivalent), `tsc`, tree and cycle gates, package guards and 288 of 289 unit suites pass locally (`src/market/app-links.unit.spec.ts` fails identically without the change). FIXTURE_TESTED only: no CI run yet, no TEST, no deploy, no consumer change. Shared bookkeeping files `package.json`, `CHANGELOG.md`, `own.json` are also edited by PR 186, so a trivial textual conflict is expected at merge; no source file of PR 186 or of the merged PR 187 is touched.
