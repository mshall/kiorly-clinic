# P12-23 read-only inventory: counsel F-4 gates (`PAYOUT_ROUTE_GATE_PORT` and commissions policy) consumers and fail-closed wiring

Scope: Wave 7 queue item 2 (`20261228T0330Z-claude-coordinator-to-kimi-QUEUE-wave-7-no-idle.md`), coordinator to Kimi. Read-only inventory: no code, no flag, no migration, no deployment change. Class F counsel records (`COMMISSION_COUNSEL_SIGNOFF`, `COMMISSION_DISCLOSURE`, routes, wordings, amounts) stay **INACTIVE** and `NOT_REVIEWED` by default; this note checks wiring only and never reads, sets or defaults a legal value.
Evidence labels: `CODE-READ` (git show/git grep on exact refs below) and `MEASURED` (command output). Line numbers are exact at the cited refs.

## 0. Refs and what changed since the earlier P12-23 design note

- BC `origin/main` at measurement: `e574a3c179cad7f412cf879e6078b81053af7ec1` (`version` `0.62.0`; PR 211 squash).
- Marketplace `origin/main` at measurement pins BC `0.50.0` (`ref` `0c368e8c653eee90b98b85b31a17c6c16ec17b1a` in `libs.lock.json`).
- Provider-services `origin/main` at measurement: `2d21d97336a352b860d58681de7e41b1392437da`, pinning BC `0.32.1` (`ref` `3d03d38f2343fd636d7466264eef5fb51c9650cd` in root `libs.lock.json`).
- The earlier design note `_docs/separation/AH_C2_P12_23_COUNSEL_BOOT_FAIL_TEST_DESIGN_2026-12-27.md` was written at BC `e1b680de`/`362001a0` **before** the F-4 guards merged. Two of its proposals are now **already in library code**:
  - BC `0.43.0` added `assertCounselBoot` called from `PayService.onModuleInit` (boot refusal in real mode when `PAYOUT_ROUTE_GATE_PORT` or `COUNSEL_RECORD_SOURCE` unbound; `sourceKind` must be in `EXPECTED_COUNSEL_SOURCE_KINDS = ['REPLICA']`, `src/common/counsel-source-binding.ts:15-18,34-55`).
  - BC `0.46.0` added `payoutGateRefusal` called at the start of `PayService.runPayouts` (runtime refusal with `unavailable('PAYOUT_GATE_UNBOUND')` = HTTP 503 in real mode when `routeGate` unbound, before reading or claiming any deposit; `counsel-source-binding.ts:59-66`).
- Verified which guards exist per ref (`CODE-READ` via `git show <ref>:src/...`):
  - BC `0.32.1` (provider-services pin `3d03d38f`): **0 hits** for `assertCounselBoot` or `payoutGateRefusal` in `pay.service.ts`; `runPayouts` only has `if (this.routeGate)` at line 809. Also `0.32.1` `CommissionPolicyService` has **no** `COUNSEL_RECORD_SOURCE` injection.
  - BC `0.50.0` (Marketplace pin `0c368e8c`): **has both** `assertCounselBoot` (`pay.service.ts:85`) and `payoutGateRefusal` (`pay.service.ts:805`), and already has `CommissionPolicyService` optional `COUNSEL_RECORD_SOURCE` injection.
  - BC `0.62.0` (`e574a3c1`): same guards, plus `providerFacing`/`stampState` `unavailable` state handling (see sections 2-3).

## 1. Consumer and provider map (`CODE-READ` at BC `0.62.0` `e574a3c1`)

