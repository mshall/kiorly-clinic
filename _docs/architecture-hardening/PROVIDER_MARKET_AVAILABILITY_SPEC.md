# Provider Market Availability (PMA): audit and specification (D-AR, AH-C3 slice 2)

Author: W481 (coordinator `claude-coordinator`), 26 Dec 2026. Status of this page: **SPEC, docs only. Nothing here is built, tested, merged or deployed.**
Founder decision: D-AR approved 26 Dec 2026 with architectural extensions (summary in the founder unified directive; register row D-AR in `FOUNDER_PENDING_DECISIONS.md`). Approval is not implementation.
Evidence labels: CODE-READ (read at the cited path on `origin/main` of the named repo on 26 Dec 2026), MEASURED (command output), SPEC (a design decision made here), UNVERIFIED (not run).

## 0. Hard constraints (from the decision, restated as testable rules)

| # | Rule | Enforced by (section) |
|---|---|---|
| H1 | Standalone provider availability is NOT derived from the Marketplace `market.<cc>.live` LAUNCH_LOCKED flag, and NOT only from the existence of LIVE provider supply | 3, 4, 9 |
| H2 | No LAUNCH_LOCKED flag is created, seeded, renamed or modified; no equivalent "launch" signal is derived or stored by the provider | 4.5, 12 (T7) |
| H3 | Standalone availability never auto-activates Marketplace acquisition, discovery or booking | 5, 6 |
| H4 | Standalone Business operates before the Marketplace is launched and while the Marketplace is down; no synchronous Marketplace request decides standalone availability | 6, 8, 12 (T1, T6) |
| H5 | Restricted operations fail closed when authoritative eligibility is unknown; unrelated standalone functions stay available when safe | 8 |
| H6 | Restrictive security/compliance/legal never overridden by a less restrictive lower level; operational enablement never bypasses legal or commercial authorization | 4 |
| H7 | No new cross-product database access | 7, 12 (T8) |
| H8 | Control Center: RBAC and audit on every change; extend the existing Control Center, no parallel platform | 9 |

## 1. Audit of what already answers "is this provider/market available" (CODE-READ)

Repos: provider-services (`PS`, `origin/main` 3a3bff2), backend-components (`BC`, 0.16.1, `2f28e24`), marketplace (`MP`), contracts, provider-sites, business-mobile.

