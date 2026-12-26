# AH-C2 P12-23: boot assertion for the counsel gates (F-4) — exact test design and `@Optional` wiring map (design, 27 Dec 2026)

Status: **STATIC / PROPOSAL (docs only).** Nothing was run, built, deployed, flagged or merged. No secret, no PHI, no real data; public-safe. Money stays MOCK. No MFA-gated or LAUNCH_LOCKED flag, launch guard or G01-G20 item is touched or proposed to change. No AH-C2 criterion is marked MET.
Labels: **STATIC** (source read, no execution), **PROPOSAL**, **ESTIMATE** (never measured), **UNVERIFIED**, **OPEN**.

Inputs:
- coordinator REQUEST `_docs/agent-mailbox/20261226T1630Z-claude-coordinator-to-deepseek-REQUEST-next-p12-02-and-pr189-owner-read-review.md`, item 3;
- `AH_C2_P12_22_COUNSEL_CONFIG_EDGE_DESIGN_2026-12-27.md` (W821), sections 3.4, 3.5, 4, 6 item 3 and 8;
- the P12-23 row of `AH_C2_PHASE_B_12_RELATIONS_TASKS_2026-12-27.md` (W829);
- code read (read only): backend-components `origin/main` `362001a0` (0.39.0) and the ref the Marketplace pins in `libs.lock.json`, `e1b680de` (0.34.0); Marketplace `origin/main` `fc3c6bd5`. Library paths below are relative to backend-components `src/`; Marketplace paths to `apps/api/src/`.
- STATIC check: the six library files carrying the wiring (`pay/pay.service.ts`, `commissions/commission-collection.service.ts`, `commissions/commission-rate.service.ts`, `commissions/commissions.module.ts`, `common/payout-route-gate-port.ts`, `commissions/commission-policy.service.ts`) are identical at `e1b680de` and `362001a0` (0 diff hunks). Line numbers below therefore hold at both refs until P12-22 PR-1/PR-2 change them.

## 0. Answer

1. **F-4 is three `@Optional` injection sites, not two (STATIC).** Two enforce money moves: the Pay payout route gate (`pay/pay.service.ts:77` constructor, guarded use at `:809-814`) and the commission collection gate (`commissions/commission-collection.service.ts:37` constructor, guarded use at `:77-80`). The third is the organisation rate view (`commissions/commission-rate.service.ts:32` constructor, guarded reads at `:155`, `:166`, `:176`, `:182`, and the job guard at `:37`): it does not move money, but with the policy absent the provider-facing response silently loses `disclosure` and `counsel`, the version ignores the counsel stamp, and the dated-change push job is never scheduled — in mock and real mode alike.
2. **Where the binding comes from (STATIC).** The only provider of `PAYOUT_ROUTE_GATE_PORT` is the global `CommissionsModule` (`commissions/commissions.module.ts:23,32`), an object literal wrapping `CommissionPolicyService.payoutRouteBlock` (`commission-policy.service.ts:62-66`); it is exported at `:34`. The same module provides `CommissionPolicyService` (`:28`) that both the collection service and the rate service inject `@Optional()`. `PayModule` itself imports only `ProvidersModule` (`pay/pay.module.ts:26-28`), so a process that does not mount `CommissionsModule` leaves `routeGate` undefined and Nest's `@Optional()` hides it. Marketplace mounts both at the root today (`apps/api/src/app.module.ts:58,74,93`).
3. **The mode predicate is `cfg().pspMode === 'real'`, not a new env parse.** `CommissionPolicyService.isReal()` (`commission-policy.service.ts:31`) uses it; `cfg().pspMode` is built in `common/config.ts:36-37` from `providerEnv('PAYMENT').mode` (`common/providers/env.ts:55-67`): `PAYMENT_MODE=real` or the legacy `PSP_MODE` (any non-empty value other than `sandbox-fake`) gives `real`; otherwise the value is the string `'sandbox-fake'`, never `'mock'`. The boot assertion must call the same predicate so boot and runtime gates cannot disagree.
4. **`COUNSEL_RECORD_SOURCE` does not exist in code yet (STATIC: 0 hits in backend-components at `e1b680de` and `362001a0`).** It is introduced by P12-22 PR-1/PR-2 (PROPOSAL). P12-23 is therefore a test design plus wiring map only; no acceptance test of the assertion can be written green until PR-2 lands the port and the assertion; the runtime-exception group E can already be written against the current services. This matches the P12-23 row: library assertion in P12-22 PR-2, owner composition check in P12-16 PR-4.
5. **The four acceptance clauses map to concrete cases (section 4):** real mode with no source bound exits non-zero at boot → `BOOT-A02`, `BOOT-A04`, `BOOT-C01`, `BOOT-C03`, `BOOT-C04`, `BOOT-D01`; real mode with the source bound boots → `BOOT-A05`, `BOOT-A10`, `BOOT-C02`, `BOOT-C10`, `BOOT-D02`, `BOOT-D04`; mock mode with none boots with one warning → `BOOT-A06`, `BOOT-A11`, `BOOT-C06`, `BOOT-C11`, `BOOT-D03`; a gate exception still fails the run closed → `BOOT-E01` to `BOOT-E05`. The full list is **45 proposed cases** in six groups (A 11, B 9, C 11, D 6, E 5, R 3 baseline/reproduction cases).
6. **Recommended assertion contract (PROPOSAL, section 2 and 3):** a pure decision function plus one bootstrap hook that checks the **mounted enforcing consumers** per process: in real mode any missing gate binding is fatal (boot fails non-zero, names only, no values); in mock mode the same gaps produce **exactly one aggregated WARN line per boot** and the process boots. No boot-time database or network read of the counsel record; a bound source that returns the closed `NOT_REVIEWED` default still boots and the gates close at run time. The P12-23 row's wording leaves partial bindings ambiguous; rows `D-04` to `D-06` of section 3 are the recommended strict reading and are flagged **OPEN** for the PR-2 author / coordinator.
7. **No legal value is set, read or defaulted here.** The assertion checks wiring only; counsel status, disclosure text, routes and every legal figure stay class F and INACTIVE until validated. Nothing here marks a criterion MET.