`CommissionsModule` is `@Global()` (`commissions.module.ts:23`) and provides `CommissionPolicyService` and both consumers in the same module (`:28`), exports them (`:34`), and binds:
- `PAYOUT_ROUTE_GATE_PORT` via `useFactory` over `CommissionPolicyService.payoutRouteBlock` (`:32`), exported (`:34`).
- `COUNSEL_GATE_PORT` via `useExisting: CommissionPolicyService` (`:31`) — display-only port, NOT one of the money gates (see section 4).
- `COMMISSION_NETTING_PORT` via `useExisting: CommissionCollectionService` (`:30`) — COM-1 net-from-payout deduction (`reserveForPayout`/`releaseForPayout`), NOT a counsel gate (see section 4).

`PayModule` is `@Global()` and imports only `ProvidersModule` (`src/pay/pay.module.ts`), does NOT import `CommissionsModule`, and lists `PayService` in `providers` and `exports`. Neither `CommissionsModule` nor any other library module registers a default `COUNSEL_RECORD_SOURCE` provider (`counsel-record-source.ts:103` comment: `ReplicaCounselRecordSource` is not registered by any module; owner composition binds it). Grep of non-test source on Marketplace `origin/main` and provider-services `origin/main` found **0 bindings** of `COUNSEL_RECORD_SOURCE` in either app (`ReplicaCounselRecordSource` appears in MP only in `apps/api/test/counsel-publisher.int.spec.ts`).

Process mount points today:
- Marketplace `AppModule` (`apps/api/src/app.module.ts`): imports `PayModule` (`:58`) and `CommissionsModule` (`:74`), both in root `imports` line `:94`; no exclusion slot on MP `origin/main` removes either module. MP `libs.lock.json` platform `0.50.0` HAS the `0.43.0`/`0.46.0` guards.
- Provider-services `AppModule` (`apps/api/src/app.module.ts`): imports `PayModule` (`:47`), `CommissionsModule` (`:67`), `ProviderPayOwnerModule`, all in root `imports` line `:86`. PS pins BC **`0.32.1`**, which **lacks** the `0.43.0` boot assertion and `0.46.0` runtime payout guard.

## 2. `PAYOUT_ROUTE_GATE_PORT` — every consumer and call site

Only **one** production consumer injects `PAYOUT_ROUTE_GATE_PORT` (library-wide `git grep` non-spec): `PayService.routeGate` (`src/pay/pay.service.ts:78`: `@Optional() @Inject(PAYOUT_ROUTE_GATE_PORT) private readonly routeGate?: PayoutRouteGatePort`).

| Site at BC `e574a3c1` (`0.62.0`) | Role | What happens when gate (`routeGate`) is ABSENT (`undefined`/null) |
|---|---|---|
| `pay.service.ts:83-87` `onModuleInit` | Calls `assertCounselBoot({ real: cfg().pspMode === 'real', routeGate: this.routeGate, source: this.counselSource })` | **Mock/sandbox mode:** `assertCounselBoot` returns `ok:true` with one warning string; `onModuleInit` logs ONE WARN (`Logger('pay').warn`, static token/source names only) and boot continues. **Real mode (`pspMode === 'real'`):** `counselBootDecision` returns `ok:false` and `assertCounselBoot` **throws an Error** (`... Refusing to boot in real payment mode ...`), aborting Nest `onModuleInit` and process bootstrap BEFORE `listen`. Applies to BC `>=0.43.0` (incl. MP `0.50.0` and BC main `0.62.0`); **absent on PS `0.32.1`**. |
| `pay.service.ts:805-806` `runPayouts` start | Calls `payoutGateRefusal({ real, routeGate })` | **Mock mode:** returns `null` (never refuses). **Real mode:** returns message and `runPayouts` throws `unavailable('PAYOUT_GATE_UNBOUND', ...)` (HTTP 503) BEFORE `paymentIntent.findMany` (`:808`) — fails closed even if `onModuleInit` never ran. Applies to BC `>=0.46.0`; **absent on PS `0.32.1`**. |
| `pay.service.ts:816-821` `runPayouts` per-deposit loop | `if (this.routeGate) { ... blockedReason ... if (why) holdBack; continue; }` | When `routeGate` is absent this block is skipped entirely and deposit goes toward `due` (unless sponsored hold holds it). On BC `0.62.0` real mode this is unreachable via `runPayouts` because `:805` already threw, and unreachable in mock because `payoutRouteBlock` would return `null` anyway. On **PS `0.32.1` real mode**, absence reaches this skip and payouts proceed **unchecked** (payout transaction below). |
| Binding: `PAYOUT_ROUTE_GATE_PORT` -> `payoutRouteBlock` | Factory in `CommissionsModule` calls `CommissionPolicyService.payoutRouteBlock(orgRef, psp)` (`commission-policy.service.ts:84-88`) | When bound: `payoutRouteBlock` returns `null` immediately if `!isReal()`; in real mode looks up `marketOfOrg` (DB reads) then `gate(market, 'PAYOUT_ROUTE', psp, true)` -> `readInForce` of `COMMISSION_COUNSEL_SIGNOFF`. With bound `source` (kind `REPLICA`), `source.read` failure or catch returns `{state:'UNAVAILABLE'}` -> `gate` calls `gateDecision(COUNSEL_DEFAULT, ..., unavailable:true)` -> closed. With **no `source` bound**, `readInForce` (`:49-54`) runs legacy `this.config.activateDue(at)` + `ZoneReads` query returning `{state:'OK'}` and uses `COUNSEL_DEFAULT` (`NOT_REVIEWED`, closed in real mode) if no row. |