| Capability found | Where | What it does today | Verdict |
|---|---|---|---|
| AH-C3 slice 1, provider-owned availability handle (PR 109, `75256681`) | PS `apps/api/src/marketplace-bridge/provider-availability.ts`, bound in `marketplace-bridge.module.ts` line 39 when the marketplace does not serve `availability` | `publicDecision(market)` and `assertBookingOpen(market)`: OPEN/bookable iff `provider.count({market, status:'LIVE'}) > 0`, else `PRELAUNCH` / 503 `MARKET_NOT_OPEN`, `source:'provider-owned'` | **EXTEND then replace body.** It is supply-only: exactly what D-AR forbids as the sole input. Keep the handle shape (port contract) and the unit spec as the regression baseline; supply becomes one input fact (section 4.2) |
| `MarketService` (`assertLive`, `isLive`, `liveMarkets`, `known`) | BC `src/market/market.service.ts`; consumers in PS: `booking/booking.service.ts:237`, `catalog/catalog.controller.ts:67`, `catalog/catalog.service.ts:213` and `:386`, `waitlist/waitlist.service.ts:55`, `partner-onboarding/partner-onboarding.service.ts:337` (`market_pack` item) | When the signed port `service-handle-marketplace` is remote (`isPortRemote`), every call is a **synchronous signed request to the Marketplace** (`SVC.marketState`, fail closed); otherwise it evaluates the local `market.<cc>.live` flag through `FlagsService` (404 `MARKET_UNKNOWN` when no definition exists in the provider DB) | **GAP and the main `market.<cc>.live` consumer.** Five PS call sites. Each is classified in section 6.3 (some stay Marketplace-gated, some move to PMA) |
| `market.<cc>.live` definition | MP `apps/api/src/growth/markets/market-onboarding.service.ts:115` (`class:'LAUNCH_LOCKED'`, `launchLocked:true`, "human gate"); BC `src/control-plane/flag-catalogue.ts:427` (`market.eg.live`, LAUNCH_LOCKED); gate id `MARKET-PACK-CERT` in `gate-catalogue.ts:126` | Marketplace-owned human gate | **Do not touch.** PMA never reads, writes, mirrors or names it |
| Signed flag snapshot consumer (W218/W453) | BC `@kiorly/platform/flag-snapshot` (`docs/FLAG_SNAPSHOT_CONSUMER.md`); PS `provider-flag-snapshot/*` (cache states COLD/FRESH/STALE/EXPIRED, poll breaker 3 failures then 5 min probe, 24 h bound, 72 h hard validity, 8 s timeout, anti-rollback, sticky OFF, persisted LKG, HMAC product key) | Verified local projection with stale detection for flags | **REUSE the pattern and the cache-state vocabulary; do not reuse the flag payload.** PMA gets its own versioned snapshot type (section 7) built on the same store, signature, anti-rollback and breaker code paths where the shared module exposes them (write once rule: extend the BC module through an additive entry, never copy) |
| Onboarding readiness | PS `partner-onboarding/partner-onboarding.service.ts` (items `flags`, `market_pack`, duplicates), `government-registry-gate.ts` | Readiness checklist per applicant; `flags` reads launch-locked gate evidence via `FlagsService`; `market_pack` is `MARKET_LIVE` from `MarketService.isLive` | **EXTEND.** `market_pack` for PROVIDER_ONBOARDING mode must read country enablement from PMA, not marketplace live. Government registry gate and flag items stay as compliance/capability inputs |
| Provider site publishing gates | PS `provider-sites/governance/gate.ts` (practitioner affiliation gate), site plans/domains `provider-domains/*` | Per-site governance gates; no market-level availability check found | **GAP (adopter).** Site publish (`PUBLIC_PROVIDER_WEBSITE`) must ask PMA for `SITE_PUBLISH` and `PUBLIC_SITE_READ`; adoption is a separate unit/REQUEST to the sites owner |
| Entitlements and plans | PS `provider-entitlements/*` (plan matrix, `entitlements.guard.ts`), `docs/PROVIDER_ENTITLEMENTS_CONTRACT.md`; provider domains behind `PROVIDER_DOMAINS_ENABLED` | Commercial entitlements for site/domain features | **REUSE** as the provider-owned source of the `commercialAuthorization` dimension where a commercial plan applies. Not a Marketplace launch signal |
| Marketplace-facing availability port | PS `provider-ports/provider-port-handlers.ts` (`availabilitySummary` -> `SVC.availability.publicDecision`; unknown market-live flag => PRELAUNCH, 503 without handle); BC `common/ports/availability.port.ts` (`AVAILABILITY_DECISIONS`) | Answers the Marketplace's question over the signed port | **KEEP unchanged for Marketplace callers.** The handle body gains PMA inputs; the wire shape does not change in slice 2 (additive fields only) |
| Degraded stand-ins | PS `marketplace-bridge/degraded-handle.ts`, `marketplace-bridge.module.ts` (`AVAILABILITY_DECISIONS` deny, `MarketOnboardingPlan` empty) | 503 `MARKETPLACE_HANDLE_UNAVAILABLE` when the Marketplace does not serve a handle | Unchanged. PMA removes the standalone dependence on them for availability only |
| Control Center plumbing | BC `src/auth/control-center-*.ts` (enablement, JIT, markets env, kill-switch path), `control-plane/*`; MP `apps/ops` is the admin web app (CODE-READ file names only); PS admin routes pattern `admin/provider-domains/commercial/*` (platform staff, super roles with fresh MFA step-up) | RBAC by role assignment and market, JIT access, audit | **EXTEND.** One new section of the existing Control Center; host app confirmed by CODE-READ at unit U6 (open item OI-1) |
| Consumers outside PS | provider-sites, business-mobile, contracts | grep for `marketsLive`, `market.*.live`, `MARKET_NOT_LIVE`, `bookingOpen` on `origin/main`: only the flag catalogue entry in contracts `src/generated/flags.ts` (a pattern note). No consumer | **No adaptation needed now.** Mobile/sites adopt PMA through the evaluator result (section 5) later |
| Business-without-Marketplace measurement (W454) | Clinic `_docs/separation/BUSINESS_WITHOUT_MARKETPLACE_MEASUREMENT_2026-12-25.md` | Clinic/Pharmacy/Lab/Dental/Radiology journeys green with no Marketplace sockets; Marketplace-absent run with provider-services, sites and the edge (journeys S10, S11) still open | **REUSE as the acceptance harness base** (test T1 extends it). Standalone end-to-end for the whole Business stack is NOT proven (UNVERIFIED) |

Summary: provider-services has a supply-only handle (extend) and still depends on a synchronous Marketplace request through `MarketService` for five call sites (gap). No provider-side policy store, no precedence engine, no suspension/maintenance/emergency dimension, no projection beyond flags, no Control Center screen exist for market availability.

## 2. Scope split: what PMA decides and what it never decides

- PMA decides, for a context, whether a **provider-side operation** is allowed. It is provider-owned (provider-services owns the policy store and the Control Center section).
- PMA never decides Marketplace launch. For Marketplace modes (`MARKETPLACE_DISCOVERY`, `MARKETPLACE_BOOKING`, `COMMERCIALLY_LAUNCHED_MARKETPLACE`) PMA answers only "is this provider/org/branch/capability provider-side eligible to be exposed", and returns `ELIGIBLE_PENDING_MARKETPLACE_AUTHORIZATION`. The Marketplace combines that answer with its own gate. PMA does not read, cache, mirror or compute the Marketplace launch state, so no equivalent launch signal exists on the provider side (H1, H2, H3).
- Provider-side eligibility is monotone: removing PMA inputs can only narrow what is exposed to the Marketplace, never widen it.

## 3. Dimensions