## 1. The `@Optional` gate wiring (STATIC, verified at `e1b680de` = `362001a0`)

### 1.1 Consumers and what "absent" does today

| Consumer | `@Optional` injection | Guarded use | Behaviour when the binding is absent today | Real-money effect |
|---|---|---|---|---|
| Pay payout run | `pay/pay.service.ts:77`: `@Optional() @Inject(PAYOUT_ROUTE_GATE_PORT) private readonly routeGate?: PayoutRouteGatePort` | `pay/pay.service.ts:809-814` inside `runPayouts` (`:799`) | `if (this.routeGate)` is false; the `gateMemo` lookup and `blockedReason` call are skipped; the deposit falls through to `:815-816` | Released deposit goes into `due` and reaches the payout write at `:829-841` with no counsel hold — payouts proceed unchecked in real mode |
| Commission collection start | `commissions/commission-collection.service.ts:37`: `@Optional() private readonly policy?: CommissionPolicyService` | `commissions/commission-collection.service.ts:77-80` inside `runForOrg` | `if (this.policy)` is false; the `policy.gate(...)` call is skipped; control reaches the run transaction at `:83` | A collection run is created and executed without the `COUNSEL_BLOCKED` check — unapproved mode can collect in real mode |
| Commission rate view / sync | `commissions/commission-rate.service.ts:32`: `@Optional() private readonly policy?: CommissionPolicyService` (the same constructor also marks `outbox`, `kiorly`, `partners` optional — not counsel gates) | `:155` `providerFacing`/`marketOfOrg`; `:166` spreads `disclosure`/`counsel` only when `facing` is non-null; `:176` `stamp`; `:182` `syncChangedViews` returns 0; `:37` job is scheduled only when `cfg().jobsEnabled && this.outbox && this.policy` | `facing = null`; the provider view omits `disclosure` and `counsel`; the counsel stamp contributes `0` to the view version; the 15-minute view-sync tick is never scheduled and `syncChangedViews()` returns `{ queued: 0 }` | No direct money move, but provider-facing disclosure and counsel status silently disappear, a dated counsel/disclosure change never moves the view version, and no push is queued — in both mock and real mode |

Exact guarded snippets:

**`pay/pay.service.ts` `:809-814`**
```ts
      if (this.routeGate) {
        const gk = `${p.clinicId}|${p.psp}`;
        if (!gateMemo.has(gk)) gateMemo.set(gk, await this.routeGate.blockedReason(p.clinicId, p.psp));
        const why = gateMemo.get(gk);
        if (why) { heldBack.push({ paymentId: p.id, holdMinor: this.heldMinor(p), reason: why }); continue; }
      }
```

**`commissions/commission-collection.service.ts` `:77-80`**
```ts
    if (this.policy) {
      const g = await this.policy.gate(sample.market, 'COLLECTION_MODE', start.mode);
      if (!g.allowed) { await this.noteBlocked(orgRef, due.periodKey, g.reason, start.mode); return { orgRef, status: 'COUNSEL_BLOCKED', periodKey: due.periodKey, claimsMinor: total, detail: `${g.reason}: ${start.mode} is not approved for real mode in ${sample.market}` }; }
    }
```

**`commissions/commission-rate.service.ts` `:155`, `:166`, `:176`, `:182`**
```ts
    const facing = this.policy ? await this.policy.providerFacing(await this.policy.marketOfOrg(orgRef), now) : null; // :155
      ...(facing ? { disclosure: facing.disclosure, counsel: facing.counsel } : {}), // :166
    const policy = this.policy ? await this.policy.stamp(await this.policy.marketOfOrg(orgRef)) : 0; // :176
    if (!this.outbox || !this.policy) return { queued: 0 }; // :182
```
and `:37`: `if (cfg().jobsEnabled && this.outbox && this.policy) setInterval(() => { void this.syncChangedViews().catch(...) }, commissionJobIntervalMs()).unref();`

### 1.2 Providers and why absence is silent (STATIC)

- `commissions/commissions.module.ts:23` is `@Global()`.
- `:28` providers include `CommissionPolicyService`, `CommissionRateService`, `CommissionCollectionService`.
- `:31` `{ provide: COUNSEL_GATE_PORT, useExisting: CommissionPolicyService }` (display port; see 1.4).
- `:32` `{ provide: PAYOUT_ROUTE_GATE_PORT, useFactory: (p: CommissionPolicyService) => ({ blockedReason: (orgRef: string, psp: string) => p.payoutRouteBlock(orgRef, psp) }), inject: [CommissionPolicyService] }`.
- `:34` exports include `CommissionPolicyService`, `PAYOUT_ROUTE_GATE_PORT`, `COUNSEL_GATE_PORT`, `CommissionRateService`, `CommissionCollectionService`.
- `common/payout-route-gate-port.ts:1-3` says it in plain words: "mock mode and 'no port registered' = nothing is blocked, as before".
- `commission-policy.service.ts`: constructor `:28` requires `VERSIONED_CONFIG` and `ZoneReads` (not optional); `isReal()` `:31`; `rowInForce` `:39-42` reads `GrowthConfigVersion` through `ZoneReads` (the read P12-22 PR-1/PR-2 replaces with `COUNSEL_RECORD_SOURCE`); `gate` `:55-59` returns the allowed `MOCK_MODE` decision when `real=false` (`gateDecision` at `commission-policy.ts:122`); `payoutRouteBlock` `:62-66` returns `null` when `!this.isReal()` and otherwise the gate reason; `stamp` `:77-80`; `providerFacing` `:83-89`.
- `pay/pay.module.ts:26-28`: `PayModule` is `@Global()` and imports only `ProvidersModule`; it does not import `CommissionsModule`. In Marketplace both are root imports (`apps/api/src/app.module.ts:58` `PayModule`, `:74` `CommissionsModule`, both in the root `imports` line `:93`). A process that omits `CommissionsModule` from its root graph therefore constructs `PayService` with `routeGate === undefined`; nothing else in the library provides the token (STATIC grep: 1 provider, `commissions.module.ts:32`).
- After P12-22 PR-1 (PROPOSAL, not yet in code): `COUNSEL_RECORD_SOURCE` is the new token for the enforcement slice; both providers (`ZoneReads` default and `ReplicaCounselRecordSource` at the owner) implement `counselFor`, `disclosureFor`, `stamp`; the governance slice keeps `propose/decide/state`. The boot assertion belongs with the enforcement slice / owner composition.

