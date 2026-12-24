# D-Y Pricing Engine audit and commercial-terms contract (W333, 26 Dec 2026)

Scope: what exists for the Business subscription model versus the D-Y direction (free first months, percentage discount per billing interval, configurable packages and prices, pause, cancel, renew, package change, central configuration). Evidence labels only. No price, term or legal wording is decided here: the numbers are the founder's and are configured, never typed in code. Tax and legal terms are out of scope (ADR-011: providers file their own taxes).

## 1. Capability matrix (CODE-READ at `origin/main`, 26 Dec 2026)

| Capability | Exists today (evidence) | Gap | Owner of the gap |
|---|---|---|---|
| Free trial period | `apps/api/src/subscriptions/trial-config.ts` and `trial-engine.service.ts`: `standardDays` (default 90) and `foundingDays`, from market pack `featureDefaults.trial`, validated by `markets/commercial-config.schema.ts`; tests `cr01-trial.*` | A DAY count. "First months free" as calendar months (31 Jan + 3 months = 30 Apr) does not exist | Clinic subscriptions owner (wiring); pure rule BUILT in this PR |
| Percentage discount per billing interval | `PlanPrice` holds one amount per plan and interval; `Subscription.priceLockUntil`; sponsored and promotion discounts are other products (`growth/promotions`) | No interval discount anywhere in plan pricing | Clinic subscriptions owner (wiring); pure rule BUILT in this PR |
| Configurable packages and prices | `Plan`, `PlanPrice`, public read `/api/v1/public/plans` (`plans/public-plans.controller.ts`), signed publish route, maker-checker proposals (`KiorlyPlanPriceProposal` in the marketplace), ops page `KiorlyPlansPage`; the Business site reads the catalogue at runtime (`KIORLY_PLANS_ENDPOINT`) and holds no price | Dental, Radiology and Nurse have no active price (the marketplace lifecycle catalogue says so, never invents one) | Product owners; founder prices |
| Subscription states | `subscriptions/subscription-state.ts`: TRIALING, ACTIVE, PAST_DUE, GRACE, READ_ONLY, SUSPENDED, CANCELLED; dunning, renewal, proration (`subscription-proration.ts`, `pl07-*` tests) | No PAUSED state for a subscription (the PAUSED values in the schema belong to other models) | Clinic subscriptions owner |
| Cancel | `Subscription.cancelAtPeriodEnd`; lapse downgrades to the free floor, never lockout (`subscription-policy.ts`) | Immediate cancel and an undo are not modelled | same |
| Renew | `subscription-renewal.service.ts`, auto-renew switch with platform force (`effectiveAutoRenew`), reminders | none for the engine itself | none |
| Package change | `subscription-proration.ts`, `plan-comparison.service.ts`, policy `proration.upgradeTiming/downgradeTiming` | Proration is float-based (`roundMoney`), not on discounted net amounts | Clinic subscriptions owner |
| Idempotent transitions | Dunning idempotency (`e33-*`); transition legality in `subscription-state.ts` | No command-id idempotency on lifecycle commands | same; BUILT in this PR (pure) |
| Audit | Money audit coverage registry; market lifecycle audit | No per-transition audit with the terms in force | BUILT in this PR (pure) |
| Central commercial configuration | Market pack `commercialConfig` written through `markets/commercial-config.service.ts` (maker-checker); marketplace ops Control Center lifecycle helpers (`control-center-commercial-lifecycle`) cover plan visibility and pause of an OFFER, not of a subscription | The new terms block has no UI, no schema entry in the shared market-pack schema, no endpoint | Shall Control Center = dedicated DeepSeek session (REQUEST sent); schema entry = Clinic markets owner |
| Public CTA | Business site (`kiorly-account/apps/kiorly-site`) offered "Request a trial" while trial, renewal, cancellation and tax terms were open (W235 F13) | none after the CTA PR (section 3) | W333 |