### 3.1 Scope axes (where a policy row applies)
`global` > `country` > `region` > `product` > `providerOrg` > `branch` > `capability` (increasing specificity). A row names the axes it constrains; unnamed axes mean "any".
Products: `CLINIC`, `NURSE`, `PHARMACY`, `LAB`, `DENTAL`, `RADIOLOGY`, `PROVIDER_SITE`, `BUSINESS_MOBILE` (extensible catalogue owned by contracts).
Capability: stable string from the provider capability registry (for example `booking.internal`, `site.publish`, `rx.dispense`, `payments.collect`, `onboarding.submit`).

### 3.2 Condition dimensions (what is evaluated)

| Dimension | Type | Source of truth | Who can set it |
|---|---|---|---|
| `supplyReadiness` | FACT (derived) | Provider-owned counts: LIVE providers, active branches, active capability instances in the scope (slice 1 logic becomes this fact) | nobody (derived); policy may set a minimum threshold |
| `providerProductAvailability` | ENABLEMENT | Product switch for the scope | Control Center `PMA_OPERATOR` |
| `countryEnablement` | ENABLEMENT | Country/region policy row | Control Center `PMA_OPERATOR` (loosening needs maker-checker, 9.2) |
| `capabilityReadiness` | FACT + threshold | Verified capability registry/onboarding records (provider-owned) | records are evidence; config sets only the required level |
| `complianceEligibility` | RESTRICTIVE FACT | Verified compliance records (government registry gate result, document verification) | evidence only; a missing record = NOT_ELIGIBLE |
| `licensingEligibility` | RESTRICTIVE FACT | Verified licence record, validity window, issuing scope | evidence only |
| `operationalSuspension` | RESTRICTIVE | Suspension row for org/branch/capability | `PMA_OPERATOR` (restrict) |
| `maintenanceMode` | RESTRICTIVE | Time-boxed maintenance window row | `PMA_OPERATOR` |
| `emergencyDisablement` | RESTRICTIVE, sticky | Emergency row, scope any level | `PMA_EMERGENCY` (restrict, one person); lifting needs two people |
| `commercialAuthorization` | AUTHORIZATION | Provider-owned plan/contract/entitlement where the operation is commercial (entitlements module). Marketplace commercial launch is NOT a provider dimension | entitlement owners (existing); read-only here |

`supplyReadiness` and the FACT dimensions can only make an answer more restrictive or satisfy a requirement; they can never grant what a RESTRICTIVE or AUTHORIZATION dimension denies (H6, T2, T3).

## 4. Policy model, precedence, evaluation

### 4.1 Policy schema (SPEC; wire schema lives in kiorly-contracts)
```
ProviderAvailabilityPolicy {
  policyId: uuid            // stable id of the logical policy
  version: int              // per policyId, monotonic
  setVersion: int64         // global monotonic version of the whole policy set (the projection version)
  scope: { country?: ISO3166-1 alpha-2; region?: string; product?: Product; providerOrgId?: string; branchId?: string; capability?: string }
  level: 'GLOBAL'|'COUNTRY'|'REGION'|'PRODUCT'|'PROVIDER_ORG'|'BRANCH'|'CAPABILITY'   // derived from scope, validated
  dimension: 'COUNTRY_ENABLEMENT'|'PRODUCT_AVAILABILITY'|'SUPPLY_THRESHOLD'|'CAPABILITY_REQUIREMENT'|'COMPLIANCE_REQUIREMENT'|'LICENSING_REQUIREMENT'|'SUSPENSION'|'MAINTENANCE'|'EMERGENCY'|'COMMERCIAL_REQUIREMENT'
  modes: OperatingMode[]    // which operating modes the row applies to (never empty, never implicit)
  operationClasses?: OperationClass[]   // narrows; absent = all classes of those modes
  effect: 'ENABLE'|'DENY'|'REQUIRE'     // REQUIRE adds a requirement (a threshold or an evidence kind)
  params?: object           // typed per dimension (min supply, evidence kind, window start/end, maintenance message key)
  effectiveFrom: instant; effectiveTo?: instant      // effective-dated
  status: 'ACTIVE'|'RESCINDED'|'DRAFT'
  reasonCode: ReasonCode    // from the catalogue (4.4), required
  authorRef, approverRef?, approvalRef?, createdAt   // audit; no PHI, no free text with personal data
}
```
Rows are append-only. A change is a new `version`; a withdrawal is a `RESCINDED` version. `setVersion` increments on every committed change and is what projections track.

### 4.2 Evaluation inputs
`context = { country, region?, product, providerOrgId?, branchId?, capability?, mode, operationClass, at }` plus local facts (supply counts, compliance/licence/capability records, commercial entitlement) read from the evaluating service's OWN store or the PMA snapshot facts section. No Marketplace input exists.

