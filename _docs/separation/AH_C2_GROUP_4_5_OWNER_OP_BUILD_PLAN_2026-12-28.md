# AH-C2 probe groups 4 and 5: owner-op build plan (`PayWebhookInbox`, `PspSetting`, `MarketplaceCommissionRule`)

- **Task:** queue row Q-010 (`_docs/agent-queue/WORK_QUEUE.md`), prep step. Kimi's item 6 owner-op build for probe groups 4 and 5 waits on the design drafts bc 234 and bc 235; this note prepares the design synthesis so the build starts the moment the design is approved.
- **Author:** claude (Q-010 claim `9df8dcfd3`). **Docs only. No code, migration, flag, workflow, pin, route-map or deployment change.** Build stays with kimi after the gates in section 9.
- **Four statuses:** implementation `NOT_IMPLEMENTED` (plan only) | tested `UNVERIFIED` for all proposed code (section 6 is a list; no test written or run) | merged `NO` | deployed `NO`, activation `NOT_ACTIVE`.
- **Refs read (`CODE-READ` unless marked):**
  - Marketplace (MP) `origin/main` `219dc6e066f7ae2b23d75a79e2bf87f3a090361b`, read-only detached worktree; `libs.lock.json` platform pin `2fc7f0d9d1aeabeb0ebb85240e4e9a44a4d180a6` (`0.79.0`). The vendored platform source is not committed in MP, so platform lines come from BC.
  - Backend-components (BC) `origin/main` `4fd0d072c0e074717208fa806d3f61ae9c19aa25` (`0.82.0`, PR 233 merged). `git diff --stat 2fc7f0d9 4fd0d072` on the five files cited in sections 2 to 4 is empty, so every BC line number below is identical at the MP pin (`MEASURED`).
  - BC drafts bc 234 `3262ce54493282a8c9e6d83258bf254df2976331` (rev 3) and bc 235 `738781e50ba4e7bd8d63ca2b039528d107a227f3` (rev 2), both DRAFT and intentionally red.
  - Clinic mailbox: Kimi item-3 report `20261227T2234Z`, coordinator ruling `20261228T1100Z`, DeepSeek reviews of bc 235 (`20261227T2318Z`, CHANGES_REQUESTED) and bc 234 (`20261227T2322Z`, `20261227T2355Z`, `20261228T0004Z` APPROVE at rev 3).
  - Worktrees used for the reads were removed at the end of the task.

## 1. Decision summary (one screen)