## 2. What this change delivers (BUILT, FIXTURE_TESTED, not wired, nothing deployed)

`apps/api/src/subscriptions/commercial-terms/` (pure TypeScript, no I/O, no flag registered, no controller):

- `terms-config.ts`: the commercial-terms block and its resolver. Neutral by default (disabled, no free months, 0 percent, no pause). Invalid configuration fails closed to neutral and reports the issues. `termsFingerprint` is written on every audit entry.
- `money.ts`, `pricing.ts`: exact integer minor-unit arithmetic. Rounding rule: a derived amount (a discount, a proration credit or charge) is rounded half up to a whole minor unit once; the other side is computed by subtraction so the parts always add to the whole. Discount applies to the list price of the billed interval (annual list = 12 x monthly list unless the plan carries an annual price). Free months are calendar months in UTC with end-of-month clamping.
- `lifecycle.ts`, `store.ts`: state machine TRIALING, ACTIVE, PAUSED, CANCELLED with commands START, PAUSE, RESUME, CANCEL, UNDO_CANCEL, SET_AUTO_RENEW, CHANGE_PACKAGE, TICK. Idempotent by command id (replay returns the stored result; reuse with another payload is refused; refusals are not remembered), tenant-scoped store port, append-only audit, optimistic concurrency, atomic commit contract for a future database adapter.
- Tests: `pricing.node.test.ts` and `lifecycle.node.test.ts` (50 tests, synthetic data only, written red first).

Assumptions to confirm with the founder (also in the private presentation draft): (a) the annual percentage applies to the annual list (12 x monthly list), not to an already discounted monthly price; (b) "3 months" means calendar months; (c) no pause during the free months; (d) pause is bounded by a configured maximum; (e) the discount applies to the whole period amount including extra seats.

## 3. Not built here (honest gaps)

1. Wiring: reading the block from the market pack in the live subscription flow, an additive enum value for PAUSED, an additive table adapter for `CommercialSubscriptionStore`, interplay with dunning and the existing day-based trial, a registered platform flag. Needs the Clinic subscriptions owner, an additive migration with its own prefix, and a coordinated window. Until then the Business site shows no trial, discount or free-period promise.
2. Shared market-pack schema entry and bridge mapping for `kiorlyBilling.commercialTerms` (`markets/commercial-config.schema.ts` and the commercial-config service are shared; not edited here). Until then the validator, a plain zod object, strips the unknown key, so a saved block would be silently dropped.
3. Control Center screens and endpoints: owned by the dedicated DeepSeek session (contract below).
4. Real payment, refunds, tax and invoices: out of scope; no real money path was touched.

## 4. Contract for Shall Control Center (requested through the mailbox; implemented by its owner)

Path in the market pack: `featureDefaults.kiorlyBilling.commercialTerms`, written through the existing commercial-config bridge after maker-checker approval. Strict object (unknown keys refused, invalid block falls back to neutral):

```json
{
  "enabled": false,
  "trial": { "freeMonths": 0 },
  "intervalDiscountPercent": { "MONTHLY": 0, "ANNUAL": 0 },
  "pause": { "allowed": false, "maxDays": 1 },
  "cancel": { "allowImmediate": false },
  "packageChange": { "upgradeTiming": "IMMEDIATE", "downgradeTiming": "PERIOD_END" }
}
```

Limits: `freeMonths` integer 0 to 24; percentages 0 to 100 with at most two decimals; `maxDays` integer 1 to 365; timings `IMMEDIATE` or `PERIOD_END`. The Business site CTA mode (`interest`, `quote`, `trial`) is a separate build setting today; the same screen may later expose it as `publicCtaMode` once a public read endpoint exists.

## 5. Status

BUILT and FIXTURE_TESTED (pure module). Not wired, not deployed, no flag flipped. Founder interaction technically required: no now; later strategic step T-09 (approve the final pricing presentation and legal and tax wording).