### 4.3 Precedence (deterministic)
1. Select rows: `status=ACTIVE`, latest `version` per `policyId`, `effectiveFrom <= at < effectiveTo`, scope matches the context, `modes` contains `mode`, `operationClasses` absent or contains the class.
2. Group by dimension.
3. **RESTRICTIVE dimensions** (`SUSPENSION`, `MAINTENANCE`, `EMERGENCY`, `COMPLIANCE_REQUIREMENT`, `LICENSING_REQUIREMENT`) and the facts they require: any applicable DENY or unmet REQUIRE at ANY level denies. A lower (more specific) level cannot lift a higher-level restriction; a restriction is lifted only by rescinding the row at the level that set it. The result lists every restricting row (reason codes), not just the first.
4. **ENABLEMENT dimensions** (`COUNTRY_ENABLEMENT`, `PRODUCT_AVAILABILITY`): the most specific level that has an explicit ENABLE/DENY wins, subject to step 3. A region/org/branch ENABLE may override a country-level DENY of an ENABLEMENT dimension only in modes `RESTRICTED_PILOT` and `INTERNAL_TESTING` (the allow-list case); in every other mode the country DENY holds. If no row exists at the country level for a mode beyond `INTERNAL_TESTING`, the result is `COUNTRY_NOT_ENABLED` (default deny). More specific levels with no row inherit.
5. **AUTHORIZATION** (`COMMERCIAL_REQUIREMENT`): evaluated after steps 3 and 4; an ENABLE at any level never satisfies it; only the verified entitlement/contract fact does.
6. **FACT thresholds** (`SUPPLY_THRESHOLD`, `CAPABILITY_REQUIREMENT`): REQUIRE rows are conjunctive (all must hold). Supply thresholds apply only where a row requires them; having supply alone never produces AVAILABLE.
7. Tie-break within one level and dimension: later `effectiveFrom`, then higher `version`, then lexicographic `policyId`. The order is total, so the same inputs always give the same output (T4 property test).
8. Final: `AVAILABLE` only if steps 3 to 6 all pass for the exact mode and class. Otherwise `UNAVAILABLE` (with codes) or `AVAILABLE_RESTRICTED` when the policy defines a narrower permitted operation set for that scope.

Precedence summary table (the test matrix T4 is generated from it):

| Situation | Outcome |
|---|---|
| Global DENY (compliance), branch ENABLE | DENY (restrictive wins, H6) |
| Country DENY enablement, org ENABLE | ENABLE only in `RESTRICTED_PILOT` / `INTERNAL_TESTING`; DENY in every other mode; always DENY if the country row is `SUSPENSION` or `EMERGENCY` |
| Org suspension, capability ENABLE | DENY |
| Maintenance on product, capability ENABLE | DENY for write classes; read classes per 8.2 |
| Two ENABLEMENT rows same level | later `effectiveFrom`, then higher `version`, then `policyId` |
| ENABLE at all levels, licence missing | DENY `LICENSE_NOT_VERIFIED` |
| ENABLE at all levels, commercial entitlement missing | DENY `COMMERCIAL_NOT_AUTHORIZED` |
| Supply present, no country row | DENY `COUNTRY_NOT_ENABLED` |
| Everything passes, mode is a Marketplace mode | `ELIGIBLE_PENDING_MARKETPLACE_AUTHORIZATION` |

### 4.4 Result contract (evaluation output)
```
EffectiveAvailability {
  effectiveAvailability: 'AVAILABLE'|'AVAILABLE_RESTRICTED'|'UNAVAILABLE'|'UNKNOWN_FAIL_CLOSED'|'ELIGIBLE_PENDING_MARKETPLACE_AUTHORIZATION'
  scope: { country, region?, product, providerOrgId?, branchId?, capability?, mode, operationClass }   // the context actually decided
  reasonCodes: ReasonCode[]            // all that contributed, ordered by precedence step
  sourcePolicyVersion: int64           // setVersion of the policy set used
  lastEvaluationTime: instant
  restrictions: { kind, params }[]     // for AVAILABLE_RESTRICTED or maintenance windows (for example read-only until T)
  retryability: { retryable: bool, kind: 'NONE'|'AFTER_PROJECTION_REFRESH'|'AFTER_WINDOW'|'AFTER_CONDITION_FIXED', retryAfterSeconds?: int }
  projection: { cacheState: 'FRESH'|'STALE'|'EXPIRED'|'COLD'|'LOCAL_ONLY', ageSeconds: int }
}
```
Reason code catalogue (contracts enum; minimal first set): `COUNTRY_NOT_ENABLED`, `PRODUCT_NOT_AVAILABLE`, `CAPABILITY_NOT_READY`, `SUPPLY_BELOW_THRESHOLD`, `COMPLIANCE_NOT_ELIGIBLE`, `LICENSE_NOT_VERIFIED`, `OPERATIONAL_SUSPENSION`, `MAINTENANCE_MODE`, `EMERGENCY_DISABLED`, `COMMERCIAL_NOT_AUTHORIZED`, `POLICY_UNKNOWN_FAIL_CLOSED`, `PROJECTION_STALE_RESTRICTED`, `PROJECTION_EXPIRED`, `MARKETPLACE_AUTHORIZATION_PENDING`, `MODE_NOT_ALLOWED_FOR_OPERATION`. Codes carry no PHI and no policy internals beyond ids.

### 4.5 Operating modes (not interchangeable)
Each operation declares exactly one mode; a policy row lists the modes it applies to; a mode never implies another.