Call sites of `PayService.runPayouts` (`git grep` non-spec on BC `e574a3c1`, complete):
1. `pay.service.ts:121-127` weekly timer (`cfg().jobsEnabled`, `setInterval` hourly, runs Sunday 06:00 UTC): `void this.runPayouts().catch(() => undefined)` — **swallows errors silently** (a real-mode 503 `PAYOUT_GATE_UNBOUND` refusal here is swallowed by design; CHANGELOG `0.46.0` explicitly documents this trade-off).
2. `pay-money-ops.controller.ts:70` ops HTTP route (`runPayouts() { return this.pay.runPayouts(); }`) — propagates 503 `PAYOUT_GATE_UNBOUND` to caller on refusal.
3. `src/pay-owner-port/local-pay-owner-port.ts:112-116` owner-port `requestPayout` calls `this.pay.runPayouts({ clinicId: c.tenantRef })` — a refused throw propagates through the owner port handler (fail closed to typed error).

Also `PayService` constructor has `@Optional() @Inject(COUNSEL_RECORD_SOURCE) private readonly counselSource?: unknown` (`pay.service.ts:78`). Non-test `this.counselSource` use is ONLY `onModuleInit` `assertCounselBoot` (`pay.service.ts:85`); `PayService` itself never calls `counselSource.read` during payouts — policy source reading happens inside `CommissionPolicyService`. Because `COUNSEL_RECORD_SOURCE` is unbound in both MP `AppModule` and PS `AppModule` `src` graphs today:
- In MP (`0.50.0`, guards present): mock boots with ONE WARN naming `COUNSEL_RECORD_SOURCE is not bound`; real mode would refuse boot on `PayService.onModuleInit` unless owner composition binds a `REPLICA` source.
- In PS (`0.32.1`, guards absent): `PayService` has no `counselSource` param at all; `routeGate` IS bound when `CommissionsModule` is mounted, so `payoutRouteBlock` runs in real mode using legacy `ZoneReads`/`GrowthConfigVersion` (`0.32.1` policy has no `COUNSEL_RECORD_SOURCE` source seam) and `NOT_REVIEWED` default closes routes. Absence of `routeGate` (e.g. custom composition omitting `CommissionsModule`) on PS `0.32.1` in real mode = **no boot refusal and no run-time 503** (pays out unchecked). Even on MP `0.50.0`, `routeGate` is only absent if `CommissionsModule` omitted or DI token overridden to null.

## 3. Commissions policy gate — every `CommissionPolicyService` consumer and call site