### 1.3 The mode predicate (STATIC)

- `commission-policy.service.ts:31`: `isReal(): boolean { return cfg().pspMode === 'real'; }`.
- `common/config.ts:6-7` env is read lazily at call time; `:36-37` `pspMode: (providerEnv('PAYMENT').mode === 'real' ? 'real' : 'sandbox-fake')`.
- `common/providers/env.ts:55-67` `rawMode('PAYMENT')`: non-empty `PAYMENT_MODE` wins; otherwise a non-empty legacy `PSP_MODE` maps `sandbox-fake` to `mock` and **anything else** to `real`; `providerEnv` maps only the exact string `'real'` to mode `real`. Consequences pinned by the cases in 4.3: `PAYMENT_MODE=mock` overrides `PSP_MODE=real`; `PSP_MODE=<typo>` counts as real; uppercase `REAL` counts as mock (existing behaviour, not changed here; see finding F-4).

### 1.4 Other `@Optional` in the same area (not F-4)

- **In scope (above):** `PayService.routeGate` (`pay.service.ts:77`), `CommissionCollectionService.policy` (`commission-collection.service.ts:37`), `CommissionRateService.policy` (`commission-rate.service.ts:32`). `@Optional()` elsewhere in `src/commissions` is only `CommissionRateService.outbox`, `@Inject(CLINIC_LINK) kiorly` and `partners` on the same constructor line `:32`.
- **Not counsel gates, out of scope; leave untouched:** other optional ports in the `PayService` constructor (`pay.service.ts:77`: `REWARDS_PORT`, `SPONSORED_PAY_PORT`, `CORPORATE_BENEFIT_PORT`, `PAYMENT_SIGNALS_PORT`, `pspConfig`, `recon`, `COMMISSION_NETTING_PORT`, `SVC.payRefundCredit`), `COMMISSION_NETTING_PORT` in `pay/pay-payouts.service.ts:36`, `SVC.raFeeCapture` in `pay/pay-order.handle.ts:30`, `CORPORATE_BENEFIT_PORT`/`ProvidersService` in `pay/pay-reconcile.service.ts:26`, `REWARDS_PORT` in `pay/refund-destination.service.ts:18`. `COMMISSION_NETTING_PORT` is the COM-1 netting path (`pay.service.ts:835`), not a counsel gate. Expanding the boot assertion to these would be a different change.
- **Display only, out of F-4:** `COUNSEL_GATE_PORT` is injected `@Optional()` by Marketplace `apps/api/src/growth/integrations-center/integrations-center.service.ts:25` and used as `this.counsel ? await this.counsel.state(market).catch(() => null) : null` at `:38`; `common/counsel-gate-port.ts:1` says "No provider registered = no counsel block shown". That is the Integrations Control Center block, owned by P12-21 (its own design adds a non-test startup assertion for the local provider). It never opens a rail.

## 2. What "fail to boot" means and where the assertion lives (PROPOSAL)

No assertion exists in the pinned code; `COUNSEL_RECORD_SOURCE` and the P12-22 split are not in the library yet. P12-23 is implemented in two places named by its row:

| Piece | Repo / PR | Required observable behaviour |
|---|---|---|
| Library assertion + tests | backend-components, P12-22 PR-2 | Pure decision over mode + bound consumers; a Nest bootstrap hook (or exported check called by the composition root) that throws in real mode on a gap and logs one aggregated WARN in mock mode; unit and Nest module-graph tests |
| Owner composition check | Marketplace/owner composition, P12-16 PR-4 | Owner entry runs the check for the process that mounts the Pay engine and commissions enforcement slice; a thrown check reaches the process wrapper and exits non-zero before HTTP listen; the Marketplace process that no longer mounts enforcing consumers is not tripped |

Suggested shape (names are PROPOSAL; the PR-2 author may choose different ones, the cases in section 4 should stay the same):
- pure function `counselGateBootDecision(input): { action: 'ok' | 'warn' | 'fatal'; problems: string[] }` in a new library file (e.g. `commissions/counsel-boot-check.ts`), exported from `commissions/commissions-public.ts`; input: `mode: 'real' | 'non-real'` (from `cfg().pspMode`), which enforcing consumers are mounted, and which bindings are present; output: de-duplicated problem names and one action. Stable code e.g. `COUNSEL_GATE_UNBOUND`.
- a lifecycle provider (e.g. `OnApplicationBootstrap`) registered with the enforcement slice / owner composition that reads the container's mounted consumers and calls the pure function; real mode throws an `Error` whose message carries the stable code and the missing token/class names only (never env values or record payloads); mock mode calls `Logger.warn` once. No database or network read at boot. No new feature flag or environment switch (selection by composition root only, P12-22 section 7).
- owner composition in P12-16 PR-4: the process that mounts `PayService` and the commissions enforcement slice must register the hook or call the check before `app.listen`; its existing entry pattern turns a rejected boot into `process.exit(1)` — Marketplace `apps/api/src/service-bootstrap.ts:82-84` (`runService(...).catch(... process.exit(1))`), with `bootstrapService` at `:54-79` (Nest create at `:68`, listen at `:74`) and extras at `:49-52`. The exact owner composition file does not exist at Marketplace `fc3c6bd5`: **UNVERIFIED**, to be named by P12-16 PR-4. `apps/api/src/app.module.ts:58,74,93` is the current root that mounts both modules; `pay-owner-port` (`pay-owner-port/pay-owner-port.module.ts:17-26, 42-59`) shows the existing fail-closed startup-assertion pattern the owner uses.