| Mode | Purpose | Required inputs (beyond restrictive checks) | Marketplace involved? |
|---|---|---|---|
| `INTERNAL_TESTING` | staff/TEST accounts, synthetic data | `PRODUCT_AVAILABILITY` for the TEST org | no |
| `PROVIDER_ONBOARDING` | applicant onboarding and verification | country enablement for onboarding, capability requirement | no |
| `STANDALONE_BUSINESS_OPERATION` | provider runs its own business: staff app, internal bookings, own patients | country enablement, product availability, capability readiness, compliance/licence, commercial where applicable | **never** |
| `RESTRICTED_PILOT` | allow-listed orgs/branches only | allow-list (scope rows at org/branch level), same as above | no |
| `PUBLIC_PROVIDER_WEBSITE` | provider site and own booking widget | standalone requirements + `SITE_PUBLISH` capability | no |
| `MARKETPLACE_DISCOVERY` | listing in Marketplace search | provider-side eligibility only | result is `ELIGIBLE_PENDING_MARKETPLACE_AUTHORIZATION` |
| `MARKETPLACE_BOOKING` | Marketplace-originated booking | provider-side eligibility only | same |
| `COMMERCIALLY_LAUNCHED_MARKETPLACE` | commercial Marketplace operation | provider-side eligibility + provider commercial authorization (contracts) | same; the launch itself is Marketplace-owned and human-gated, invisible to PMA |

A row for a lower mode never enables a higher one (`STANDALONE_BUSINESS_OPERATION` ENABLE does not enable any `MARKETPLACE_*` mode, H3, T1b).

### 4.6 Operation classes
`C0 STAFF_AUTH_AND_OWN_DATA_READ`, `C1 PUBLIC_SITE_READ`, `C2 ONBOARDING_DRAFT`, `C3 ONBOARDING_SUBMIT`, `C4 INTERNAL_BOOKING_CREATE`, `C5 BOOKING_VIEW_CANCEL`, `C6 CLINICAL_RESTRICTED` (prescribe, dispense, release results), `C7 MONEY` (collect, refund, payout), `C8 SITE_PUBLISH`, `C9 MARKETPLACE_EXPOSURE`, `C10 SAFETY_AND_RECORDS_ACCESS` (patient safety, legal access, export). Every call site maps to exactly one class; unmapped = build fails the guard (T9).

## 5. How standalone is separated from Marketplace (H1 to H4)

- No PMA input, table, event or cache holds a Marketplace launch state. The evaluator has no Marketplace client in its dependency graph (static check T6: `provider-availability` package imports nothing from `service-handle-marketplace`, `SVC.marketState`, `MarketService`).
- `MarketService` stays in place for Marketplace-mode call sites. Standalone call sites stop calling it (section 6.3).
- A provider process booted with the Marketplace unreachable or absent evaluates PMA entirely from its own store and projection; the result never degrades to `UNKNOWN_FAIL_CLOSED` because of the Marketplace.

## 6. Provider-services integration (AH-C3 slice 2 conversion)

### 6.1 Availability handle
`providerAvailabilityHandle` keeps its signature. Body: evaluate PMA with mode `STANDALONE_BUSINESS_OPERATION` (or the mode implied by the caller port: Marketplace-facing `availabilitySummary` uses `MARKETPLACE_DISCOVERY`), map to the existing decision shape: `state` (`OPEN` for AVAILABLE, `PRELAUNCH` for UNAVAILABLE reasons `COUNTRY_NOT_ENABLED`/`SUPPLY_BELOW_THRESHOLD`, `CLOSED` otherwise), `bookingOpen`, `market`, plus additive `source:'provider-policy'`, `policyVersion`, `reasonCodes`. The existing slice 1 unit spec stays green as the baseline for the supply fact.

### 6.2 Kill switch and rollback
Ordinary flag `provider.market_availability_policy` (class MODULE, NOT launch-locked, default ON per the flags-default-ON rule, registered through the contracts flag catalogue, never through `registerDefinition` of a market key). `=false` returns the handle to slice 1 behaviour. See section 11.

### 6.3 `MarketService` call sites: classification (CODE-READ lines above)

| Call site | Class and mode | After slice 2 |
|---|---|---|
| `booking.service.ts:237` `assertLive(p.market)` | C4 booking. Provider booking from Business apps/own site = `STANDALONE_BUSINESS_OPERATION` / `PUBLIC_PROVIDER_WEBSITE`; Marketplace-originated booking = `MARKETPLACE_BOOKING` | Mode derived from the booking channel. Standalone channels: PMA. Marketplace channel: unchanged `MarketService.assertLive` plus PMA eligibility (narrowing only) |
| `catalog.controller.ts:67`, `catalog.service.ts:213` (provider/market detail) | C1 / C4 by route | Same split by caller channel |
| `catalog.service.ts:386` `liveMarkets()` hides non-live countries from search | C9 Marketplace discovery | **Unchanged** (Marketplace-gated); optional narrowing by PMA eligibility |
| `waitlist.service.ts:55` | C4 | Channel split as booking |
| `partner-onboarding.service.ts:337` `market_pack` | C3, `PROVIDER_ONBOARDING` | Read PMA `COUNTRY_ENABLEMENT` for onboarding. A separate informational item `marketplace_exposure` may show provider-side eligibility; it never blocks onboarding |
| `provider-ports/provider-port-handlers.ts` `availabilitySummary` | C9 | Unchanged contract; body per 6.1 |