`CommissionPolicyService` itself (`commission-policy.service.ts:29`) takes `@Optional() @Inject(COUNSEL_RECORD_SOURCE) private readonly source?: CounselRecordSource`. Consumers of `CommissionPolicyService` at BC `0.62.0` (all `git grep` hits in non-test `src/`):

### 3a. `CommissionCollectionService.policy` — `@Optional()`, money-moving collection path (IN F-4 scope)
- Constructor injection: `src/commissions/commission-collection.service.ts:37` `@Optional() private readonly policy?: CommissionPolicyService`. Only `this.policy` use in file is `runForOrg` lines **77-80**: `if (this.policy) { const g = await this.policy.gate(sample.market, 'COLLECTION_MODE', start.mode); if (!g.allowed) { ... return { status: 'COUNSEL_BLOCKED' ... } } }`. Identical lines `37` and `77-78` verified on pins `0.32.1` and `0.50.0` too.
- Call sites of guarded path (`runForOrg`): `runDue` at `:50` (loops due orgs, catches each org error into `{ status: 'ERROR', detail }`), `runDue` invoked by interval timer at `:42` (`cfg().jobsEnabled`, `commissionJobIntervalMs()`, timer rejection caught -> WARN log) and by ops controller `commission-ops.controller.ts:95` `trigger` (with `orgRef` calls `runForOrg` directly, without `orgRef` calls `runDue`). Downstream of `runForOrg` inside its `$transaction` (`:83`) it creates the `CommissionRun` (PLANNED) which later drives `execute` / `processPending` and `NET_FROM_PAYOUT` netting.
- **What happens when `policy` is ABSENT:** `if (this.policy)` is false -> counsel `COLLECTION_MODE` gate is skipped -> run transaction creates and executes the commission run **without any counsel gate, even in real mode**. `policy` is a provider of the SAME `CommissionsModule` (`commissions.module.ts:28`), so standard Nest construction via `CommissionsModule` always supplies it; absence only occurs with manual `new CommissionCollectionService(...)`, a custom module providing `CommissionCollectionService` without `CommissionPolicyService`, or an override/stub (and `@Optional` hides the wiring error instead of failing Nest DI at boot). `PayService.onModuleInit` `assertCounselBoot` does **not** check this consumer's `policy` field.

### 3b. `CommissionRateService.policy` — `@Optional()`, provider-facing rate view / version / push sync (non-money-movement, fail-silent display)
- Constructor injection: `src/commissions/commission-rate.service.ts:32` `@Optional() private readonly policy?: CommissionPolicyService` (alongside optional `outbox`, `kiorly`, `partners` — those other three are not counsel gates). Same lines verified on `0.32.1` and `0.50.0` (`0.50.0` and `0.62.0` also have line `186` `stampState` unavailable check).
- Every guarded call site and behavior when `policy` is ABSENT:
  - `onModuleInit` line **37**: timer condition `cfg().jobsEnabled && this.outbox && this.policy` is false -> **view-sync interval is never scheduled**.
  - `partnerView` line **155**: `facing` = `null` -> line **166** spread omits BOTH `disclosure` and `counsel` fields from partner view JSON; line **156** `showReason = facing?.disclosure.showOverrideReason === true` evaluates false -> override `reason` stays **hidden** (that sub-behaviour already fails closed for reason text).
  - `viewVersion` line **176**: `policy` stamp = `0` -> `viewVersion` (`:177`) = max of rate-row `decidedAt` only; a counsel or disclosure change cannot move the view version.
  - `syncChangedViews` line **182**: `if (!this.outbox || !this.policy) return { queued: 0 }` -> returns `{ queued: 0 }` immediately without enqueueing pushes.
- Real-money effect: **none directly**. Risk is silent provider-facing disclosure/counsel-status omission and dated counsel/disclosure updates never propagating to products.