Existing patterns the tests can follow (STATIC):
- Pure assertion + throw: `assertPayOwnerPortConfig` (`src/pay-owner-port/pay-owner-port.module.ts:17-26`), tested at `src/pay-owner-port/pay-owner-local-route.unit.spec.ts:99-107`.
- Env problem lists: `modeGuardProblems` / `verifyProviderStartup` (`src/common/providers/startup.ts:31-46`) throw before listen and name variables only.
- Nest module graph with real modules and stubbed DB-heavy neighbours: `src/pay-owner-port/pay-owner-port.module-graph.unit.spec.ts:40-54` (`Test.createTestingModule(...).overrideModule(...).compile()` then `mod.init()`), and a direct handler `onModuleInit()` throw expectation at `:94-99`.
- Library unit runner: `jest.config.js` unit project matches `src/**/*.unit.spec.ts`; `package.json:108` `test:unit`.

## 3. Decision table for the boot assertion (PROPOSAL)

Definitions for this table. `S` = `COUNSEL_RECORD_SOURCE` bound (P12-22 PR-1 token); `P` = the enforcement policy (`CommissionPolicyService` enforcement slice) resolvable and injected into `CommissionCollectionService` and `CommissionRateService`; `G` = `PAYOUT_ROUTE_GATE_PORT` resolvable and injected into `PayService.routeGate`. "Owner graph" = `PayService` + `CommissionCollectionService` + `CommissionRateService` mounted in the same process (the target of the assertion). "No consumer" = a composition that mounts none of these (for example the Marketplace governance-only process after the unmount).

| ID | Mode (`cfg().pspMode`) | Mounted consumers | Binding state | Required outcome | Basis |
|---|---|---|---|---|---|
| D-01 | real | owner graph | S absent, G absent, P absent | **boot fails** (non-zero at process level); problem names `COUNSEL_RECORD_SOURCE` and `PAYOUT_ROUTE_GATE_PORT`, and `CommissionPolicyService` when its enforcement slice is mounted | P12-23 row: real mode, no source (and no payout route gate) bound → exit non-zero (T-01) |
| D-02 | real | owner graph | S bound, P bound, G bound | **boots**; zero WARN from this check | P12-23 row: real mode with the source bound boots (T-02) |
| D-03 | mock | owner graph | S absent, G absent, P absent | **boots**; **exactly one** aggregated WARN line per boot listing the missing bindings | P12-23 row: mock mode with none boots with one warning (T-03) |
| D-04 | real | Pay mounted | G absent (S and P bound) | **boot fails**, problem names `PAYOUT_ROUTE_GATE_PORT` | PROPOSAL strict (row: "no payout route gate"); OPEN |
| D-05 | real | Collection and/or Rate mounted | P absent (S and G bound) | **boot fails**, problem names `CommissionPolicyService`; if the optional decorator is removed instead, Nest DI rejects at init | PROPOSAL strict (row: "no `COUNSEL_RECORD_SOURCE` (and no payout route gate)"); OPEN |
| D-06 | real | any enforcing consumer mounted | S absent even if G or P appears bound | **boot fails**, problem names `COUNSEL_RECORD_SOURCE` | PROPOSAL strict; P12-22 §3.4 "source not bound while `pspMode` is real → boot fails"; OPEN |
| D-07 | real | none mounted (governance-only / Marketplace process) | S/G/P absent | **boots**, zero WARN/fatal from this check | PROPOSAL scope boundary; otherwise unmounting the pay engine would break the Marketplace process |
| D-08 | mock | owner graph | partial gap (e.g. S bound, G absent) | **boots**; exactly one WARN line naming only the absent binding(s) | PROPOSAL |
| D-09 | mock | owner graph | S, P, G all bound | **boots**; zero WARN from this check | PROPOSAL |
| D-10 | real | owner graph | all bound; source record is the closed `NOT_REVIEWED` default (no boot-time read) | **boots**; gates answer closed at run time (`COUNSEL_NOT_REVIEWED` / `COUNSEL_BLOCKED`), never a boot failure | PROPOSAL boundary: wiring gap vs. absent legal record (P12-22 §4 default `NOT_REVIEWED` is legitimate) |

> **Note:** the P12-23 row fixes D-01, D-02 and D-03. D-04 to D-06 are the recommended fail-closed reading of "no `COUNSEL_RECORD_SOURCE` (and no payout route gate) is bound": a partial binding is still a wiring slip. They are **OPEN** for the PR-2 author and coordinator; if rejected, record which partial row is allowed and keep the test asserting that decision rather than deleting the case. D-07 to D-10 are boundary cases recommended so the assertion does not fire on the wrong process, does not demand a legal record, and does not warn twice.

## 4. Exact test cases (PROPOSAL; none written or run here)

Layers: **A** pure decision unit; **B** env predicate unit; **C** Nest DI module graph (real modules, stubbed heavy neighbours); **D** owner process boot (non-zero exit / one WARN line); **E** runtime gate exception fail-closed; **R** F-4 reproduction baselines (red-first evidence). Case IDs are stable names for the PR-2/PR-4 test files. File names below are PROPOSAL; exact owner process spec path is determined by P12-16 PR-4 (UNVERIFIED).

### 4.1 Acceptance map

| P12-23 row clause | Cases that prove it |
|---|---|
| A test proves it: real mode with no source bound exits non-zero at boot | `BOOT-A02`, `BOOT-A04`, `BOOT-C01`, `BOOT-C03`, `BOOT-C04`, `BOOT-D01` |
| real mode with the source bound boots | `BOOT-A05`, `BOOT-A10`, `BOOT-C02`, `BOOT-C10`, `BOOT-D02`, `BOOT-D04` |
| mock mode with none boots with one warning | `BOOT-A06`, `BOOT-A11`, `BOOT-C06`, `BOOT-C11`, `BOOT-D03` |
| a gate exception still fails the run closed | `BOOT-E01`, `BOOT-E02`, `BOOT-E03`, `BOOT-E04`, `BOOT-E05` |