Channel derivation uses the existing booking `channel` field; unknown channel = Marketplace mode (more restrictive).

### 6.4 What does not change
No edit to `market.<cc>.live` definitions, the gate catalogue, `MarketService` semantics, the signed-port catalogue entries or any Marketplace table. No LAUNCH_LOCKED flag is touched (T7).

## 7. Projection and event design (resilience)

### 7.1 Authority and distribution
- Authority: provider-services policy store (tables below). One writer.
- Each consuming service (provider-services itself, provider-sites, product APIs, business-mobile backend) keeps a **local projection** of the policy set plus the facts it needs, and evaluates locally. No service reads the provider database (H7).
- Pull: `GET /api/v1/provider-availability/snapshot?scope=<product|country>` signed with the existing product-key HMAC (same mechanism as the flag snapshot), conditional `If-None-Match` with ETag = `setVersion`, strict shape validation, anti-rollback (never apply a lower `setVersion`). Poll interval default 30 s, timeout 8 s, breaker after 3 failures then probe every 5 minutes, persisted LKG file, HMAC re-verified on boot (all copied from the flag-snapshot behaviour as defaults; SPEC).
- Push: outbox events `provider.availability.changed.v1` (carries `setVersion`, affected scope, `emergency: bool`, no payload beyond ids) delivered over the signed service port by the existing outbox relay; consumers react by an immediate conditional refresh. Events accelerate; the signed pull is the source of truth, so a lost event only delays.
- Versioned and effective-dated: rows carry `effectiveFrom/To`; the evaluator uses `at` against the projection, so a scheduled maintenance window or a time-boxed policy needs no event at the boundary.

### 7.2 Stale detection and cache states
`FRESH` (age <= 5 min), `STALE` (<= 24 h, bound configurable), `EXPIRED` (> bound; hard validity 72 h), `COLD` (no verified snapshot), `LOCAL_ONLY` (provider-services reading its own store). Defaults mirror the flag snapshot; changing them is a SPEC parameter, not measured. All states are reported in the result (`projection`) and in `/health/service` meta.

### 7.3 Emergency propagation
Emergency rows carry an `emergencyEpoch` integer included in every snapshot header, event and 304 response header. A consumer seeing a higher epoch than its applied one refreshes immediately regardless of the poll timer. Emergency DENY is sticky in the projection: it is never lifted on a consumer's clock, only by a verified newer snapshot that rescinds it. Target propagation: event path under 60 s, poll fallback under 5 min (TARGETS, UNVERIFIED; T5 measures on TEST and records the real numbers).

### 7.4 Tables (additive, provider-services database only)
`ProviderAvailabilityPolicy` (append-only rows per 4.1), `ProviderAvailabilityPolicySet` (single-row counter `setVersion`, `emergencyEpoch`), `ProviderAvailabilityAudit` (who, what, before/after ids, reasonCode, correlation id). Migration prefix: DeepSeek's own (`202712189` + digits per section 0b); additive only; no change to existing tables. Seed rows are TEST-only fixtures (country policy for the markets TEST already uses, modes `INTERNAL_TESTING`, `PROVIDER_ONBOARDING`, `STANDALONE_BUSINESS_OPERATION`); no Marketplace-mode rows are ever seeded.

### 7.5 Circuit breakers, timeouts, retries, observability
- Evaluation itself is in-process: no network on the decision path (hard rule; T6 asserts zero sockets during `evaluate`).
- Refresh: 8 s timeout, max 3 immediate retries with jittered backoff, then the breaker; event-triggered refresh coalesces (one in flight).
- Metrics (names are SPEC): `pma_evaluations_total{mode,class,result,reason}`, `pma_projection_age_seconds`, `pma_cache_state`, `pma_refresh_failures_total`, `pma_emergency_epoch_lag`, `pma_fail_closed_total{class}`, `pma_policy_set_version`. Logs: ids and codes only, never PHI or provider personal data. Alert inputs: STALE beyond bound, epoch lag, fail-closed rate.

## 8. Fail-closed table

### 8.1 Rules
- Unknown = no verified projection for the context, projection EXPIRED/COLD, policy parse failure, an unmapped operation, or a required fact record unavailable.
- Restricted classes fail closed on unknown. Unrelated safe classes stay available.
- Sticky emergency and suspension DENY survive STALE and EXPIRED.

### 8.2 Per class