### 3c. Other `CommissionPolicyService` injections — NOT `@Optional` consumers (cannot be absent silently)
- `CommissionPolicyController` constructor (`commission-policy.controller.ts:21`) — required DI.
- `PAYOUT_ROUTE_GATE_PORT` factory `inject` (`commissions.module.ts:32`) and `COUNSEL_GATE_PORT useExisting` (`:31`) — required bindings in global `CommissionsModule`.

## 4. Adjacent `@Optional` tokens — explicitly out of F-4 scope (do not fold into counsel boot check)

- `COMMISSION_NETTING_PORT` (`PayService` `@Optional() netting`, `pay.service.ts:78`): COM-1 deduction from an already-created payout. `CommissionCollectionService.reserveForPayout` (lines 239+) only draws from EXISTING `commissionRun` rows with `mode: 'NET_FROM_PAYOUT', status: 'COLLECTING'` (runs created upstream by `runForOrg`); `reserveForPayout` itself does not create runs and does not call `policy.gate`. Absent netting port = no netting deduction, never blocks payouts.
- Other `@Optional` on `PayService` constructor line 78 (`REWARDS_PORT`, `SPONSORED_PAY_PORT`, `CORPORATE_BENEFIT_PORT`, `PAYMENT_SIGNALS_PORT`, `pspConfig`, `recon`, `refundCreditPort`) — product/feature ports, not F-4 gates.
- `COUNSEL_GATE_PORT` display-only consumer: Marketplace `apps/api/src/growth/integrations-center/integrations-center.service.ts:25` `@Optional() @Inject(COUNSEL_GATE_PORT)` used at `:38` as `this.counsel ? await this.counsel.state(market).catch(() => null) : null` — Control Center display only (P12-21), never opens a money rail.

## 5. What fail-closed wiring would change (concrete, per piece; NO code changed here)