### 4.2 A — pure decision unit (`src/commissions/counsel-boot-check.unit.spec.ts`, PROPOSAL; no Nest, no DB, no network)

Each case calls the pure decision function only and passes `mode` derived from the same predicate as `isReal()` (section 4.3 proves the env side).

| ID | Setup | Expected assertion |
|---|---|---|
| BOOT-A01 | real; pay mounted; G absent (S, P bound) — D-04 | `action: 'fatal'`; `problems` contains `PAYOUT_ROUTE_GATE_PORT`, not duplicate; no other problem |
| BOOT-A02 | real; owner graph; S, G, P absent — D-01 | `action: 'fatal'`; `problems` contains `COUNSEL_RECORD_SOURCE` and `PAYOUT_ROUTE_GATE_PORT` (and `CommissionPolicyService` when the policy slice is listed as a consumer); zero values/secrets in the strings |
| BOOT-A03 | real; collection mounted; P absent (S, G bound) — D-05 | `action: 'fatal'`; `problems` contains `CommissionPolicyService` |
| BOOT-A04 | real; any enforcing consumer mounted; S absent even with G and P marked bound — D-06 | `action: 'fatal'`; `problems` contains `COUNSEL_RECORD_SOURCE` |
| BOOT-A05 | real; owner graph; S, P, G bound — D-02 | `action: 'ok'`; `problems: []` |
| BOOT-A06 | mock; owner graph; S, P, G absent — D-03 | `action: 'warn'`; one de-duplicated `problems` list with S, G and P names each once; no throw |
| BOOT-A07 | mock; owner graph; S bound, G absent, P bound — D-08 | `action: 'warn'`; `problems` contains only the absent binding(s), e.g. `PAYOUT_ROUTE_GATE_PORT` only |
| BOOT-A08 | mock; owner graph; S, P, G bound — D-09 | `action: 'ok'`; `problems: []` (no warning) |
| BOOT-A09 | any mode; no enforcing consumer mounted; S/G/P absent — D-07 | `action: 'ok'`; `problems: []` (assertion does not apply to a governance-only process) |
| BOOT-A10 | real; owner graph; S, P, G bound; source record is `NOT_REVIEWED` default — D-10 | `action: 'ok'` (the decision takes no record); no boot-time read is part of the pure function |
| BOOT-A11 | mock; both `CommissionCollectionService` and `CommissionRateService` mounted and P absent — de-duplication | `action: 'warn'`; `problems` names `CommissionPolicyService` **once**, not once per consumer; total warning emitted once at the Nest layer (`BOOT-C06`, `BOOT-C11`) |

### 4.3 B — env predicate unit (`src/commissions/counsel-boot-check.unit.spec.ts` or the existing config spec, PROPOSAL; mutate `process.env`, restore in `afterEach`; no real secrets)

Each case sets only the mode variables (fake values) and checks `cfg().pspMode === 'real'` / `CommissionPolicyService.isReal()` (or the shared predicate) and the decision action with nothing bound. No payment provider credentials are needed because only the mode mapping is called; do not call `verifyProviderStartup` here.

| ID | Env fixture | Expected |
|---|---|---|
| BOOT-B01 | `PAYMENT_MODE=real`, `PSP_MODE` unset | predicate true → real branch → `fatal` when unbound (`D-01`) |
| BOOT-B02 | `PAYMENT_MODE=mock`, `PSP_MODE` unset | predicate false → mock branch → `warn` when unbound (`D-03`) |
| BOOT-B03 | `PAYMENT_MODE` unset, `PSP_MODE` unset | mock branch (`'sandbox-fake'`); never compare to the string `'mock'` |
| BOOT-B04 | `PAYMENT_MODE` unset, `PSP_MODE=real` | real branch (legacy alias) |
| BOOT-B05 | `PAYMENT_MODE` unset, `PSP_MODE=sandbox-fake` | mock branch |
| BOOT-B06 | `PAYMENT_MODE=mock`, `PSP_MODE=real` | mock branch — explicit `PAYMENT_MODE` wins (`env.ts:56-57`) |
| BOOT-B07 | `PAYMENT_MODE` unset, `PSP_MODE` set to any other non-empty value (e.g. a typo `reall`) | real branch (legacy rule: anything but `sandbox-fake` is real) → assertion fails closed when unbound |
| BOOT-B08 | each fixture of B-01 to B-07 | `CommissionPolicyService.isReal()` and the boot predicate agree in 7 of 7 (the assertion reuses the same predicate; no second env parse) |
| BOOT-B09 | `PAYMENT_MODE=REAL` (uppercase) | current code maps it to mock (`rawMode` compares the exact string `'real'`); pin this existing behaviour, do not change it here (finding F-4) |

### 4.4 C — Nest DI / module graph (`src/commissions/counsel-gate-boot.module-graph.unit.spec.ts`, PROPOSAL; `@nestjs/testing` pattern as in `pay-owner-port.module-graph.unit.spec.ts:40-54`)

Use real `CommissionsModule`/`PayModule` where possible and stub only DB-heavy neighbours (`PrismaService`, `OutboxService`, `CLINIC_LINK`, `COMMISSION_COLLECTOR`, etc.). Spy on `Logger.prototype.warn` (or the dedicated Logger) and count only lines from the boot check. Set mode via `process.env` before `mod.init()`; restore after.