| Class | FRESH | STALE (within bound) | EXPIRED or COLD (unknown) | Unrelated-function note |
|---|---|---|---|---|
| C0 staff auth, own-data read | evaluated | last-known | **allowed** (not gated by market availability; only org suspension/emergency applies) | stays up |
| C1 public site read | evaluated | last-known | serve last published static content; no dynamic booking widget | stays up |
| C2 onboarding draft | evaluated | last-known | allowed (draft is local, nothing exposed) | stays up |
| C3 onboarding submit | evaluated | last-known | **deny** `PROJECTION_EXPIRED`, retry after refresh | |
| C4 internal booking create | evaluated | last-known if last-known = AVAILABLE and no restriction pending | **deny** | existing bookings keep working (C5) |
| C5 booking view/cancel | evaluated | last-known | **allowed** (patient safety, no exposure) | |
| C6 clinical restricted | evaluated | last-known only if no restrictive row changed within the STALE window, else deny | **deny** | no offline path (KUXF class rules) |
| C7 money | evaluated | last-known | **deny** | no offline payments |
| C8 site publish | evaluated | deny if projection older than FRESH | **deny** | |
| C9 Marketplace exposure | evaluated | last-known | **deny** `PROJECTION_EXPIRED` | |
| C10 safety and records access | not gated by market availability | same | **allowed** | only legal hold/emergency by security policy, not PMA |

Maintenance mode: write classes denied inside the window, read classes allowed (restriction `READ_ONLY_UNTIL`). Emergency: every class except C0 (own-data read for the affected org) and C10 is denied for the scope.

## 9. Control Center (extend the existing one)

### 9.1 Surfaces (new section "Provider market availability" inside the existing Kiorly Admin Control Center)
1. Country and region availability: table by country x mode with effective state and source rows, enable/disable with reason code.
2. Product and capability availability per country.
3. Provider org and branch controls: suspend, resume, pilot allow-list.
4. Maintenance windows: schedule, cancel, message key (i18n ar/en/fr/es).
5. Emergency controls: scope selector, one-step restrict, two-person lift, with live propagation status per consumer (epoch applied).
6. Reason-code catalogue (read-only list, edit only via contracts release).
7. Policy history: append-only version timeline with diff, who and why.
8. Effective configuration explainer: pick a context (country, product, org, branch, capability, mode, class) and see the result contract plus every row considered and why it won or lost (the precedence trace).
9. Diagnostics: projection age and cache state per consumer, last refresh errors, breaker state, fail-closed counters.

### 9.2 RBAC, audit, approvals
Roles (new role names, mapped through the existing role-assignment model, markets-scoped): `PMA_VIEWER`, `PMA_OPERATOR`, `PMA_EMERGENCY`, `PMA_APPROVER`. Restricting changes: one role, immediate. Loosening any RESTRICTIVE row or enabling a new country/mode: maker-checker (author != approver), fresh MFA step-up through the existing privileged flow (no new MFA flag, no MFA-gated flag touched). Emergency lift: two distinct people. Every change writes `ProviderAvailabilityAudit` and the existing admin audit log; the explainer is read-only and audited on access to provider-scoped data. Surfaces are UI components in `kiorly-ui-components` (one source for design), server routes under provider-services `admin/provider-availability/*`.

### 9.3 Creative tooling (later unit, none used now)
`[creative-tools]` for the later Control Center screen: the six MCPs (21st.dev, UI8, HorizonX, UberDesigner, Spline, Forge by UI8) must be considered before building U6; check the internal registry (`kiorly-ui-components`, CREATIVE_ASSET_REGISTRY) and the lookup cache first; read-only lookups only; admin screens are data-dense tables and diagrams, expect "internal registry sufficient" for most.

## 10. Where each piece lives (write once)

| Piece | Repo and place | Why |
|---|---|---|
| Wire schemas: policy row, snapshot, `provider.availability.changed.v1`, result contract, reason codes, operating-mode and class enums, product catalogue, one ordinary flag entry | `kiorly-contracts` (additive, semver) | contracts own wire shapes |
| Pure evaluator (precedence, validation, result), projection consumer (signed pull, LKG store, anti-rollback, breaker, stale states) | `kiorly-backend-components` NEW `src/provider-availability/**` + one `-public` entry `@kiorly/platform/provider-availability/provider-availability-public` | consumed by provider-services, product APIs and sites; same pattern as `flag-snapshot` |
| Policy store, admin API, snapshot endpoint, event publisher, facts adapters (supply, compliance, licence, capability, entitlement), handle conversion, onboarding `market_pack` change, shadow compare | `kiorly-provider-services` | provider owns the policy and its data (H7) |
| Control Center UI components | `kiorly-ui-components` NEW module | single design source |
| Control Center host wiring | existing Control Center host app (open item OI-1, confirm by CODE-READ; marketplace `apps/ops` is the admin web app, a provider-services BFF route is acceptable) | no parallel platform |
| Adoption by other products | each product repo, by REQUEST to its owner after the evaluator package is released | never edit foreign repos |

## 11. Migration plan (additive) and rollback

| Step | Change | Reversible by |
|---|---|---|
| M0 | contracts release (types, schemas, flag entry) | not consumed yet |
| M1 | backend-components release (evaluator + consumer), no wiring | do not bump the pin |
| M2 | provider-services migration: three new tables, empty | tables unused |
| M3 | policy store + admin API + snapshot + events, behind `provider.market_availability_policy` | flag `=false` |
| M4 | shadow compare on TEST: handle still answers from slice 1; PMA evaluates in parallel; divergences logged by code (`pma_shadow_divergence_total`) | remove shadow |
| M5 | cut over handle and the five call sites to PMA (standalone channels only); kill switch retained | flag `=false` restores slice 1 and `MarketService` paths |
| M6 | onboarding `market_pack` switch; Control Center UI | flag `=false` |
| M7 | LIVE per the deploy directive after TEST evidence | previous image tag, flag |