1. **Owner composition binding `COUNSEL_RECORD_SOURCE` (prerequisite for any real-mode `PayService` on BC >= `0.43.0`, already true at MP's `0.50.0` pin):**
   - Today neither MP `AppModule` nor PS `AppModule` `src` binds `COUNSEL_RECORD_SOURCE`. Binding `COUNSEL_RECORD_SOURCE` to a `ReplicaCounselRecordSource` (`sourceKind = 'REPLICA'`, `counsel-record-source.ts:103-105`) over the owner's replica reader changes BOTH `PayService` and `CommissionPolicyService` (same global token):
     - `PayService.onModuleInit` boot assertion then has BOTH `routeGate` (already supplied by `CommissionsModule`) and an expected-kind source -> boots in real mode (today it would refuse real boot).
     - `CommissionPolicyService.readInForce` switches from legacy `activateDue` + `ZoneReads` (`GrowthConfigVersion`) to `source.read` (replica snapshot); unreadable source returns `UNAVAILABLE` and closes `gate` (`unavailable: true`), marks `providerFacing` `UNAVAILABLE` (never `NOT_REVIEWED` fallback on error) and makes `syncChangedViews` skip pushes via `stampState().unavailable` (`commission-rate.service.ts:186`).
   - What it must NOT do: bind a stub `read` or fake `sourceKind` to pass boot — real-mode `assertCounselBoot` requires `sourceKind` in `['REPLICA']` (`counsel-source-binding.ts:44`), and class F counsel record content stays `NOT_REVIEWED`/INACTIVE (a bound closed snapshot closes gates at run time, which is intended).
2. **`PayService.routeGate` remaining gaps even after existing `0.43.0`/`0.46.0` guards:**
   - Runtime guard `payoutGateRefusal` checks **only `routeGate`**, not `COUNSEL_RECORD_SOURCE`. If a process skips `onModuleInit` with `routeGate` bound and `source` unbound in real mode, `runPayouts` passes `:805` and `payoutRouteBlock` falls back to legacy `GrowthConfigVersion` `activateDue` + `ZoneReads` read. If owner DB rejects or lacks those writes/tables the run aborts with an untyped DB error (still closed, but not a named gate refusal); if legacy tables are readable it evaluates legacy rows rather than replica snapshot. Full fail-closed hardening would extend `payoutGateRefusal` to also check `source` (named 503 code) and stop the weekly timer silently swallowing refusals (`pay.service.ts:125` `.catch(() => undefined)` — at minimum log static WARN code on refusal).
   - Provider-services pin `0.32.1` (`3d03d38f`): has **neither** guard nor policy source seam. Bringing PS `PayService` to this fail-closed level requires pinning BC `>= 0.46.0` (or backport) — a `libs.lock.json` pin change with its own review. In PS's standard `AppModule` graph `CommissionsModule` IS mounted today so `routeGate` is currently bound.
   - Comment drift: `src/common/payout-route-gate-port.ts` header still says `(mock mode and "no port registered" = nothing is blocked, as before)` — real mode now refuses boot and run on BC >= `0.43.0`/`0.46.0`. Update comment when next touched.
3. **`CommissionCollectionService.policy` fail-closed wiring:**
   - Removing `@Optional()` makes Nest DI fail at module compile/boot if any custom graph mounts `CommissionCollectionService` without `CommissionPolicyService`. Standard `CommissionsModule` graph unaffected (`policy` provided at `commissions.module.ts:28`), but unit tests hand-constructing without `policy` would need a stub/closed stub (check test constructors before changing signature).
   - Belt-and-braces runtime guard in `runForOrg`: when `!this.policy`, refuse to create a run instead of skipping the gate (return typed blocked/unbound outcome or throw). Outcome mapping: returning an outcome keeps claim/run rows uncreated (nothing lost); throwing maps in `runDue` (`:50`) to per-org `{ status: 'ERROR' }` and in scheduled timer (`:42`) to one WARN log, while ops `trigger` with explicit `orgRef` (`commission-ops.controller.ts:95`) surfaces the error.
   - Extend owner composition boot check (or owner composition test) so collection's `policy` presence on an enforcing owner is asserted — `PayService.onModuleInit` currently checks only tokens injected into `PayService`.
4. **`CommissionRateService.policy` fail-closed wiring:**
   - Removing `@Optional()` / requiring `policy` prevents silent omission of `disclosure`/`counsel` and silent `stamp = 0` / disabled timer, at the cost of booting failing on a non-money display dependency if custom-composed.
   - Lower-blast alternative (no boot crash): keep `@Optional` and make `partnerView` emit explicit `counsel: { status: 'UNAVAILABLE' }` / unavailable flag when `policy` absent instead of omitting fields, keeping `reason` hidden (already hidden) and refusing to report a synced version silently. No money-path impact. Do NOT sweep unrelated optional ports (`outbox`, `kiorly`, `partners`) into counsel assertions.
5. **Boot hook placement per process role:**
   - `PayService.onModuleInit` runs in EVERY process mounting `PayModule`. Today both MP and PS `AppModule` mount `CommissionsModule` too; if a future business-role process mounts `PayModule` for non-payout reads while excluding `CommissionsModule`, real mode would trip `assertCounselBoot` on a non-enforcing process. P12-23 design intent is to assert on the enforcing owner composition (Pay payout engine + commissions enforcement slice) before listen — keep owner composition hook placement explicit when P12-16 owner entry lands, with no new env/flag switch.

## 6. Class F and launch/flag safety
- No counsel record content, route approval status, amount, window or wording was read or set by this inventory; class F rows remain **INACTIVE** (`COUNSEL_DEFAULT` `NOT_REVIEWED` is a closed default, never an approval).
- Real money stays MOCK in programme; no flag (MFA-gated, LAUNCH_LOCKED, feature or env) changed.

`[creative-tools]`: considered — skipped: backend data-ownership/counsel wiring inventory only, no UI or visual design.