| ID | Setup | Expected |
|---|---|---|
| BOOT-C01 | real mode; owner graph (Pay + commissions enforcement) compiled with **no** `COUNSEL_RECORD_SOURCE`, no `PAYOUT_ROUTE_GATE_PORT`; `mod.init()` | rejects/throws from init with stable code `COUNSEL_GATE_UNBOUND` (PROPOSAL name) and the missing names; no `mod.get(...)` called and no serving; message has no env values or payload |
| BOOT-C02 | real mode; owner graph with a stub `COUNSEL_RECORD_SOURCE` whose `counselFor`/`disclosureFor` return the closed defaults and whose `stamp` returns 0, plus the real module gate providers; `mod.init()` | resolves; `mod.get(PAYOUT_ROUTE_GATE_PORT)` is defined; with the Prisma stub answering `marketOfOrg` (`DEFAULT_MARKET` on empty rows), `blockedReason('org_alpha', 'paymob')` returns `COUNSEL_NOT_REVIEWED` (source actually consulted); zero boot-check WARN; stub source not called during init (see C10) |
| BOOT-C03 | real mode; container with `PayService` and no `PAYOUT_ROUTE_GATE_PORT` provider (S bound); `mod.init()` | rejects; message names `PAYOUT_ROUTE_GATE_PORT` (D-04) |
| BOOT-C04 | real mode; container with `CommissionCollectionService` but `CommissionPolicyService` provider removed (S bound); `mod.init()` | rejects; message/DI error names `CommissionPolicyService` (D-05) |
| BOOT-C05 | real mode; container with `CommissionRateService` but `CommissionPolicyService` removed; `mod.init()` | rejects naming `CommissionPolicyService` if D-05 covers the rate view; otherwise recorded OPEN with the degraded behaviour asserted in `BOOT-R03` |
| BOOT-C06 | mock mode; owner graph; nothing bound; `mod.init()` | resolves; `Logger.warn` called **exactly once** for the root cause; one line includes the stable code, the missing binding names and the word mock; no error thrown |
| BOOT-C07 | mock mode; owner graph; S bound, G absent, P bound; `mod.init()` | resolves; exactly one WARN line naming only the absent binding(s), not S or P |
| BOOT-C08 | mock mode; owner graph; S, P, G all bound; `mod.init()` | resolves; **zero** boot-check WARN lines |
| BOOT-C09 | real mode; governance-only composition (no `PayService`, no `CommissionCollectionService`, no `CommissionRateService`), no S/G; `mod.init()` | resolves; zero boot-check WARN/fatal (the assertion is scoped to mounted enforcing consumers, D-07) |
| BOOT-C10 | real mode; owner graph with a stub `COUNSEL_RECORD_SOURCE` whose every method throws if called; `mod.init()` | resolves (boot checks binding only; 0 stub calls at init); the first gate call then throws/rejects at run time, never returns allowed — see `BOOT-E01`/`BOOT-E03` |
| BOOT-C11 | mock mode; owner graph; both collection and rate services mounted without policy; spy Logger | resolves; exactly one WARN line total even though two consumers observe the same gap (de-dup, D-03/D-08) |

### 4.5 D — owner process boot (Marketplace/owner composition, P12-16 PR-4; exact spec path UNVERIFIED — PROPOSAL `apps/api/test/counsel-boot.int.spec.ts` or the owner entry smoke harness)