Rollback never deletes policy rows; consumers ignore a disabled PMA. Nothing here edits an applied migration (G02 Option B holds).

## 12. Acceptance tests, one to one with the founder criteria

| Id | Founder acceptance criterion | Test (all red-first, synthetic data, private Postgres where a DB is needed) | Pass condition |
|---|---|---|---|
| T1 | Standalone providers operate while Marketplace is unavailable / not launched | provider-services + Business journey with Marketplace absent (socket denied) and again with Marketplace up but no launch state; extends the W454 harness (journeys S10, S11) | internal booking, onboarding, site read succeed in `STANDALONE_BUSINESS_OPERATION`; zero connections to Marketplace ports |
| T1b | (H3) Standalone never auto-activates Marketplace | policy set with only standalone ENABLE rows | every `MARKETPLACE_*` evaluation returns `ELIGIBLE_PENDING_MARKETPLACE_AUTHORIZATION` or UNAVAILABLE, never AVAILABLE; Marketplace booking port still 503 without its own gate |
| T2 | Supply alone cannot bypass restrictions | matrix: supply >= threshold crossed with each restrictive row (suspension, maintenance, emergency, compliance, licence, commercial, no country row) | always UNAVAILABLE with the matching reason code |
| T3 | Provider config cannot bypass compliance gates | ENABLE rows at every level plus a compliance/licence record missing, expired, or unverified; attempts to write an ENABLE that targets a compliance dimension | DENY `COMPLIANCE_NOT_ELIGIBLE`/`LICENSE_NOT_VERIFIED`; the admin API rejects a config that tries to set a FACT dimension (HTTP 4xx, audited) |
| T4 | Precedence rules | table-driven test generated from the 4.3 summary plus a property test (random policy sets, shuffled input order) | deterministic output, restrictive-at-any-level wins, specific-over-general only inside ENABLEMENT, total tie-break; mutation run flips each rule and a test fails |
| T5 | Emergency controls propagate | raise emergency in provider-services, measure time until each consumer (provider-services, one product API, provider-sites) denies; also with the event dropped (poll fallback) and with the consumer offline then back | denied within the target or the measured value is recorded; sticky across STALE/EXPIRED; lift needs two people; epoch lag metric correct |
| T6 | No synchronous Marketplace request decides availability | static import guard on the package and the five converted sites + runtime socket trap during `evaluate` and the converted handlers | zero Marketplace imports in the evaluator; zero sockets during evaluation |
| T7 | No unauthorized LAUNCH_LOCKED flag created or modified | guard test over the diff and the flag catalogue/definition tables: no `launchLocked:true` addition, no key matching `market.*.live` or any launch-equivalent pattern created, renamed or altered; the one new flag is class MODULE, default ON | fails the PR if violated; catalogue hash for existing LAUNCH_LOCKED rows unchanged |
| T8 | No new cross-product DB access | `data-split` cross-access register must not grow (shrink-only ratchet); static check that consumers use only the signed snapshot, no provider-schema import outside provider-services | register count unchanged or lower; zero new cross-DB reads |
| T9 | (H5) Fail-closed per class | table 8.2 as a test: EXPIRED/COLD/parse-failure per class; every call site maps to a class | restricted classes deny, safe classes allow; unmapped operation fails the guard |
| T10 | (H8) RBAC, audit, maker-checker | role matrix x action; audit row per change; loosening without approver refused; emergency lift by one person refused | all negative paths covered |
| T11 | Result contract | schema validation of every evaluator output against the contracts schema, fixtures reused by the UI explainer | valid in 100% of cases |
| T12 | Resilience | stale/expired transitions with a fake clock, breaker open/close, anti-rollback, tampered snapshot ignored, LKG reload on boot | as the flag-snapshot B-tests, adapted |

TEST evidence uses `Deploy to kx-test` only; LIVE only under the existing deploy directive (four separate statuses: BUILT, TESTED, DEPLOYED, VERIFIED).

## 13. Open items

- OI-1: confirm the Control Center host (marketplace `apps/ops` versus a provider-services BFF surface) by CODE-READ before U6. Not decided here.
- OI-2: initial country list and default STALE/EXPIRED bounds per class are SPEC defaults; the coordinator may tune them; they are config, not code.
- OI-3: whether a regional level is needed at launch (the schema supports it; no region rows are required to ship).
- OI-4: legal/compliance owners must review the compliance and licensing requirement catalogue before any real country is enabled (not an engineering decision; engineering ships the mechanism only).
- OI-5: adoption by Clinic, Pharmacy, Lab, Dental, Radiology, provider-sites, business-mobile is by REQUEST after the evaluator is released.

## 14. Non-goals
No change to Marketplace launch gating or `market.<cc>.live`; no new MFA flag; no real country activation; no deploy by this page; no commercial launch or pricing decision; no Aesthetics or Shall Control Center changes.