| Question | Answer |
|---|---|
| Who owns the three tables after the split? | The PLATFORM owner (single Pay owner). All three are `"PLATFORM"` in BC `src/model-databases.json` and MP `apps/api/boundaries/generated/model-databases.json:362,421,240`; MP `table-database-map.json:1918,2213,1308` says `zone: SHARED`, `basis: "inferred"` (no declared decision). Code lives in BC (`PayModule`, `CommissionsModule`), so the repo that owns the op is `mshall/kiorly-backend-components`. `MarketplaceCommissionRule` is NOT in `payLedger.models` (`data-split.json:557-576`); the other two are, and the Pay tables physically move LAST (`data-split.json:558`, section `payLedger` at `:557`). |
| Is there an op to reuse today? | No for these relations (CODE-READ, agrees with bc 235 section 1 and DeepSeek). `payReads` (merged, 0.82.0) is a handle with `zone: 'PROVIDER'` in `owner-port-catalogue.ts` and `OwnerPortName` has only provider and marketplace handles (`port-contract.ts:10`), so a PLATFORM-zone handle would be a new mechanism anyway. The reusable parts are the `comms-owner` composition (`callee: 'SHARED'`, `PORT_DEFS` entry, LOCAL/REMOTE module, serve guard with a mandatory caller list: `comms-owner-port.module.ts`) and the `owner-read-platform` read model used by bc 234. |
| Recommended build | Keep the bc 235 direction: ONE narrow `pay-admin-owner` port, 4 ops (`payWebhookInboxList`, `payWebhookInboxDrain`, `pspSettingsView`, `marketplaceCommissionRules`), REMOTE-only client, never a local fallback. This plan adds 4 deltas (section 3.3) and a residual list (section 5) found by reading the call sites; none changes the direction. |
| What flips for the probes | The 4 probes stop reading non-owned tables (expected missing relations 20 to 17, occurrences `PayWebhookInbox` 4 to 0, `PspSetting` 2 to 0, `MarketplaceCommissionRule` 2 to 0, all `MEASURED` baselines from Kimi's item-3 report, targets are `PROPOSAL`). In the scratch run they become typed 503 degrade answers (degraded-ok), not 200; a 200 needs a serving owner (section 8). |
| Dependency | Hard dependency: design APPROVE of bc 235 (DeepSeek rev-2 delta verdict is still outstanding: REQUEST `20261227T2346Z`, no answer in the mailbox at Clinic `2340cb715`). bc 234 (dashboard read, `src/ops`) is technically independent; only shared files and version numbers order the two (section 7). |
| Open for the coordinator | D-1 to D-5 in section 10. |

## 2. Per-table analysis

Legend: R read, W write. "Reach" is how the site is reached on the Marketplace business role today. All BC paths are `src/...` in `mshall/kiorly-backend-components`; all MP paths are `apps/api/...` unless stated.

### 2.1 `PayWebhookInbox` (owner: PLATFORM Pay owner; BC `PayWebhookInboxService`)

| # | Site | R/W | Reach | In bc 235 op? |
|---|---|---|---|---|
| 1 | `pay/pay-webhook-inbox.service.ts:46` `create` (inside `accept`, `:42`) | W | PSP webhook ingress: `onModuleInit` (`:37`) installs `accept` as `pay.webhookInbox` hook when `KX_PAY_WEBHOOK_INBOX=true` (`:15`) | NO (ingress; bc 235 section 3.3 flags it out of scope) |
| 2 | `:59` `updateMany` claim, `:60` `findUniqueOrThrow`, `:65` and `:71` `update` (inside `processRow`, `:57`) | W, R | `accept` (`:52`), `drain` (`:85`), `replay` (`:99`) | only through `drain` at the owner |
| 3 | `:82` `updateMany` stale-PROCESSING reset, `:83` `findMany` due rows (inside `drain`, `:81`) | W, R | route `POST admin/payments/webhook-inbox/drain` (`pay-ops.controller.ts:117-118`); 30 s timer (`:38`, `jobsEnabled`) | YES `payWebhookInboxDrain` |
| 4 | `:92` `findUnique`, `:96` `update` in `$transaction` (inside `replay`, `:90`) | R, W | route `POST admin/payments/webhook-inbox/:id/replay` (`pay-ops.controller.ts:113-114`, written reason, audited) | NO |
| 5 | `:104` `findMany` (inside `list`, `:103`, 16 metadata columns, `take` clamp 1 to 500, default 100) | R | route `GET admin/payments/webhook-inbox` (`pay-ops.controller.ts:109-110`) | YES `payWebhookInboxList` |
| 6 | `:109` `groupBy` (inside `counts`, `:108`) | R | `PayMetricsService` (`pay-metrics.service.ts:18`), routes `metrics` and `metrics.prom` (`pay-ops.controller.ts:130-131`) | NO |

MP-side artifacts: `prisma/schema.prisma:973` (model), migration `prisma/migrations/20270506092000_pay_webhook_inbox/migration.sql:2`, backfill `20271231110000_psp_kiorly_pay_backfill`, `test/pay-webhook-inbox.int.spec.ts:21-99` and `test/g01-s14-prohibitions.int.spec.ts:128` (direct `payWebhookInbox` reads, local-DB fixtures), `test-two-service/pay-failure-injection.int.spec.ts:14,22` (`KX_PAY_WEBHOOK_INBOX=true`, reads the owner DB through `providerPrisma()`), `tools/pay-inventory/pay-ledger-reach-baseline.json:1996-2076` (11 sites, 5 R, 6 W, 1 file), probes `scripts/ah-c2/boot-on-owned-only-db.mjs:122` (drain) and `:126` (list), OpenAPI `openapi/kiorly-api.v1.openapi.json:3077,3112,3154`. MP `src` has 0 direct call sites; the code reaches MP only through `PayModule` (`app.module.ts:59`, mounted in the imports array at `:112`).

### 2.2 `PspSetting` (owner: PLATFORM Pay owner; BC `PspConfigService`)

| # | Site | R/W | Reach | In bc 235 op? |
|---|---|---|---|---|
| 1 | `pay/psp-config.service.ts:26` `findMany` in `rows()` (`:24`, 15 s cache `:10`) | R | `settingsFor` (`:32`), `all` (`:36`), `choose` (`:43`), `candidates` (`:62`), `view` (`:76`) | `view` only |
| 2 | `:87` `findUnique`, `:88` `findMany`, `:93` `upsert` (in `update`, `:82`) | R, R, W | route `PUT admin/payments/settings/:psp` (`pay-ops.controller.ts:58-59`) | NO |

Callers of site 1 that are not the probed route (all local today): `pay.service.ts:144` (`choose`), `:157` (`candidates`), `:372` (`settingsFor`), `pay-unified.service.ts:167`, `pay-reconcile.service.ts:37,70,151`, `pay-connection.service.ts:111`, `commissions/commission-config.service.ts:81`. These run in the payment path and the reconcile and connection-check jobs. bc 235 section 3.7 correctly touches only `view` and pins "`rows()`/`settingsFor`/`choose`/`candidates` untouched". The consequence (section 5): after bc 235 the Marketplace business role still holds a local `PspSetting` read in the payment path; that is acceptable only while those paths are routed to the owner by `PAY_OWNER_PORT_REMOTE` (11 `ROUTED_METHODS`, Kimi item 3 section 3). UNVERIFIED for `pay-reconcile`, `pay-connection` and `commission-config`.

MP-side artifacts: `prisma/schema.prisma:864`, `test/psp-kiorly-pay-backfill.int.spec.ts:54-69` (raw SQL), `pay-ledger-reach-baseline.json:2876-2900` (4 sites), probe `probe-set.json:497-504` (`admin-payments-settings`, `auth: ops_admin`, `wave: W4`), `test/ops-role-matrix.int.spec.ts:13`, OpenAPI `:2648,2683`.

### 2.3 `MarketplaceCommissionRule` (owner: PLATFORM; BC `MarketplaceCommissionService`; ownership caveat in 2.4)

| # | Site | R/W | Reach | In bc 235 op? |
|---|---|---|---|---|
| 1 | `commissions/marketplace-commission.service.ts:59` `findMany` (`list`, `:58`, `take` 500, ordered `ruleKey asc, version desc`) | R | route `GET admin/commissions/marketplace` (`marketplace-commission.controller.ts:55-61`; roles `readMarketplace`, `read` or `proposeMarketplace`) | YES `marketplaceCommissionRules` |
| 2 | `:139`, `:142` `findFirst`, `:145` `update`, `:168` `create` (`upsertDraft`, `:100`) | R, W | route `POST .../drafts` (`:63-66`) | NO |
| 3 | `:195`, `:204` `findUnique`, `findUniqueOrThrow`, `:201` `updateMany` (`submit`, `:194`) | R, W | route `POST .../:id/submit` (`:68-71`) | NO |
| 4 | `:209`, `:234` reads, `:217` and `:222` `updateMany` in `$transaction` (`decide`, `:208`; maker-checker, `@StepUp`) | R, W | route `POST .../:id/decide` (`:73-76`) | NO |
| 5 | `:247`, `:257` reads, `:251` `updateMany` (`withdraw`, `:246`) | R, W | route `POST .../:id/withdraw` (`:78-81`) | NO |
| 6 | `:278` `findMany` ACTIVE rules (`preview`, `:261`; also called by `postEvent`, `:336`) | R | route `POST .../preview` (`:83-88`) | NO |
| 7 | `commissions/marketplace-commission-seed.ts:28` `findFirst`, `:37` `create` (`installMarketplaceCommissionDrafts`, `:21`) | R, W | MP `prisma/seed.ts:11,63-64` (seed job, `MARKETPLACE_COMMISSION_SEED`) | NO |

`postEvent` (`:298-382`) writes the different table `MarketplaceCommissionAccrual` and has 0 non-spec callers in BC and in MP `apps` (only `test/ws-c-data.int.spec.ts:152-180`); it is out of scope and listed so nobody sizes it by mistake.

MP-side artifacts: `prisma/schema.prisma:4473`, migration `20270520090000_marketplace_commission_rules/migration.sql:4`, `20271231170000_booking_source_kiorly` (raw writes), `test/booking-source-backfill.int.spec.ts:15-32` (raw SQL), `prisma/split/baseline/platform.drift-allowlist.json:248,254`, probe `probe-set.json:488` (`admin-commissions-marketplace`), `test/ops-role-matrix.int.spec.ts:15`, OpenAPI `:35524-35691`. Mounted in MP through `CommissionsModule` (`app.module.ts:75`, `:112`).

### 2.4 Ownership facts and the one caveat

- `PayWebhookInbox` and `PspSetting` are in `payLedger.models` (`data-split.json:570,574`, `table-database-map.json:50,56`), so any P12-16 pay-ledger addendum covers them. `MarketplaceCommissionRule` is not (`table-database-map.json:1308`, `basis: inferred`, `ownership-registry.json` `entries[12]` `commissions`, `zone: SHARED`, `SHARED_KERNEL`, `data.databases: ["PLATFORM"]`). The name suggests Marketplace ownership; the registries say PLATFORM. This plan follows the registries and does not decide otherwise (D-4). A declared decision would be a separate data-split task.
- Where the owner process runs is UNVERIFIED: the 25 Dec answer (`20261225T2100Z`) says the Pay owner is the `platform-api` container with `KIORLY_SERVICE_ROLE=marketplace`, while the P12-16 inventory section 3.3 leaves "where the Pay admin controllers are served" OPEN and depends on the T3 routing read (UNVERIFIED). The build needs that answer for the owner composition (section 7, step 6) but not for the library PR.

## 3. Owner-op signature proposal

### 3.1 Pattern choice

| Pattern | Used here? | Why |
|---|---|---|
| `comms-owner` (own `PORT_DEFS` entry, `callee: 'SHARED'`, LOCAL/REMOTE module, serve guard) | YES, structure | closest merged precedent for "tables the caller's database will not hold" (`port-definitions.ts:55-66`, `comms-owner-port.module.ts`) |
| `payReads` on `SVC` catalogue (merged 0.82.0) | NO | provider-owned handle, no PLATFORM handle exists (`owner-port-catalogue.ts`, `port-contract.ts:10`) |
| `owner-read-platform` + `zoneRead` (identity tables) | NO | per-model allow-list of generic reads; admin job `drain` and Prisma-shaped list projections do not fit; bc 234 uses it for dashboards because those are plain counts |
| `pay-owner` (money intent commands) | NO | 9 intent ops, tenant scoped; DeepSeek confirmed none of the 4 routes call it (Kimi item 3 section 3) |
| Edge routing / S5 slot (Option 1 of inventory section 3.3) | NOT NOW | decided by the coordinator order `20261228T1100Z` (item 6: "owner-served reads, not a flag", route calls the owner port); kept as D-1 |

### 3.2 Signatures (from bc 235 rev 2, restated; `PROPOSAL`)

```
PORT_DEFS['pay-admin-owner']   // callee SHARED; literal ops object; PortName union gains 'pay-admin-owner'
  payWebhookInboxList        { mutating:false, timeoutMs:4000 }
  payWebhookInboxDrain       { mutating:true,  timeoutMs:15000 }   // no `durable`
  pspSettingsView            { mutating:false, timeoutMs:4000 }
  marketplaceCommissionRules { mutating:false, timeoutMs:4000 }

payWebhookInboxList(input?: { state?: 'RECEIVED'|'PROCESSING'|'PROCESSED'|'IGNORED'|'FAILED'|'DEAD'; take?: number /*1..500*/ })
   -> Array<16-key metadata row, timestamps ISO strings>   // never eventEnc / rawEnc / payload
payWebhookInboxDrain(input?: { limit?: number /*1..200, default 50*/ }, idempotencyKey?: string)
   -> { processed: number; failed: number; dead: number }   // key generated per logical call when omitted
pspSettingsView(input?: { market?: string /*^[A-Za-z]{2}$, uppercased, default 'EG'*/ })
   -> Array<{ psp: string; settings: object; problems: string[] }>
marketplaceCommissionRules(input?: { market?: string /*verbatim, 1..64, default 'EG'*/ })
   -> { market: string; editorPath: string; note: string; rules: Rule[] /* each with history[] */ }
```

Flags: `SEPARATION_PORT_PAY_ADMIN_OWNER_REMOTE` (caller) and `SEPARATION_PORT_PAY_ADMIN_OWNER_SERVE` (owner), strict parser, REMOTE and SERVE mutually exclusive, `SEPARATION_PORT_ALLOWED_CALLERS` mandatory when serving, caller seam `@Optional() PAY_ADMIN_OWNER_CLIENT` (`@Global()` module registered in MP `serviceExtras`, `service-bootstrap.ts:89-91`), local Prisma body untouched. Existing ports use dedicated `COMMS_OWNER_PORT_REMOTE` and `PAY_OWNER_PORT_REMOTE` names with an `assert...Config` that requires `SEPARATION_PEER_SHARED_URL` and the pair secret; bc 235 chose the generic `SEPARATION_PORT_<NAME>_REMOTE|_SERVE` names. Both work with the harness opt-in; the difference is recorded as D-2, not a blocker.

### 3.3 Deltas this plan adds to bc 235 rev 2 (each is a test or note change, not a direction change)

| Δ | Gap found | Evidence | Required change |
|---|---|---|---|
| Δ1 | Client errors are plain `Error` subclasses with `status`/`code`. A plain error that reaches the route is not an `HttpException`: `AllExceptionsFilter` answers 500 `INTERNAL_ERROR` (`common/errors.ts:38-60`), so "fail closed 503 typed" would surface as 500. This is the same defect DeepSeek found as N1 on bc 234 and bc 234 rev 3 fixed in wording only. bc 235 rev 2 section 3.7 says errors "propagate as typed 503/400" and the rev-2 spec has no `ApiError` or HTTP-level test (`grep` of the spec: 0 hits). | `errors.ts:3-14` (`ApiError`, `unavailable`), `owner-port-clients.ts:19-30` | The seam converts to `ApiError(status, code, msg, extra)` (the existing `unavailable(...)` helper) and tests at HTTP level (T-17). |
| Δ2 | 503 body must carry `port`, `reason`, `retryable` | existing precedent `ownerPortHttpError` builds `{ code, port, reason }` (`owner-port-clients.ts:23`); the probe's degraded-ok matcher compares `code`, `port`, `reason`, `retryable` (`boot-on-owned-only-db.mjs:175-183`) | `ApiError(503, 'PAY_ADMIN_OWNER_UNAVAILABLE', msg, { port: 'pay-admin-owner', reason, retryable: true })`; keep the bc 235 code name. |
| Δ3 | The seam is the only protection for 5 more mutating routes and 3 more read paths that stay local (section 5) | sites in 2.1 to 2.3 marked NO | Add pin tests that the residual methods are untouched while the flag is on (T-20, T-21) so nobody assumes more moved. |
| Δ4 | bc 235 rev 2 has 13 red tests, all on the pure leaf and the client. Nothing exercises the Nest seam, the timer gate, the `@Global()` visibility, the owner boundary over `PortServerController`, or default-OFF parity. | spec list: `pay-admin-owner-ops.unit.spec.ts:54-265` | Section 6 T-14 to T-29, written red first in the implementation PR. |

### 3.4 Choices NOT to repeat (rejected or corrected in review; checked against this plan)

| Source | Rejected or corrected choice | Where this plan stands |
|---|---|---|
| DeepSeek bc 235 B1 | no key source for `drain`, 30 s timer would drive owner drains from the Marketplace | keep rev-2 fix (client nonce key per logical call, timer gated off in REMOTE) and test it (T-19, T-25) |
| bc 235 B2/B3 | no REMOTE+SERVE guard, optional serve allow-list | boot guard kept (T-04), plus owner boundary test over the real server (T-24) |
| bc 235 B4 | undefined `PortError` to 503 mapping | keep the pure mapper; Δ1 adds the HTTP-level half |
| bc 235 B5 | "strict flag" claim not true of `isPortRemote` (`port-config.ts:29-54`) | keep the strict `payAdminOwnerRemoteMode`; the doc must not call `isPortRemote` strict |
| bc 235 B6 | missing `PortName`, export, `@Global()` binding | keep; T-22, T-23 |
| bc 235 B7/B8 | list not 16 keys, result projection, market parity | keep; T-26, T-27 |
| bc 234 B1/B2 | an unconverted site, equality instead of `startsWith` | applied here as: every site is enumerated (section 2) and every unconverted one is named as residual (section 5) |
| bc 234 B4 | raw `Date` through `wire()` | not applicable (bc 235 returns ISO strings); T-26 pins JSON round trip |
| Kimi item 3 | sizing group 4 against `InboundEventInbox` | measured 0 on `7d37e0f9`; not used; the 3 tables are the whole scope |
| Kimi item 3 | `PAY_OWNER_PORT_REMOTE` as the answer for groups 4/5 | measured 0 change; this plan needs the new port |
| Coordinator `20261228T1100Z` | a flag instead of owner-served reads | not used; the flag only selects local or owner, with no local fallback when remote |

## 4. Fail-closed behaviour (all `PROPOSAL`, each has a T-number)

| Situation | Result |
|---|---|
| remote flag unset or `false` (default) | existing local Prisma body, byte for byte; 0 client calls (T-14, T-28) |
| flag value is not `true`/`false`/empty | boot refusal; at request time 503 `PAY_ADMIN_OWNER_UNAVAILABLE`, never local (T-03) |
| flag `true`, client module not mounted (mis-wiring) | 503, never local (T-22) |
| flag `true`, owner unreachable, timeout, circuit open, 5xx, 429 | `ApiError` 503 `PAY_ADMIN_OWNER_UNAVAILABLE` with `port`, `reason`, `retryable: true`; local Prisma 0 calls; no stale cache served (T-16, T-17) |
| owner refuses with its own 400 `PAY_ADMIN_OWNER_BAD_INPUT` | 400 passes through; 0 retries (T-18) |
| any other owner or transport status (401, 403, 404, 409, 501) | 503 (T-18, T-24) |
| invalid caller input | 400 with 0 remote calls and 0 local DB calls (T-05, T-15) |
| owner result malformed or has extra keys | 503, extra keys stripped before any success (T-26) |
| `drain` outcome unknown (timeout, in flight) | 503; never reported as "0 drained"; retry with the same key replays (T-25) |
| owner process: REMOTE and SERVE both true, SERVE without a caller list | boot throws (T-04) |
| owner handler throws a non-typed error | `PortError(503)`, never a 500 with message (T-24) |

## 5. Residual local paths after bc 235 (not probed; explicit so none is assumed moved)

| Residual | Tables | Why it matters | Proposed handling |
|---|---|---|---|
| `replay` route, `counts` (metrics routes) | `PayWebhookInbox` | still local reads and writes on the Marketplace role; 42P01 on an owned-only DB if exercised | follow-up additive ops `payWebhookInboxReplay` (mutating, written reason, audit at owner) and `payWebhookInboxCounts` (D-3) |
| `PUT settings/:psp` | `PspSetting` | write plus audit, would 500 on an owned-only DB | follow-up op `pspSettingsUpdate` (mutating, StepUp stays at the Marketplace edge, audit at owner) |
| `settingsFor`, `choose`, `candidates`, `all` callers (2.2) | `PspSetting` | payment path and jobs read local rows | covered only while the money paths run at the owner via `PAY_OWNER_PORT_REMOTE`; UNVERIFIED for reconcile, connection check, commission config |
| 5 commission write and preview routes, seed | `MarketplaceCommissionRule` | maker-checker writes (`decide` is `@StepUp`) | follow-up ops or the owner-runtime split; BC already exports `CommissionsOwnerRuntimeModule` (mounts `MarketplaceCommissionController`) and `CommissionPolicyGovernanceModule` (policy routes only), per Kimi item 3 section 4 |
| ingress `accept` | `PayWebhookInbox` | PSP webhook writes local rows when `KX_PAY_WEBHOOK_INBOX=true` | separate ingress slice; check the TEST value first (UNVERIFIED, bc 235 section 3.3) |

The residual rows are why D-1 matters: if the coordinator chooses the S5 or edge option (inventory section 3.3 Option 1) for the whole Pay admin surface, the residuals disappear and the 4 ops become dead code behind a default-OFF flag.

## 6. Red-first test list (T-numbered)

Written as the FIRST commit of each implementation PR (red on the pinned base, evidence recorded), then the code. T-01 to T-13 already exist in bc 235 rev 2 (`src/ops/pay-admin-owner-ops.unit.spec.ts`) and are carried over unchanged; T-14 and later are new.

| T | PR | Test (pin) |
|---|---|---|
| T-01 | A | `PORT_DEFS['pay-admin-owner']`: name, `callee: 'SHARED'`, exact 4 ops, `mutating`, timeouts 4000/15000/4000/4000, `durable` undefined (spec `:55`) |
| T-02 | A | exports and error codes incl. `NOT_LOCAL` (`:70`) |
| T-03 | A | strict `payAdminOwnerRemoteMode`; `'yes'`, `'1'`, `'ture'` throw; unset delegates to `isPortRemote` (`:77`) |
| T-04 | A | boot env: REMOTE+SERVE refused, SERVE needs non-empty caller list, strict `_SERVE` (`:91`) |
| T-05 | A | input validators, closed key sets (`:105`) |
| T-06 | A | market parity: PSP uppercases 2 letters; commission market verbatim (`:122`) |
| T-07 | A | drain key validator and nonce (`:137`) |
| T-08 | A | list result exactly 16 keys, ISO timestamps, secrets stripped (`:150`) |
| T-09 | A | drain, PSP, rules result validators (`:161`) |
| T-10 | A | pure owner handler: REMOTE refused with 0 local calls, input and key checks (`:184`) |
| T-11 | A | REMOTE-only client: 4 ops, key generation, bad key 400 with 0 remote calls (`:217`) |
| T-12 | A | error mapper: only own 400 passes, all else 503 (`:244`) |
| T-13 | A | missing remote or `{ queued: true }` answer is 503 (`:265`) |
| T-14 | A | seam default OFF: `PayWebhookInboxService.list/drain`, `PspConfigService.view`, `MarketplaceCommissionService.list` run the local body with the client present and 0 client calls; existing `pay-webhook-inbox.int.spec.ts` stays unchanged and green |
| T-15 | A | seam REMOTE: normalized input reaches the client, local `prisma.payWebhookInbox/pspSetting/marketplaceCommissionRule` 0 calls, invalid input 400 with 0 calls of either kind |
| T-16 | A | seam owner down: `instanceof ApiError`, status 503, body `code`, `port`, `reason`, `retryable: true`, 0 local DB calls, no `rows()` cache read |
| T-17 | A | HTTP level through a Nest app and `AllExceptionsFilter`: `GET webhook-inbox`, `GET settings`, `GET commissions/marketplace` answer 503 (not 500 `INTERNAL_ERROR`) when the owner is down (Δ1) |
| T-18 | A | owner 400 `PAY_ADMIN_OWNER_BAD_INPUT` reaches the HTTP caller as 400; 401/403/404/409/501 and timeouts as 503 |
| T-19 | A | timer: with REMOTE on no interval is registered and a tick makes 0 remote drains (fake timers); with REMOTE off the 30 s interval is registered as today |
| T-20 | A | scope pin: with REMOTE on, `settingsFor`, `choose`, `candidates`, `all` and `update` still use local rows and `rows()` cache |
| T-21 | A | scope pin: `upsertDraft`, `submit`, `decide`, `withdraw`, `preview` and `postEvent` still run locally with the flag on |
| T-22 | A | DI: `@Global()` module makes `PAY_ADMIN_OWNER_CLIENT` visible inside `PayModule` and `CommissionsModule`; token absent plus flag `true` is 503, never local |
| T-23 | A | module graph and packaging: no cycle, the entry imports no Pay or Prisma module, `package.json` `exports` has `./pay-admin-owner-port`, tree-gate, package-guards, cycle-gate pass |
| T-24 | A | owner boundary over a real `PortServerController` and `HttpPortTransport` on loopback: signed allowed caller works; bad signature 401; caller not listed 403 (client sees 503); typed errors keep their code; a non-typed throw is 503 |
| T-25 | A | drain idempotency: same key twice runs `drain` once and replays counts; two keys run two drains; two concurrent drains process each row once (claim `updateMany`, `:59`) |
| T-26 | A | wire parity: remote JSON equals the local method output after JSON serialisation for list (16 keys), settings, rules; no `eventEnc`, `rawEnc`, `payload` |
| T-27 | A | local versus owner parity matrix over fixtures: rules in DRAFT, PENDING, ACTIVE, SUPERSEDED with versions, ordering `ruleKey asc, version desc`, 500 cap; PSP rows by market, `problems` text |
| T-28 | A | default-OFF boot parity: the Marketplace-role provider graph is identical with no flag set (only the new optional parameter differs) |
| T-29 | A | no secret-like key in any result (`/secret\|token\|apikey\|password\|hmac/i`, the rule `PspConfigService.update` already applies at `:85`) |
| T-31 | B (MP) | `serviceExtras` builds the client module for role `marketplace` only, like `marketplacePayOwnerPortOptions` (`service-bootstrap.ts:78-91`); default env unchanged |
| T-32 | B (MP) | boot with `SEPARATION_PORT_PAY_ADMIN_OWNER_REMOTE=true` boots REMOTE with peer URL and secret; missing either refuses to boot (style of the merged T-B3 spec) |
| T-33 | B (MP) | `platform-package.unit.spec.ts` pinned version and `libs.lock.json` agree |
| T-34 | B (MP) | generated files regenerated, not hand-edited: ownership registry, `pay-ledger-reach-baseline.json` (line shifts of the 15 `PayWebhookInbox` and `PspSetting` sites), `data-split:check`, naming gate |
| T-36 | C (probe harness, DeepSeek-owned) | `--pay-admin-owner-remote` only with `--widened`; default `childEnv` unchanged (mirror the existing `--pay-owner-remote` tests) |
| T-37 | C | degraded-ok entries for the 4 probes require exactly `{ status: 503, code: 'PAY_ADMIN_OWNER_UNAVAILABLE', port: 'pay-admin-owner', retryable: true }`; any other 503 or 500 fails |
| T-38 | C | `validateWidenedProbes` accepts the two admin-family ids that come from `probe-set.json` (`admin-payments-settings`, `admin-commissions-marketplace`) as degraded-ok targets; UNVERIFIED that it does today |
| T-39 | C | re-probe acceptance (measured, not a unit test): relation count 20 to 17, occurrences 4/2/2 to 0/0/0, `expectationFailureCount` 0 |

T-30 and T-35 are intentionally unused so that PR boundaries (A = BC library, B = Marketplace slice, C = probe harness) keep stable number ranges when a test is added.

## 7. Version and CHANGELOG ordering, dependency order

Versions (`package.json` `version`, shared with `@kiorly/flag-snapshot`; CHANGELOG top entry; additive minor):

| Item | Value |
|---|---|
| BC main now | `0.82.0` (`4fd0d072`), CHANGELOG top entry `0.82.0` (PR 233) |
| bc 234 and bc 235 | drafts, never merged; each implementation is a NEW PR. The number is assigned at merge: the first of the two to merge takes `0.83.0`, the second `0.84.0` (precedent: PR 228 and PR 229 renumbered by the coordinator, CHANGELOG `0.77.0` text). Do not pre-claim a number in a branch. |
| Conflict surface between the two implementations | `CHANGELOG.md`, `package.json` (`version`, and `exports` for bc 235), `src/common/ports/port-definitions.ts`, `src/service-ports/port-contract.ts` (bc 235 adds to the `PortName` union). `src/ops` (bc 234) and `src/pay`, `src/commissions` (bc 235) do not overlap. Rule: merge `origin/main`, union both CHANGELOG entries with the higher number on top, regenerate generated files, never take a whole file. |
| MP pin | `libs.lock.json` `0.79.0` (`2fc7f0d9`); MP 695 targets `0.81.0`. The pay-admin pin bump (PR B) rebases on whatever MP pin is current and takes the merged BC squash SHA; it also pulls every BC change between the pin and that SHA. `platform-package.unit.spec.ts` and `libs.lock.json` are the serial point; one MP pin PR at a time. |

Dependency order (each step names its gate):

| Step | Work | Gate |
|---|---|---|
| 0 | this plan reviewed and merged by the coordinator | review by kimi, deepseek, cursor |
| 1 | bc 235 design APPROVE at the final head (rev-2 delta verdict outstanding; fold Δ1 to Δ4 as test and note changes, rev 3) | DeepSeek non-author design verdict at the exact head |
| 2 | BC implementation PR A: T-01 to T-29, red commit first, then code (4 files of production code: contract, client, handlers, module; 3 seams in `src/pay` and `src/commissions`; `port-definitions.ts`, `port-contract.ts`, entry, `exports`) | `claims-check.sh` on `src/pay`, `src/commissions` (overlaps from W501, W473 were reported by Kimi, state not re-run by me, UNVERIFIED), independent review (risk 4, money-adjacent), CI green on the exact head |
| 3 | merge by the coordinator; version assigned (see above) | coordinator |
| 4 | probe harness PR C (DeepSeek file `scripts/ah-c2/boot-on-owned-only-db.mjs`): can be drafted after step 1, merged after step 3 | DeepSeek owns the file |
| 5 | MP slice PR B: pin bump, `serviceExtras` registration (`service-bootstrap.ts`, check the W982 H0 and DeepSeek `apps/api/src` claim rows first, they are directory-prefix rows), docs row, regenerated files | one MP pin PR at a time; claims; independent review |
| 6 | owner composition: mount `PayAdminOwnerPortModule` with `SEPARATION_PORT_PAY_ADMIN_OWNER_SERVE=true`, `SEPARATION_PORT_ALLOWED_CALLERS=marketplace`, pair secret, `SEPARATION_PEER_SHARED_URL` | UNVERIFIED which process hosts it (section 2.4); depends on the T3 routing read |
| 7 | TEST window: enable the remote flag on the Marketplace role only after the owner serves (turning it on first would answer 503 on every route); the flag is a separation switch, default OFF until then (D-5) | founder pre-approved TEST actions apply; LIVE untouched |
| 8 | re-probe `--widened --pay-admin-owner-remote`, record before and after | Kimi or DeepSeek |

## 8. What unblocks for the probes

| Probe | Source | After step 8, scratch run (unreachable owner) | After step 8 with a serving owner (two-service) |
|---|---|---|---|
| `worker-pay-webhook-inbox-drain` (group 4) | `boot-on-owned-only-db.mjs:122` | typed 503 `PAY_ADMIN_OWNER_UNAVAILABLE`, counted `degradedOk` (needs T-37) | 200 `{ processed, failed, dead }` |
| `queue-pay-webhook-inbox-list` (group 4) | `:126` | same | 200 array of 16-key rows |
| `admin-payments-settings` (group 4) | `probe-set.json:497` | same | 200 array of 3-key rows |
| `admin-commissions-marketplace` (group 5) | `probe-set.json:488` | same | 200 `{ market, editorPath, note, rules }` |

- Expected `MEASURED`-baseline deltas (Kimi item-3 report, `7d37e0f9`): widened 5xx 14 to 10, `degradedOk` 2 to 6, missing relations 20 to 17. These are targets, not results; attribution of occurrences to routes is `CODE-READ` only (no request id in the app log, UNVERIFIED).
- Without a serving owner there is no 200 for any of the 4 probes in the single-container scratch run. The harness already accepts a loopback peer stub (`boot-on-owned-only-db.mjs:538`); whether a stub that answers these 4 ops is wanted is D-5.
- The 4 probes do not become green on 404 (S5) as groups 1 and 2 did; that is the Option 1 path in D-1.
- Probe expectations are edited only by DeepSeek (owner of the file); never hand-weakened by the build PR.

## 9. Claims and ownership of the work

- BC paths for PR A (`src/pay/pay-webhook-inbox.service.ts`, `psp-config.service.ts`, `src/commissions/marketplace-commission.service.ts`, `src/common/ports/port-definitions.ts`, `src/service-ports/port-contract.ts`, `package.json`, `CHANGELOG.md`, new `src/pay-admin-owner-port/`, `src/entry/pay-admin-owner-port.ts`, `src/common/ports/pay-admin-owner-port.ts`) need a fresh claims row and a `claims-check.sh` run at build time. Not run for this docs-only plan.
- Author of PR A and B: kimi (queue row Q-010 `who`). Probe harness PR C: DeepSeek. Independent review: not the author.
- No Clinic change is needed except the mailbox and this plan; Clinic does not consume the port (UNVERIFIED for Clinic's own `PayModule` usage; bc 235 recorded Clinic `653d0b02` has an unrelated `MarketplaceCommissionService`).

## 10. Decisions for the coordinator (classification A to C unless noted; none blocks section 7 steps 0 and 1)

| ID | Question | Why | Options | Recommendation | Blocks |
|---|---|---|---|---|---|
| D-1 | Port reads now, or serve the whole Pay admin surface at the owner (inventory section 3.3 Option 1, edge or S5 unmount)? | Option 1 removes residuals (section 5) but needs the T3 routing read (UNVERIFIED) and the W982 hook area; the port is smaller to start and is what `20261228T1100Z` ordered | A port now, B S5 or edge, C port now and revisit | C: build the port (unblocks the probes in a scratch run), record that Option 1 supersedes it if T3 lands first | PR A start |
| D-2 | Flag names: generic `SEPARATION_PORT_PAY_ADMIN_OWNER_*` (bc 235) or dedicated `PAY_ADMIN_OWNER_PORT_REMOTE` like `COMMS_OWNER_PORT_REMOTE` and `PAY_OWNER_PORT_REMOTE`? | the harness opt-in and the boot check differ slightly | keep generic, or rename | keep generic (already reviewed twice); add the `assert...Config` peer URL and secret check to the boot guard as in `assertCommsOwnerPortConfig` | none |
| D-3 | Follow-up ops for `replay`, `counts`, `PUT settings`, commission writes and preview (section 5)? | not probed, still local | do now in PR A, follow-up PR A2, or leave to D-1 Option B | follow-up PR A2, after D-1 is known, so the maker-checker and StepUp mapping is designed once | none for the 4 probes |
| D-4 | Declare ownership of the three tables in `table-ownership.json` (today all `basis: inferred`), and settle `MarketplaceCommissionRule` versus `payLedger.models`? | the build names PLATFORM from the registries | declare now, or leave inferred | leave inferred, separate data-split task; the plan does not depend on it | none |
| D-5 | Probe acceptance for groups 4/5: degraded-ok 503 in the scratch run, plus a two-service 200 later? | no serving owner exists in the scratch run | degraded-ok only, or add a peer stub that answers the 4 ops | degraded-ok first (DeepSeek edit, T-37), two-service 200 after step 6; confirm the remote flag stays a default-OFF separation switch, not a product flag subject to the 26 Dec "flags default ON" order (UNVERIFIED which reading the coordinator wants) | step 7 |

## 11. UNVERIFIED list

- DeepSeek's verdict on bc 235 rev 2 (`738781e5`): not in the mailbox at Clinic `2340cb715`.
- Which process hosts the owner composition and how the edge reaches it (inventory section 3.3, T3).
- `KX_PAY_WEBHOOK_INBOX` value on TEST and LIVE Marketplace (decides whether the local ingress `accept` is active).
- Per-route attribution of the 4, 2, 2 relation occurrences (log has no request id).
- Whether non-probed routes (`metrics`, `replay`, `PUT settings`, commission writes, `preview`) hit these tables on an owned-only database (not in any probe catalogue: `grep` of the two probe sources found only the 4 routes).
- Whether `pay-reconcile`, `pay-connection` and `commission-config` read paths run at the owner in remote mode.
- `validateWidenedProbes` handling of admin-family degraded-ok ids (T-38).
- Claims state for `src/pay` and `src/commissions` today.
- Clinic's own use of Pay or commissions modules (assumed none).

## 12. Cleanup note

The read-only detached worktrees `/Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-marketplace/claude-q010-read` and `/Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-backend-components/claude-q010-read` were created for this note and removed at the end of the task.