Spawn the real owner entry in a child process with a synthetic fixture environment and assert exit status/log lines. `PAYMENT_MODE=real` alone also enters the existing provider startup validation in `service-bootstrap.ts:60-68`; the harness must neutralise unrelated provider-startup checks (stub them or use the owner entry's composition check in isolation) so a missing payment credential cannot mask or mimic the counsel failure. No real credentials: fixture values only. Timeouts are ESTIMATE (30 s) until measured.

| ID | Setup | Expected |
|---|---|---|
| BOOT-D01 | real owner entry; `PAYMENT_MODE=real`; no `COUNSEL_RECORD_SOURCE` bound and no `PAYOUT_ROUTE_GATE_PORT` provider | child exits **non-zero** (expected exit code 1 via the `runService` catch, `service-bootstrap.ts:82-84`, or the owner entry wrapper); captured output contains `COUNSEL_GATE_UNBOUND` and the missing binding names; no "listening" line; completes inside the timeout (ESTIMATE) |
| BOOT-D02 | real owner entry; `PAYMENT_MODE=real`; source bound to a fixture provider returning the closed defaults; gate providers present | child boots (init resolves and the entry's ready/listening line appears); zero boot-check WARN; `PAYOUT_ROUTE_GATE_PORT` resolvable (probe injection or startup log if provided) |
| BOOT-D03 | mock owner entry; no bindings | child boots and serves; captured logs contain **exactly one** boot-check WARN line with the missing names; the existing mock decision stays allowed (`gateDecision` returns `MOCK_MODE` when `real=false`, `commission-policy.ts:122`; `payoutRouteBlock` returns null while `!isReal()`) — the warning does not block mock money |
| BOOT-D04 | real owner entry; source bound; fixture source returns `NOT_REVIEWED` default | child boots (no fatal); first `runPayouts` holds the released deposit with `COUNSEL_NOT_REVIEWED` and creates 0 Payout rows and 0 ledger postings; `runForOrg` returns `COUNSEL_BLOCKED` and creates 0 commissionRun rows — legal default closed at run time, not at boot (D-10) |
| BOOT-D05 | Marketplace/governance-only process (after the unmount; no Pay engine, no commissions enforcement slice), real or mock, no source | not stopped by this assertion: boots without S; zero boot-check WARN from this check (unrelated startup gates may still apply — assert only the counsel outcome) (D-07) |
| BOOT-D06 | mock owner entry; partial gap (S bound, G absent) | child boots; exactly one WARN line naming only `PAYOUT_ROUTE_GATE_PORT`; no S name in the warning (D-08) |

### 4.6 E — runtime gate exception still fails closed (row clause 4; library unit with fakes, optional Marketplace integration on a fixture DB)

These cases pin that adding a boot assertion does not catch, swallow or convert a gate exception into "allowed". They can be written against the existing services with fake ports/sources now (red/green independent of the new token), and re-run after PR-2 with the real providers.

| ID | Setup | Expected assertion |
|---|---|---|
| BOOT-E01 | `PayService.runPayouts` in real mode (`isReal()` true); one CAPTURED released deposit with `payoutId: null`; `PAYOUT_ROUTE_GATE_PORT.blockedReason` rejects with `Error('gate down')` at `pay.service.ts:811` | `runPayouts` rejects (not returned as `heldBack`); 0 `payout` rows; 0 ledger postings; `paymentIntent.payoutId` stays null; no write starts before the gate loop (`:807-817` precedes `:829-841`); a second call invokes the gate again (the memo at `:810-812` is not poisoned by the throw) |
| BOOT-E02 | control: same as E01 with the gate resolving a reason string | `runPayouts` resolves; the deposit is in `heldBack` with that `reason`; 0 payout rows; no ledger postings (existing hold behaviour, unchanged) |
| BOOT-E03 | `CommissionCollectionService.runForOrg` in real mode; `policy.gate` rejects at `commission-collection.service.ts:78` (or the source throws inside the real policy) | `runForOrg` rejects; 0 `commissionRun` rows; claims remain `UNCOLLECTED`; `runDue` captures it as `{ orgRef, status: 'ERROR', detail }` for that org (`:50`) and continues with other orgs; 0 `COUNSEL_BLOCKED` timeline rows (`noteBlocked` at `:79` runs only on an explicit denied decision, not on an exception) |
| BOOT-E04 | control: same as E03 with `gate` resolving `{ allowed: false, reason: 'COUNSEL_NOT_REVIEWED' }` | returns `{ status: 'COUNSEL_BLOCKED', detail }`; exactly one `COUNSEL_BLOCKED` timeline row for the period (dedupe in `noteBlocked`, `:101-106`); 0 `commissionRun` rows (existing behaviour) |
| BOOT-E05 | rate path: `policy.providerFacing` rejects → `CommissionRateService.partnerView` (`:155`); `policy.stamp` rejects → `viewVersion` (`:176`) / `syncChangedViews` (`:187` loop) | `partnerView` rejects (no success response missing `disclosure`/`counsel`); `viewVersion` rejects; direct `syncChangedViews()` rejects; the interval wrapper (`:37`) logs a WARN and queues 0 push events — never a silent allowed/empty success. Not a money gate; listed because it shares the optional `policy` injection |

### 4.7 R — F-4 reproduction baselines (write first in PR-2 as red evidence; STATIC reading now)

These are not acceptance checks that keep passing after the fix; they document the current fail-open path and become the red-first baseline for PR-2. They show precisely what an owner wiring slip would do today.

| ID | Setup | Current behaviour (STATIC, expected red before the fix) |
|---|---|---|
| BOOT-R01 | `PayService` constructed with `routeGate` undefined (the `@Optional()` constructor argument omitted), real mode, one released deposit | `runPayouts` skips `:809-814` and proceeds to the payout write at `:829-841` — unchecked payout is possible with no gate bound (F-4) |
| BOOT-R02 | `CommissionCollectionService` constructed with `policy` undefined, real mode, an org with due eligible claims | `runForOrg` skips `:77-80` and reaches the run transaction at `:83` — a run is planned and executed without the counsel check (F-4) |
| BOOT-R03 | `CommissionRateService` constructed with `policy` undefined, outbox present, jobs enabled | `partnerView` returns a body with **no** `disclosure` and **no** `counsel` (`:166`), `viewVersion` gets `0` from the policy term (`:176`), `syncChangedViews()` returns `{ queued: 0 }` (`:182`), and `onModuleInit` schedules no 15-minute tick (`:37`) — silent read-path degradation, both modes |

## 5. Existing tests that must remain green unchanged (STATIC list)

- backend-components `src/commissions/commission-policy.unit.spec.ts` — pure `gateDecision` matrix: mock always allowed (`MOCK_MODE`), default `NOT_REVIEWED` blocks every real mode/route with a reason, REJECTED blocks all, APPROVED/APPROVED_WITH_CONDITIONS list behaviour (lines 29-50). No change.
- backend-components `src/commissions/commission-collect.unit.spec.ts`, `commission-rate.unit.spec.ts`, `commission-defaults.unit.spec.ts` — unchanged.
- Marketplace `apps/api/test/commission-policy.int.spec.ts` (16 `it` cases at `fc3c6bd5`): in particular real mode blocked without sign-off (`:87-99`), REJECTED/NOT_IN_APPROVED_LIST vs approved mode (`:101-114`), fallback mode gating (`:116-122`), payout/settlement route port same answer as the gate (`:124-134`), per-market and effective-dated cases (`:135-151`), disclosure/version push (`:152-182`), and the Integrations Control Center block (`:223-232`, P12-21 keeps it working). The new boot tests are additive; none of these expectations changes.
- Existing owner-port tests showing the boot-assertion test style: `src/pay-owner-port/pay-owner-local-route.unit.spec.ts:99-107`, `src/pay-owner-port/pay-owner-port.module-graph.unit.spec.ts:40-54,94-99`. No change.

## 6. Harness notes and pitfalls (STATIC from the code read)

1. **`cfg()` is lazy** (`common/config.ts:6-7`): tests must set `process.env.PAYMENT_MODE`/`PSP_MODE` before calling `cfg().pspMode` or `mod.init()`, and restore both in `finally`/`afterEach` (the pay-owner-port tests show the save/restore pattern, `pay-owner-port.module-graph.unit.spec.ts:40-53`). Never cache a mode boolean computed before the env change.
2. **Mock value is `'sandbox-fake'`**, not `'mock'` (`config.ts:37`); use `=== 'real'` exactly as `isReal()` does. Do not write a second mode parser in the assertion.
3. **Existing integration tests simulate real mode with a spy** on `isReal()` (`commission-policy.int.spec.ts:25`: `jest.spyOn(c.get(CommissionPolicyService), 'isReal').mockReturnValue(on)`). The boot assertion runs at init from the env and must not be tested through that spy; conversely flipping the spy after boot must not retroactively require a re-boot (the runtime gates still use `isReal()`).
4. **Process-level tests must not use real payment credentials.** `PAYMENT_MODE=real` also makes the existing provider startup validation run (`service-bootstrap.ts:60-68`: `bootChannelConfig`, `logProviderStartup`, `assertHostConfig`, provider/peer assertions). In the owner harness, isolate or stub those unrelated checks so the non-zero exit is provably the counsel assertion (message/code assertion in `BOOT-D01`). Unit/DI tests stop at the decision/predicate and need no provider config.
5. **Exactly one WARN per boot**: count warnings emitted by the new check (spy on `Logger.prototype.warn` or the dedicated `Logger` instance), not framework logs. With no binding the warning is one aggregated line, not one per missing token and not one per consumer (`BOOT-A11`, `BOOT-C06`, `BOOT-C11`).
6. **No boot-time data call**: the assertion checks binding presence only. Staleness, missing, deleted or unparsable snapshots are runtime fail-closed cases owned by P12-22 §3.5/§4 and its tests; `BOOT-C10` pins that a bound-but-throwing source does not get called at init and fails closed on first use. If PR-2 chooses to probe the source at boot, this expectation is the one to revisit (OPEN).
7. **No new flag or switch**: selection is by composition root, as P12-22 section 7 requires; the assertion reads the existing `cfg().pspMode`, and the mock WARN is not an opt-in switch.
8. **Library unit project vs process test**: `jest.config.js` unit project only matches `src/**/*.unit.spec.ts` (no DB); the non-zero exit tests belong to the owner composition (Marketplace/owner) harness where the process wrapper exists. A library test can prove `mod.init()` rejects but cannot prove the process exit code by itself.

## 7. Findings and open items for the coordinator / PR-2 author

- **F-1 (STATIC, dependency confirmed):** `COUNSEL_RECORD_SOURCE` and the P12-22 enforcement/governance split are not in backend-components at `e1b680de` or `362001a0`. P12-23's test cases can only be written green against P12-22 PR-1 (port and slice split) and PR-2 (assertion, replica source); this note pre-specifies them. The owner composition half needs P12-16 PR-4. No code change here.
- **F-2 (OPEN, wording):** the P12-23 row's "no `COUNSEL_RECORD_SOURCE` (and no payout route gate) is bound" does not say what a **partial** binding does. D-04 to D-06 recommend: any mounted enforcing consumer missing its gate is fatal in real mode; the source is required whenever an enforcing consumer is mounted; only a composition with no enforcing consumer is exempt (D-07). The PR-2 author/coordinator should accept or amend these rows explicitly; the tests should pin whichever decision is taken.
- **F-3 (STATIC, third site):** `CommissionRateService`'s optional `policy` is not a money gate, but with it absent the provider view loses `disclosure`/`counsel` and the view version ignores counsel/disclosure changes in both modes (`commission-rate.service.ts:155,166,176,182,37`). The boot assertion should cover it when the rate service is mounted (D-05 for Rate, `BOOT-C05`, `BOOT-E05`); if the coordinator wants P12-23 limited to the two money gates, keep `BOOT-R03` as an OPEN read-path defect instead of silently dropping it.
- **F-4 (STATIC, existing predicate nuance, not changed here):** `rawMode` treats a legacy non-empty `PSP_MODE` other than `sandbox-fake` as real, including typos, while an uppercase `PAYMENT_MODE=REAL` falls to mock (`common/providers/env.ts:55-67`, `common/config.ts:36-37`). The assertion inherits this by reusing `cfg().pspMode === 'real'`; tightening the env parser is a separate change/decision. `BOOT-B06`, `BOOT-B07`, `BOOT-B09` pin the current behaviour.
- **F-5 (STATIC, scope guard):** other `@Optional` injections in the same constructors are not counsel gates (section 1.4); do not convert them to required dependencies in P12-23. `COUNSEL_GATE_PORT` in Marketplace's Integrations Control Center (`integrations-center.service.ts:25,38`) is display-only and belongs to P12-21; it must not be folded into the owner boot assertion.
- **F-6 (STATIC, existing infrastructure):** a library `mod.init()` rejection alone does not make a process exit non-zero; the exit code comes from the entry wrapper (`service-bootstrap.ts:82-84` pattern) that P12-16 PR-4 must use for the owner entry. The owner composition file does not exist at Marketplace `fc3c6bd5`: **UNVERIFIED**, and the exact test path for group D is left to PR-4; the required observable outcomes in D-01 to D-06 do not depend on that path.
- **F-7 (scope):** the assertion checks wiring only. It does not replace the runtime fail-closed rules for missing, deleted, empty, unparsable or stale snapshots (P12-22 §3.5/§4) and must not treat a bound source returning the default `NOT_REVIEWED` record as a boot failure (`BOOT-D04`): that is the closed default, not a wiring gap. A real-mode owner with a bound source boots and then holds/block real gates until a validated counsel record exists.

## 8. Class F and legal values

Every counsel value and every disclosure text is class F (professional validation) and stays INACTIVE until validated: status, reviewer name, document id, review date, conditions, approved collection modes and payout routes, disclosure wording, and any amount, rate, window, reserve or hold around commissions. This note decides, sets, defaults, exposes and proposes **none** of them. All fixtures named here (`COUNSEL_DEFAULT` / `NOT_REVIEWED`, reason codes `COUNSEL_NOT_REVIEWED`, `COUNSEL_BLOCKED`, `MOCK_MODE`) are existing code constants/reason codes, not legal values. The boot assertion is class A (engineering) and touches no legal value.

## 9. Not claimed

STATIC read only; nothing was run, built, deployed, flagged or merged. Line numbers are at backend-components `e1b680de` = `362001a0` for the six files in the Inputs list (0 diff hunks) and at Marketplace `origin/main` `fc3c6bd5` where cited. `COUNSEL_RECORD_SOURCE` and the P12-22 slices are a PROPOSAL not yet in code; owner composition file and test paths for group D are UNVERIFIED until P12-16 PR-4; the 30 s process timeout and any size/effort statements are ESTIMATE. No relation is removed, no AH-C2 criterion is MET, no gate, flag or launch guard is touched. Evidence labels used: STATIC, PROPOSAL, ESTIMATE, UNVERIFIED, OPEN; no DEPLOYED, no TESTED.
