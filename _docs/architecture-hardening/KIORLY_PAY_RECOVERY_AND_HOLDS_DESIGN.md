# Kiorly Pay: refund recovery after payout and payout holds (central design)

Owner of the design: W477 (26 Dec 2026). Status: DESIGN, no engine code written, nothing deployed, no real funds moved.
Decisions covered: D-FIN-PAYOUT-REVERSAL-1 (G01 S14 R076) and D-FIN-SUSPENDED-PAYOUT-1 (R082), both Approved by the founder on 26 Dec 2026 with mandatory extensions (register: `FOUNDER_PENDING_DECISIONS.md`). Legal and country values: D-FIN-LEGAL-VALIDATION-1 (Pending, section 7).
Evidence labels used: CODE-READ (read in source this session, not executed), MEASURED (counted by a command), DESIGN (a proposal, nothing built), UNVERIFIED. No row here is FIXTURE_TESTED or DEPLOYED.

## 0. Rules that bind this design

1. Write once, centrally. One Kiorly Pay policy engine. Every product (Clinic, Pharmacy, Lab, Dental, Radiology, Marketplace, Business apps) reaches it through contracts, a signed API and an SDK. No product keeps its own recovery or hold logic. No second financial engine.
2. Reuse first. The existing Pay ledger, outbox, payout lifecycle, disputes, reconciliation, kill switches, control plane and finance scopes are extended, never replaced (audit in section 2).
3. Immutable ledger. History is never edited. Corrections are compensating entries (`reversal:<key>` already exists). Audit tables are append-only.
4. No automatic bank or card debit of a provider without explicit authorisation, contractual permission and legal approval. Option C of R076 is out. The design offers no code path for it; a future one needs its own decision row.
5. Suspension never implies forfeiture. No confiscation, no transfer to Kiorly without a legal basis and approvals. The design has no forfeit account and no "release to Kiorly" entry kind outside the inactive legal-disposition path (section 4.4).
6. Legal and country parameters are never invented. Every one is a registered parameter that starts EMPTY and UNVALIDATED. An operation whose parameters are not all VALIDATED stays INACTIVE (section 7).
7. Deployment is not authorisation to move real funds. Four gates must all pass before any real money moves (section 10.3). In mock or sandbox mode every operation is SIMULATED.
8. Do not block Marketplace separation. All new code is additive, behind ports, in the shared Pay module; the Marketplace is one host of it, never its owner.

## 1. What the founder approved (requirements in one place)

| Id | Requirement | Section |
|---|---|---|
| R076-1 | Eligible full and partial refunds after payout are evaluated, not auto-rejected | 4.2, 5.1 |
| R076-2 | Liability attribution (platform vs provider vs shared) | 5.1, 6 |
| R076-3 | Recovery from available balance, negative balances, future payout offsets | 4.3, 5.1 |
| R076-4 | Configurable caps and schedules; manual collections; provider financial disputes | 5.1, 6 |
| R076-5 | Rolling and risk-based reserves | 4.3 |
| R076-6 | Platform-funded vs provider-funded refunds; PSP fees and commissions | 4.2 |
| R076-7 | No duplicate recovery across refunds, disputes, chargebacks | 4.5 |
| R076-8 | Provider statements; recovery reconciliation and aging reports | 8.4 |
| R082-1 | Hold classes: licence expiry, administrative suspension, suspected fraud, confirmed fraud, financial dispute, compliance investigation, regulatory or judicial order, permanent termination | 5.2 |
| R082-2 | Full, partial, per-transaction and disputed-amount holds; reasons; expiry and mandatory review dates | 5.2 |
| R082-3 | Manual and automated review; controlled and partial release of undisputed funds | 5.2 |
| R082-4 | Provider notification and transparency; appeals; legal and compliance escalation; maker-checker | 5.2, 8.3 |
| Shared | Double-entry immutable ledger, append-only audit, idempotency, explicit state machines, transactional consistency, concurrency protection, currency-aware, tenant isolation, per-country config (Egypt, then Saudi Arabia, UAE), PSP-agnostic adapters, reconciliation, outbox, RBAC with segregation of duties and maker-checker, observability | 3, 4, 9, 10 |

## 2. Audit of what exists (CODE-READ, 26 Dec 2026)

Sources read: kiorly-backend-components `origin/main` 0.16.1 (`src/pay/*`, `src/common`, `src/commissions`, `src/auth/finance-scopes.ts`, `src/kiorly-markets`), kiorly-marketplace `origin/main` `3fad58d5` (schema, host wiring), kiorly-pay-contract (branch checkout, version 2.0.0 in `package.json`, README says 1.4.0, vendored tarball 2.2.0 in the marketplace: the three disagree, see 11), Clinic `origin/main` (`billing-platform`, `credits`, schema). Provider-services: only a file listing grep (no Pay ledger code found by name; not audited in depth, UNVERIFIED). Nothing was executed. Prior test evidence is cited from `_docs/agent-knowledge/w439.md` and `w438.md`.

Where the code lives (CODE-READ): the Pay module is `src/pay/*` in kiorly-backend-components (89 files at `origin/main`, MEASURED by `git ls-tree`), built into the vendored `@kiorly/platform` and imported by the marketplace API (`@kiorly/platform/.../*-public`). The marketplace working tree still shows an old `apps/api/src/pay` copy on disk, but `origin/main` no longer tracks it (CODE-READ: `git show origin/main:apps/api/src/pay/ledger.ts` fails). Treat the backend-components copy as the single owner.

| Capability | What exists (evidence) | Verdict | Gap for this design |
|---|---|---|---|
| Double-entry ledger | `ledger.ts` pure postings (`A.clearing`, `held`, `payable`, `refundPayable`, `reviewHold`, `payoutInTransit`, `chargebackLoss`, `fees`, fee, reward, sponsor, corporate accounts); `pay-ledger.ts` `postLedgerTx` (idempotent by key) and `reverseLedgerTx` (`reversal:<key>`); tables `LedgerTx`, `LedgerEntry` with per-entry currency | REUSE | `LedgerBook` refuses negative liabilities, so a provider debt must be a debit-normal receivable, never a negative payable. Needs new accounts (4.1) |
| DB invariants | Migration `20270506091500_pay_ledger_append_only`: UPDATE and DELETE refused by trigger; balance checked per currency by a deferred trigger | REUSE | Stay as is; new tables follow the same pattern |
| Idempotency | Unique `LedgerTx.idempotencyKey`, unique `Refund.idempotencyKey`, webhook inbox, outbox `dedupeKey`; W439 FIXTURE_TESTED replay and out-of-order cases | REUSE | New operations use the same key discipline (4.6) |
| State machines | Pay contract `domain.ts`: `PAYMENT_INTENT_MACHINE`, `PAYMENT_ATTEMPT_MACHINE`, `REFUND_MACHINE`, `PAYOUT_MACHINE` (REQUESTED..RECONCILED), `StateMachine<S>` helper | REUSE helper | No recovery or hold machine. Add two (section 5) |
| Payouts | `runPayouts` weekly, per clinic and currency, claims payments with `updateMany payoutId null`; `PayPayoutService` lifecycle (approve, submit batch, confirm, returned, fail, reconcile) behind `KX_PAY_PAYOUT_LIFECYCLE`; ports `PayoutRouteGatePort` (counsel route gate) and a netting port `reserveForPayout` (commission netting, COM-1) | EXTEND | The gate ports are the exact extension points; payout is per payment, not per provider balance, so provider balance is derived from the ledger (4.3). `PAYOUT_IN_TRANSIT` is one global account, not per provider |
| Refunds | `pay.service.ts` refund request, settle, fail; `REFUND_PAYABLE`; refund to credit; `refund-allocation.ts`, `refund-destination.*`. Line 514 refuses with `ALREADY_RELEASED` once a payment is released (the R076 refusal) | EXTEND | Replace the refusal with a flag-gated call into the evaluator; flag off keeps the refusal |
| Disputes and chargebacks | `PaymentDispute` (state OPEN/WON/LOST, `liability` PLATFORM/MERCHANT/PROVIDER/UNDECIDED, `decideLiability`, evidence submission); lost chargeback postings: from HELD, from payable, or `CHARGEBACK_LOSS` after payout ("Kiorly out of pocket until ops recovers it") | EXTEND | After-payout chargeback needs a recovery claim instead of an open expense; overlap with refunds needs one recovery root (4.5) |
| Holds | `REVIEW_HOLD:<clinic>` (HELD to review, unsafe-aborted visit, ops decision); payout run excludes disputed deposits; `heldBack` list with reasons (sponsored gate, route gate); `PayKillSwitch` with lift request | EXTEND | No hold on released, payable provider money; no provider-level suspension gate; no classes, review dates, partial release |
| Reserves | None found | GAP | Rolling and risk reserves are new |
| Provider negative balance, offsets, caps, schedules, collections | None found. Commission netting (`reserveForPayout`) is the only deduction from a payout | GAP, EXTEND netting port | New deduction port generalises it; ordering with commission netting must be fixed (5.1) |
| Reconciliation | `pay-reconcile.service.ts` (PSP daily, booking nightly, discrepancy types incl. `REVIEW_HOLD_WITHOUT_LEDGER`), `ReconciliationRun`, `settlement-import.ts`, matching and IPN | EXTEND | Add recovery and hold invariants as additional checks; W473 is changing this file for R078 (section 12 boundary) |
| Maker-checker | Commissions: `commission-config.service.ts` TWO_PERSON_RULE (proposer cannot decide), counsel policy gates, fresh MFA for checker; payout `approve` takes an actor; `PayKillSwitch` lift is two-step | REUSE pattern | A generic approval record for Pay (new table) following the commissions pattern; payouts approval is not yet maker-checker enforced (CODE-READ: `approve(id, actor, beneficiaryRef)`, UNVERIFIED enforcement) |
| RBAC | `@Roles('super_admin','finance',...)` on Pay controllers; `finance-scopes.ts` GLOBAL_FINANCIAL_GOVERNANCE covers `admin/payments`, `admin/payouts`, `admin/reconciliation`; guard only refuses | EXTEND | New route prefixes in the scope table; new permission actions; segregation matrix (10.4) |
| Country policy config | `kiorly-markets` (market registry via Clinic link: create, launch, pause, tax pack, legal config, audit, change requests); `PspSettings.markets`; currency table | REUSE | Policy overlays key off market id and country code; no overlay store exists for Pay |
| PSP adapters | Pay contract ports (`PayoutPort`, `DisputePort`, refund and capture ports), `/reference` simulated provider, `/testkit`, orchestration (`pay-orchestrator`, routing, breaker, recorder), Kashier, Paymob, Fawry, Stripe adapters | REUSE | PSP-agnostic by construction; add capability flags for fee refundability (4.2) |
| Outbox and events | `outbox` module, `kiorly.payout_recorded` events, `dedupeKey` | REUSE | New event types (8.2) |
| Statements | Pay finance rollups and CSV/PDF (`rollup`), Clinic `monthly-statement.*`, commission statements, `KIORLY_STATEMENT_MODE` | EXTEND | Provider statement with deductions, reserves, holds, recoveries (8.4) |
| Observability | `pay-metrics.service.ts`, `pay-metrics-scrape.controller.ts`, ops `pay-control` page | EXTEND | New metrics and alerts (10.5) |
| Product-facing API and client | `pay-product-api.controller.ts`, pay-contract `/client` (signed HTTP client, no provider credentials) | REUSE | New endpoints and client methods (8) |
| Admin UI | marketplace `apps/ops` `pay-control` page, finance scopes mirrored in `apps/ops`; `kiorly-ui-components` dashboard engine, patterns, tokens | EXTEND | New screens built from existing components (9) |
| Clinic wallet | `CreditWallet` and `CreditLedgerEntry`: single-entry credit wallet of Kiorly platform credits (decimal, append-only by trigger with `remaining` exception), not provider money | NOT RELEVANT | Must not be reused as provider balance; keep separate (the Pay ledger is the only money ledger) |
| Clinic billing | `billing-platform` Kiorly subscription invoices, `kiorly-pay-refunds.*` (Clinic refunds through Pay), dunning | CONSUMER | Consumes the SDK; no recovery logic of its own |

Conclusions from the audit: (1) the ledger, outbox, payout lifecycle, disputes and kill switch cover most of the plumbing; (2) the missing parts are provider-level balance, receivable, reserve, hold on payable money, recovery claim with schedule, a policy store with legal gate, the approval record, appeals, statements and screens; (3) there is no duplicate engine to remove, but there are two near-duplicates to avoid: the Clinic credit wallet (different thing) and the commission netting port (generalise, do not fork).

## 3. Central home decision

| Layer | Home | Why |
|---|---|---|
| Pure domain: types, state machines, policy schema, legal-gate evaluation, eligibility, liability, offset planning, hold evaluation, reserve math | `kiorly-pay-contract`, new entry `./recovery` (and `./holds`), semver minor | Pure TypeScript, no network, no DB, already consumed by Clinic, Pharmacy, Lab and the Marketplace through a vendored tarball. Products can preview a decision and test against it without pulling Nest or Prisma. One implementation of the rules |
| Runtime engine: ledger postings, DB models, services, schedulers, controllers, outbox, reconciliation checks | `kiorly-backend-components`, new additive folders `src/pay/recovery/*` and `src/pay/holds/*` inside the existing Pay module | Pay already lives here and is built into `@kiorly/platform`; the Marketplace is a host that imports it. No Marketplace-only code |
| Event names, payload schemas, flag catalogue entries, OpenAPI schemas | `kiorly-contracts` (additive) | Existing contract home for cross-repo events and flags |
| Client SDK for products | `kiorly-pay-contract` `./client` additions | The signed client already exists |
| Admin screens | Admin Control Center (marketplace `apps/ops` host today) built from `kiorly-ui-components` | Existing console and kit; no new UI kit |
| Business views | Kiorly for Business apps from `kiorly-ui-components` | Same |
| Schema migrations | Where the Pay schema is owned today: marketplace `apps/api/prisma` platform data cell (UNVERIFIED after the split work by W433/W469; the migration unit must confirm the owner before writing) | Additive only, own prefix |

Rejected: a new "pay-recovery" repo (a second engine and a second deploy unit with no consumer need); engine inside the Marketplace app (violates rule 1); engine inside each product (violates rule 1); reusing the Clinic credit wallet (different semantics).

## 4. Ledger design

All amounts are integer minor units, every entry carries its currency, balance is checked per currency by the existing trigger. Provider id in the account name is the same organisation reference the existing `PAYABLE:<clinic>` uses (called `<p>` below).

### 4.1 Existing and new accounts

| Account | Kind | Normal side | Status | Meaning |
|---|---|---|---|---|
| `PSP_CLEARING`, `PSP_FEES`, `HELD:<p>`, `PAYABLE:<p>`, `REFUND_PAYABLE`, `REVIEW_HOLD:<p>`, `PAYOUT_IN_TRANSIT`, `CHARGEBACK_LOSS`, `MARKETPLACE_FEES` | existing | as in `ledger.ts` | reuse | unchanged |
| `PROVIDER_RECEIVABLE:<p>` | asset | debit | new | What the provider owes Kiorly after a refund or chargeback paid out of Kiorly or PSP funds after the provider was already paid. This is the negative balance. Never a negative `PAYABLE` |
| `PROVIDER_RESERVE:<p>` | liability | credit | new | Provider money deliberately retained (rolling or risk reserve) and still owed to the provider |
| `PAYOUT_HOLD:<p>` | liability | credit | new | Provider money held (suspension, fraud, dispute, compliance, order). Still owed to the provider unless a legal disposition says otherwise. Per-hold split lives in the `PayHold` table; the account balance must equal the sum of open hold remainders (invariant I5) |
| `PAYOUT_IN_TRANSIT:<p>` | liability | credit | new variant | Per-provider in-transit amount; the global account stays for history |
| `PLATFORM_REFUND_ADVANCE` | expense | debit | new | Kiorly's cost when liability is attributed to the platform (no recovery) |
| `RECOVERY_WRITE_OFF` | expense | debit | new | A receivable approved for write-off (maker-checker, legal-gated) |
| `LEGAL_DISPOSITION:<caseRef>` | liability | credit | new, INACTIVE | Funds released to a named authority or party under a recorded order. Exists only so an order can be honoured; unusable until D-FIN-LEGAL-VALIDATION-1 validates it and two approvers plus a legal reference are present |

There is no account that holds "forfeited" funds, and no posting from `PAYOUT_HOLD` or `PAYABLE` to `MARKETPLACE_FEES` or any Kiorly revenue account. A static test asserts that (A-10).

### 4.2 Refund after payout: entries (compensating, never edits)

Notation: `Dr` debit, `Cr` credit. `R` = refund amount to the customer, `G` = gross of the original payment, `C` = commission Kiorly kept on it, `F` = PSP fee, `P` = provider share paid out (`G - C`, since commission netted at payout is on the `Payout` row).

Step 1, evaluation: no posting. A `PayRecoveryClaim` row is created in EVALUATING with a policy snapshot id.

Step 2, customer refund funded and settled through the existing refund path, but the source of funds is the platform because the provider has already been paid:
- `Dr PROVIDER_RECEIVABLE:<p>` / `Cr REFUND_PAYABLE` for the provider-attributed portion (liability PROVIDER).
- `Dr PLATFORM_REFUND_ADVANCE` / `Cr REFUND_PAYABLE` for the platform-attributed portion (liability PLATFORM).
- Existing `refundSettle`: `Dr REFUND_PAYABLE` / `Cr PSP_CLEARING` when the PSP confirms. A failed PSP refund is compensated with the exact reverse postings (`reversal:` key), the claim goes to CANCELLED.
- Split of `R` between provider and platform comes from the pure liability function: provider share of the refunded amount, commission reversal treatment, and PSP fee treatment are policy parameters (section 6). Defaults are not legal values: with no validated policy the operation is INACTIVE.
- Commission: if commission was netted from the payout (`commissionDeductedMinor`), the commission portion of the refund is Kiorly's own, `Dr MARKETPLACE_FEES` / `Cr REFUND_PAYABLE`, only when the policy parameter `commissionOnRefund` is `REVERSE_PROPORTIONAL`; otherwise the provider carries the whole `R`.
- PSP fee: refundability is an adapter capability (`pspFeeRefundable`); the unrecoverable fee part is attributed by `pspFeeBearer` (parameter). Never silently absorbed.

Partial refunds: each partial refund is its own claim step under the same recovery root; sum of all claims on one payment never exceeds the provider share actually paid out (invariant I6).

### 4.3 Recovery entries

| Event | Entries | Notes |
|---|---|---|
| From available balance | `Dr PAYABLE:<p>` / `Cr PROVIDER_RECEIVABLE:<p>` | Moves money the provider is already owed against the debt. No cash moves |
| Offset of a future payout | same entry, posted inside the payout transaction before the payout posting; payout amount becomes `payable - offset` | Through a deduction port next to the commission netting port. Fixed order: commission netting first (existing behaviour), then recovery offset. Cap and schedule respected |
| From a reserve | `Dr PROVIDER_RESERVE:<p>` / `Cr PROVIDER_RECEIVABLE:<p>` | Only per policy and with approval |
| Reserve funding (rolling or risk) | `Dr PAYABLE:<p>` / `Cr PROVIDER_RESERVE:<p>`; release is the reverse | Percentage, floor, release schedule: parameters |
| Manual collection | Bank receipt confirmed by reconciliation: `Dr PSP_CLEARING` (or bank clearing) / `Cr PROVIDER_RECEIVABLE:<p>` | Money in only; Kiorly never pulls |
| Write-off | `Dr RECOVERY_WRITE_OFF` / `Cr PROVIDER_RECEIVABLE:<p>` | Maker-checker, legal gate |
| Negative balance at termination | The receivable stays; claim moves to COLLECTIONS; reserve and held funds may be applied only under the termination policy parameters | Termination never deletes the debt and never forfeits funds |

No recovery step may take `PAYABLE:<p>` below zero. If a payout was already SUBMITTED, the in-flight amount is not touched; a RETURNED payout posts back to `PAYABLE` and is then subject to the hold or offset gate again.

### 4.4 Hold entries

| Event | Entries |
|---|---|
| Place hold (amount `h`) | `Dr PAYABLE:<p>` / `Cr PAYOUT_HOLD:<p>` (held from money already released); for money still in `HELD:<p>` the existing `holdForReview` pattern is reused, so a hold on not-yet-released funds simply blocks release |
| Partial or full release | `Dr PAYOUT_HOLD:<p>` / `Cr PAYABLE:<p>` (the money is then paid in the normal run) |
| Convert to recovery (hold amount used against an approved, attributed claim) | `Dr PAYOUT_HOLD:<p>` / `Cr PROVIDER_RECEIVABLE:<p>`, needs approval and legal gate |
| Legal disposition (INACTIVE until validated) | `Dr PAYOUT_HOLD:<p>` / `Cr LEGAL_DISPOSITION:<caseRef>`, two approvers, legal reference required |

### 4.5 No duplicate recovery

One recovery root per original payment: unique key `(paymentId)` on `PayRecoveryRoot` (new). Refund, dispute and chargeback events attach as children with a `sourceKind` and `sourceRef` (unique together). Recoverable total is capped at the provider share actually paid out for that payment. Overlap rules: a chargeback WON releases its claim; a chargeback LOST after a refund already recovered becomes a smaller child (cap minus recovered); a refund requested while an OPEN dispute exists on the same payment is refused as DUPLICATE_RISK until the dispute resolves (policy parameter `refundWhileDisputed`, default refuse, an engineering safety choice not a legal value). Enforced twice: pure function and a database constraint trigger.

### 4.6 Idempotency keys

`recovery:<claimId>:<step>:<n>`, `hold:<holdId>:<event>:<n>`, `offset:<payoutId>:<claimId>`, `reserve:<ruleId>:<paymentId>`. Replays return false from `postLedgerTx` as today. Webhook duplicates and out-of-order events are absorbed by the existing inbox plus a per-claim monotonic event sequence; a late event for a terminal claim is recorded and ignored.

### 4.7 Ledger invariants (checked in tests and by the nightly sweep)

- I1 every transaction balances per currency (existing DB trigger).
- I2 no UPDATE or DELETE on ledger or audit tables (existing trigger pattern, extended to new audit tables).
- I3 `PAYABLE:<p>`, `PROVIDER_RESERVE:<p>`, `PAYOUT_HOLD:<p>` never negative.
- I4 `PROVIDER_RECEIVABLE:<p>` equals sum of open claim balances.
- I5 `PAYOUT_HOLD:<p>` equals sum of open hold remainders.
- I6 recovered plus outstanding per payment never exceeds the provider share paid out.
- I7 payout cash plus commission plus offsets plus reserve plus hold equals the released amount of the paid payments.
- I8 the global accounting identity (existing `identityHolds`) extended with the new debit-normal accounts.
- I9 no entry crosses currencies or providers.
- I10 no posting into any Kiorly revenue account from hold or payable accounts.

## 5. State machines

Both are tables in `kiorly-pay-contract` using the existing `StateMachine<S>` helper, with the transition guard, actor class and ledger effect per edge. Terminal states never leave. Every transition writes an append-only event row in the same transaction as its ledger postings and its outbox event.

### 5.1 Refund recovery (claim)

States: `EVALUATING`, `INELIGIBLE`, `NEEDS_REVIEW`, `ELIGIBLE`, `LIABILITY_SET`, `REFUND_FUNDED`, `RECOVERY_OPEN`, `RECOVERING`, `PAUSED_DISPUTED`, `COLLECTIONS`, `RECOVERED`, `WRITTEN_OFF`, `CANCELLED`.

| From | To | Guard | Ledger effect |
|---|---|---|---|
| EVALUATING | ELIGIBLE / INELIGIBLE / NEEDS_REVIEW | policy decision (legal gate passed, window, amount, payment state) | none |
| NEEDS_REVIEW | ELIGIBLE / INELIGIBLE | reviewer decision (maker-checker above the configured threshold) | none |
| ELIGIBLE | LIABILITY_SET | pure attribution (PLATFORM, PROVIDER, SHARED; UNDECIDED goes to NEEDS_REVIEW) | none |
| LIABILITY_SET | REFUND_FUNDED | PSP refund accepted | 4.2 step 2 |
| LIABILITY_SET or REFUND_FUNDED | CANCELLED | PSP refund failed | reverse of step 2 |
| REFUND_FUNDED | RECOVERY_OPEN | provider-attributed amount greater than zero (else RECOVERED) | none |
| RECOVERY_OPEN | RECOVERING | first allocation | 4.3 |
| RECOVERING | RECOVERED | outstanding equals zero | none |
| RECOVERY_OPEN or RECOVERING | PAUSED_DISPUTED | provider financial dispute opened | none; allocations suspended |
| PAUSED_DISPUTED | RECOVERING / WRITTEN_OFF / RECOVERED | dispute outcome | adjustment entries |
| RECOVERY_OPEN or RECOVERING | COLLECTIONS | no payout or balance to take within the policy period, or provider terminated | none |
| COLLECTIONS | RECOVERED / WRITTEN_OFF | receipt reconciled / write-off approved | 4.3 |

Allocation rules per run: cap per run and per period, schedule (instalments), priority order among several claims (oldest first), never below zero payable, never more than outstanding, all as parameters; no value is hardcoded.

### 5.2 Payout hold

Classes (`holdClass`): `LICENCE_EXPIRY`, `ADMIN_SUSPENSION`, `SUSPECTED_FRAUD`, `CONFIRMED_FRAUD`, `FINANCIAL_DISPUTE`, `COMPLIANCE_INVESTIGATION`, `REGULATORY_OR_JUDICIAL_ORDER`, `PERMANENT_TERMINATION`. Scope: `PROVIDER_FULL`, `PROVIDER_PARTIAL(amount)`, `TRANSACTION(paymentId[])`, `DISPUTED_AMOUNT(disputeId)`.

States: `PROPOSED`, `ACTIVE`, `REVIEW_DUE`, `APPEALED`, `PARTIALLY_RELEASED`, `RELEASED`, `CONVERTED`, `ORDER_PENDING`, `CLOSED`.

| From | To | Guard | Effect |
|---|---|---|---|
| (new) | PROPOSED | maker with `hold.place`; reason, class, scope, mandatory `reviewDueAt` chosen by a human (no default date supplied) | none |
| PROPOSED | ACTIVE | checker, not the maker, fresh MFA; or automated rule for classes where policy allows auto-place (placing is protective and reversible) | 4.4 place |
| ACTIVE | REVIEW_DUE | scheduler when `reviewDueAt` passes | none; escalation event. Expiry never auto-releases and never forfeits: it only forces a review |
| REVIEW_DUE | ACTIVE | review outcome keeps hold, sets a new `reviewDueAt` | none |
| ACTIVE or REVIEW_DUE | PARTIALLY_RELEASED / RELEASED | checker approval; undisputed amount computed by the pure function; for fraud and order classes release needs compliance or legal approver | 4.4 release |
| ACTIVE or REVIEW_DUE | APPEALED | provider appeal accepted for review | none; hold stays unless partial release approved |
| APPEALED | ACTIVE / RELEASED / PARTIALLY_RELEASED | appeal decision with written reason | release effect |
| ACTIVE or REVIEW_DUE | CONVERTED | approved attribution to a recovery claim | 4.4 convert |
| ACTIVE | ORDER_PENDING | `REGULATORY_OR_JUDICIAL_ORDER` with legal reference | none until the legal gate is validated |
| any non-terminal | CLOSED | zero remainder | none |

Class behaviour matrix (engineering structure; every threshold, period and wording is a parameter):

| Class | Who can place | Auto-place | Partial | Release authority | Provider sees |
|---|---|---|---|---|---|
| LICENCE_EXPIRY | ops, system from licence registry | yes | yes | finance + checker | status and class (wording by counsel) |
| ADMIN_SUSPENSION | ops admin | no | yes | finance + checker | status and class |
| SUSPECTED_FRAUD | risk, system | yes (reversible) | yes | risk + checker | neutral "under review" until counsel validates wording (tipping-off risk is a legal question) |
| CONFIRMED_FRAUD | risk + checker | no | yes | compliance + legal | per counsel |
| FINANCIAL_DISPUTE | system from dispute | yes | disputed amount only | auto on dispute WON for that amount, else checker | status, dispute reference |
| COMPLIANCE_INVESTIGATION | compliance | no | yes | compliance + checker | per counsel |
| REGULATORY_OR_JUDICIAL_ORDER | legal | no | per order | legal + two approvers | per counsel |
| PERMANENT_TERMINATION | ops + checker | no | n/a | settlement procedure, never forfeiture | status |

Suspension versus payout race: the payout run and hold placement take the same row lock on `PayProviderFinancialStatus` (one row per provider and currency); the payout claim happens under that lock after reading open holds, so a hold placed first excludes the amount and a payout claimed first is already SUBMITTED and untouchable (a later RETURNED payout re-enters the gate). Tested by A-9.

## 6. Policy schema and country overlays

Policy documents are versioned, effective-dated, append-only, published by maker-checker, and every evaluation stores the policy version id it used (reproducible). Resolution order: platform default, country overlay (`EG`, `SA`, `AE`), provider class, provider override; an override may only be stricter unless a second approver allows otherwise.

```
PayPolicyVersion { id, scope{country?, providerClass?, providerId?}, effectiveFrom, supersedes, status: DRAFT|PUBLISHED|RETIRED, makerId, checkerId, parameters: PayParameter[] }
PayParameter     { key, valueType, value: null | typed, status: UNVALIDATED | VALIDATED, validatedBy?, evidenceRef?, validatedAt?, countryRef }
```

Structural parameters (engineering invariants, may ship with values): never negative payable, `capPercent` is within 0 to 100, claims per payment unique, review date required, maker not equal to checker. Everything else is a legal or commercial parameter and starts `value: null, status: UNVALIDATED`.

Parameter keys (all start empty): `recovery.eligibilityWindow`, `recovery.liabilityRule`, `recovery.commissionOnRefund`, `recovery.pspFeeBearer`, `recovery.offsetCapPerRun`, `recovery.offsetCapPerPeriod`, `recovery.instalmentSchedule`, `recovery.priorityOrder`, `recovery.collectionsStartAfter`, `recovery.writeOffRule`, `recovery.terminationTreatment`, `recovery.providerDisputeWindow`, `reserve.rolling.percent`, `reserve.rolling.releaseAfter`, `reserve.risk.classes`, `hold.reviewIntervalMax`, `hold.autoPlaceClasses`, `hold.partialReleaseRule`, `hold.notificationByClass`, `hold.appealWindow`, `hold.escalationAfter`, `hold.orderRequiredFields`, `approval.thresholds` (empty means always two-person), `offsetAuthorisation.contractClause` (reference only). Each country overlay carries its own copy of each key.

The engine function `evaluateGate(operation, policy)` returns `ACTIVE` only if every parameter the operation lists is VALIDATED for the provider's country; otherwise `INACTIVE_UNVALIDATED` with the missing keys. This is an operation-to-parameters table in the contract package, so adding an operation forces declaring its parameters (a test fails otherwise).

## 7. Legal and country validation (D-FIN-LEGAL-VALIDATION-1)

- Tracked as its own register row (owner founder and counsel, Pending, Egypt first, then Saudi Arabia, then UAE). Agents never fill a value.
- Parameter register: the keys in section 6, per country, each with columns: key, country, value, status, validator, evidence reference, effective date. Held privately by counsel's process; the repo holds the empty schema only.
- Inactive-until-validated rule: operations in the table below are INACTIVE until their parameters are VALIDATED for the provider's country. Read-only evaluation, recording of events, simulation in mock and sandbox, protective hold placement with a human-set review date, and reports are always available.

| Operation | Parameters that must be VALIDATED |
|---|---|
| Fund a refund after payout from platform funds | `recovery.eligibilityWindow`, `recovery.liabilityRule`, `recovery.commissionOnRefund`, `recovery.pspFeeBearer` |
| Offset a future payout | the above plus `recovery.offsetCapPerRun`, `recovery.offsetCapPerPeriod`, `recovery.instalmentSchedule`, `offsetAuthorisation.contractClause` |
| Apply reserve or reserve to receivable | `reserve.*`, `recovery.liabilityRule` |
| Write-off, termination treatment | `recovery.writeOffRule`, `recovery.terminationTreatment` |
| Auto-place or auto-expire holds, partial release rules | `hold.autoPlaceClasses`, `hold.reviewIntervalMax`, `hold.partialReleaseRule` |
| Notify provider of a hold reason | `hold.notificationByClass` |
| Honour an order (legal disposition) | `hold.orderRequiredFields` and a legal reference per case |
| Any automatic bank debit | not offered |

## 8. Contracts, APIs, events, SDK

### 8.1 API surface (versioned `v1`, additive)

Product API (signed, through the existing product API controller; products never post to the ledger):
- `POST /pay/v1/refunds/{refundId}/evaluate` returns decision, liability split, gate status (ACTIVE or INACTIVE with missing keys).
- `POST /pay/v1/refunds/{refundId}/request-after-payout` creates the claim (idempotent by header key).
- `GET /pay/v1/payments/{id}/recovery` returns the claim and its children.

Admin (Control Center, scope GLOBAL_FINANCIAL_GOVERNANCE, `admin/payments/...`): policies (propose, approve, publish, list versions), parameters (validate, with counsel evidence reference), claims (list, review, attribute, pause, collections, write-off propose and approve), reserves (rules, balances), holds (propose, approve, review, partial release, convert, appeal decision, order registration), exposure and aging reports, approval inbox, audit history, kill switches (reuse).

Provider (Business, own organisation only): `GET /pay/v1/providers/me/balance` (available, pending, reserved, held, negative, in transit, per currency), `/upcoming-payouts`, `/deductions`, `/recoveries` (schedule), `/holds` (status and class as validated), `/statements`, `POST /disputes` (financial dispute), `POST /appeals`.

All writes require an idempotency key; all admin writes record actor, role, approval id, policy version id, request id.

### 8.2 Events (outbox, additive to the `kiorly-contracts` catalogue)

`pay.recovery.claim_opened`, `.claim_ineligible`, `.liability_set`, `.refund_funded`, `.allocated`, `.recovered`, `.written_off`, `.paused`, `.collections_opened`; `pay.hold.proposed`, `.activated`, `.review_due`, `.released`, `.partially_released`, `.appealed`, `.converted`; `pay.policy.published`; `pay.gate.inactive_blocked`; `pay.provider_balance.negative`. Payloads carry ids, amounts, currency, class and state only (no personal or card data; the existing card-secret scrubber stays in the path). Provider notifications go through the platform messaging hub, never a direct sender.

### 8.3 SDK shape (`kiorly-pay-contract`)

- `./recovery` and `./holds` (pure): types, machines, `evaluateRefundAfterPayout(input, policy)`, `attributeLiability`, `planOffsets`, `evaluateHold`, `computeReleasable`, `evaluateGate`, policy validators and JSON Schema, deterministic fixtures. No clock, no random, inputs explicit.
- `./client` additions: `pay.recovery.evaluate/request/get`, `pay.provider.balance/statements/recoveries/holds/appeals`. No admin methods in the product client.
- `./testkit` additions: simulated PSP failure injection (refund fail, timeout then success, duplicate and out-of-order webhook), policy fixtures with fake VALIDATED values clearly marked TEST ONLY and refused outside tests.

### 8.4 Statements and reports

Provider statement per period and currency: opening and closing balances; released, paid out, commission netted, recovery offsets, reserve funding and release, holds placed and released, receivable movements, PSP fee items; every line links a ledger transaction id. Recovery reconciliation: receivable balance versus open claims versus allocations; aging buckets by claim age; reserve adequacy; exposure dashboard (receivable total, negative-balance providers, held total by class, overdue reviews). All read from the ledger, never from derived caches that can drift (a reconciliation check compares them).

## 9. Admin Control Center and Business surfaces

Built only from `kiorly-ui-components` (dashboard engine, tables, status pills, steppers, forms, dialogs), four languages ar/en/fr/es, RTL for ar with amounts and ledger columns kept left-to-right, WCAG 2.2 AA, no hardcoded strings, every action with confirm step and approval trail.

| Surface | Screens |
|---|---|
| Admin Control Center | Policies and country overlays (versions, parameters with status pills UNVALIDATED/VALIDATED), caps and schedules, risk classes, reserves, negative balances, recovery claims (queue, detail with ledger lines), holds (queue, review due, partial release), provider disputes and appeals, collections, releases, recovery reconciliation, exposure dashboards, approval inbox (maker-checker), audit and approval history, kill switches |
| Kiorly for Business | Balance cards (available, pending, reserved, held, negative, in transit), upcoming payouts with deductions, recovery schedule, hold status with class and reason as validated, statements (download), dispute and appeal forms, message thread |

`[creative-tools]`: considered all six (21st.dev, UI8, HorizonX, UberDesigner, Spline, Forge by UI8). Used none now: design only, no UI built, no lookup made, 0 credits. Cache read first (`creative-lookups.md`): W252 already looked up data tables and tabs (21st table 28327 adapt as a pattern reference; UI8 medical admin kit needs a licence; HorizonX and Forge skipped). At build time (units U11 and U12): `kiorly-ui-components` first; 21st.dev for a data-table and approval-inbox pattern reference only; UI8 kit only if licensed and only as reference; UberDesigner, Spline and HorizonX not applicable (no marketing or 3D surface); Forge by UI8 only if a workspace has a matching project (was empty). Every new lookup is appended to the cache. Creative tools are never financial or legal evidence.

## 10. Migration, flags, safety, security, observability

### 10.1 Migration plan (additive only)

New tables: `PayPolicyVersion`, `PayPolicyParameter`, `PayApproval`, `PayRecoveryRoot`, `PayRecoveryClaim`, `PayRecoveryEvent` (append-only), `PayRecoveryAllocation`, `PayProviderFinancialStatus` (lock anchor), `PayReserveRule`, `PayHold`, `PayHoldEvent` (append-only), `PayAppeal`, `PayProviderDispute`, `PayCollectionCase`, `PayStatementSnapshot`. Two nullable columns on `LedgerTx` (`refKind`, `refId`) so postings link to a claim or hold without editing history. No existing column changes, no data backfill, no destructive step. Each migration has its own prefix and a rollback note (drop the new tables only if empty, since nothing else references them). The immutable historical migrations rule (G02 Option B) is not touched.

### 10.2 Flags and kill switches

- Flags (catalogue in `kiorly-contracts`, default ON per the flag policy): `pay.recovery_v1`, `pay.holds_v1`, `pay.provider_balance_views_v1`. ON means the code and screens exist and evaluation runs.
- The money gate is separate and is not a flag: the legal parameter gate (section 7). It is not a launch-lock bypass and nothing here touches G01 to G20, MFA-gated or LAUNCH_LOCKED flags.
- Kill switches reuse `PayKillSwitch` targets `recovery.offsets`, `recovery.funding`, `holds.autoplace`, `holds.release`, with the existing two-step lift. Flag off restores today's behaviour (the refusal at `ALREADY_RELEASED`, payouts without hold gate).

### 10.3 The four gates before real funds move

1. Mode: not mock or sandbox (existing mode guard; control plane refuses unapproved LIVE).
2. Legal parameter gate VALIDATED for the provider's country (section 7).
3. Per-operation kill switch not active, flag ON.
4. Approvals complete (maker-checker with fresh MFA where configured) and, for any deduction from provider money, the contract clause reference recorded.
Any failure yields a decision record with the failing gate; nothing moves.

### 10.4 Security and segregation of duties

New permission actions under the finance scope table: `policy.propose`, `policy.approve`, `parameter.validate`, `recovery.review`, `recovery.writeoff.propose`, `recovery.writeoff.approve`, `hold.place`, `hold.approve`, `hold.release`, `hold.order.register`, `appeal.decide`, `collection.record`. Rules: maker is never checker on the same object (reuse the commissions TWO_PERSON_RULE pattern); `parameter.validate` is held by counsel-designated users only and never by an agent role; fraud and order releases need a second function (compliance or legal); thresholds configurable, default always two-person; tenant and provider isolation by organisation id in every query (tenant-scope ratchet applies), provider endpoints read only the caller's organisation; no card data, no account numbers in any new table or log; audit rows append-only.

### 10.5 Observability

Metrics: claims by state and age, receivable total per currency, negative-balance providers, allocation failures, offsets per run, holds by class, reviews overdue, partial releases, gate-blocked decisions by missing key, reconciliation discrepancies, kill-switch activations, invariant sweep result. Alerts: any invariant breach (page), review overdue, receivable aging past the configured bucket, duplicate-recovery rejection spikes, outbox lag. The nightly sweep recomputes I1 to I10 from the ledger and compares with derived balances.

### 10.6 Rollback

Flag off or kill switch restores today's behaviour. Postings are compensating, so a wrong operation is reversed by a new entry, never by deletion. Tables are additive and unused when flags are off. Policy versions roll back by publishing a superseding version.

## 11. Acceptance criteria and test plan (quality target 9.9+)

Definition of 9.9+ for this programme (engineering): every row below passes on real PostgreSQL with simulated PSPs; mutation testing on the compiled owner code kills at least 95 percent of non-equivalent mutants per unit, equivalents listed one by one; zero skipped or weakened gates; an independent verifier (a different agent) re-runs the suite and the mutation sample and signs off; every claim carries an evidence label; the final report lists UNVERIFIED items rather than hiding them.

| Id | Scenario | Pass condition |
|---|---|---|
| A-1 | Full refund after payout | claim ELIGIBLE under a TEST-ONLY validated policy, postings as 4.2, receivable equals provider share, ledger balances |
| A-2 | Partial refunds after payout (several) | sum of claims never exceeds provider share paid (I6) |
| A-3 | Insufficient balance | no negative payable; receivable carries the rest; offset waits for next payout |
| A-4 | Concurrent refunds on one payment | exactly one root; total within cap; no deadlock under 50 parallel requests |
| A-5 | Duplicate request (same key) and replay | one claim, one set of postings, same response |
| A-6 | Duplicate and out-of-order PSP webhooks | final state identical to in-order delivery |
| A-7 | Payout offset | cash payout equals payable minus commission minus offset; order of deductions as specified |
| A-8 | Cap enforcement | offset never exceeds per-run or per-period cap; remainder scheduled |
| A-9 | Suspension versus payout race | hold and payout run in both orders under the row lock: never both a payout and a hold on the same money |
| A-10 | Static guard | no posting path from hold or payable accounts to any Kiorly revenue account; no forfeit account |
| A-11 | Termination with negative balance | receivable persists, COLLECTIONS opens, reserve applied only if policy VALIDATED, no deletion |
| A-12 | Suspended provider with earnings | funds held, none lost, provider sees status, release after review restores payability |
| A-13 | Partial hold and partial release | undisputed funds released, disputed amount stays; `PAYOUT_HOLD` equals open remainders (I5) |
| A-14 | Fraud investigation | auto-place reversible, release needs risk plus checker, neutral provider text when wording unvalidated |
| A-15 | Refund and chargeback overlap | one recovery root, no double recovery, WON and LOST paths |
| A-16 | Failed PSP refund and retries | compensating reversal, CANCELLED claim, retry succeeds without double posting |
| A-17 | Reconciliation discrepancy | injected mismatch is reported with type and ids; no auto-fix of ledger |
| A-18 | Unauthorised operations | each admin action refused for wrong role, wrong scope, maker equals checker, missing MFA; provider cannot read another provider |
| A-19 | Multi-tenant and multi-currency isolation | no cross-provider or cross-currency posting or read (I9) |
| A-20 | Inactive-until-validated | every operation in the section 7 table returns INACTIVE_UNVALIDATED with missing keys when a parameter is empty; the table covers every operation (test fails on an undeclared one) |
| A-21 | Four gates | LIVE mode without any one gate moves nothing and records the failing gate |
| A-22 | Ledger invariants property test | random operation sequences keep I1 to I10 |
| A-23 | Policy versioning | decision reproducible from stored policy version id |
| A-24 | Audit and outbox | each transition has an event row, one outbox event, exactly once |
| A-25 | End-to-end scenarios | customer refund after payout through product SDK to provider statement, admin approval inbox, provider appeal; suspension through partial release |

Known contract drift to resolve first (U1): `kiorly-pay-contract` version differs between `package.json` (2.0.0), README (1.4.0) and the marketplace vendored tarball (2.2.0). The unit must pin the source of truth before adding an entry point.

## 12. Work breakdown (units, order, owners, boundaries)

Owner suggestions: Claude agents for ledger, state machines, concurrency and contracts; DeepSeek for screens from the component kit and i18n strings (it needs a precise brief per screen); Kimi for independent verification, mutation review and docs. The coordinator dispatches. Evidence for every unit is its own tests plus mutation runs; none is deployable to move funds until section 7 is validated.

| Unit | Scope | Repo and owned paths | Depends on | Acceptance | Owner suggestion |
|---|---|---|---|---|---|
| U1 | Contract and pure engine: types, both machines, policy schema, parameter registry, `evaluateGate`, pure evaluators, fixtures; resolve version drift; semver minor | kiorly-pay-contract: new `src/recovery/**`, `src/holds/**`, `src/policy/**`, tests | none | A-20 (pure), A-22 (pure), machine exhaustive tests, mutation on pure code | Claude |
| U2 | Ledger accounts, postings, invariants I1 to I10, migration for `LedgerTx.refKind/refId`, nightly sweep module | backend-components new `src/pay/recovery/ledger-recovery.ts`, `src/pay/invariants.ts`; migration in the Pay schema owner repo | U1 (types) | A-10, A-22, A-19 on real Postgres | Claude |
| U3 | Policy store, versions, country overlays, maker-checker `PayApproval`, parameter validation workflow, gate service | backend-components new `src/pay/policy/**`; migrations | U1 | A-18, A-20, A-21, A-23 | Claude |
| U4 | Refund-after-payout claim: eligibility, liability, funding via the existing refund path, replace the `ALREADY_RELEASED` refusal behind the flag | backend-components new `src/pay/recovery/claim.service.ts`; one guarded call site edit in `pay.service.ts` (coordinate) | U1, U2, U3 | A-1, A-2, A-5, A-6, A-16 | Claude |
| U5 | Recovery execution: balance recovery, payout offsets through a new deduction port ordered after commission netting, caps, schedules, reserves, negative balance, termination, collections, write-off | backend-components new `src/pay/recovery/allocation.service.ts`, `reserve.service.ts`, `collections.service.ts`; port in `src/common/payout-deduction-port.ts` | U4 | A-3, A-4, A-7, A-8, A-11 | Claude |
| U6 | One recovery root across refund, dispute, chargeback; chargeback-after-payout through claims; provider financial disputes (intake, pause, outcome) | backend-components new `src/pay/recovery/root.service.ts`, `provider-dispute.service.ts` | U4 (parallel with U5) | A-15 | Claude |
| U7 | Hold engine: model, classes, machine, ledger moves, payout hold gate under row lock in `runPayouts` (via a new `PayoutHoldGatePort`), review scheduler and escalation, partial release, order registration (inactive) | backend-components new `src/pay/holds/**`; port in `src/common/payout-hold-gate-port.ts` | U2, U3 (parallel with U4) | A-9, A-12, A-13, A-14 | Claude |
| U8 | Appeals, provider notifications through the messaging hub, escalation to legal and compliance | backend-components new `src/pay/holds/appeal.service.ts`, notification mapper | U6, U7 | A-14, A-24 | Claude or DeepSeek (service), Kimi review |
| U9 | Statements, recovery reconciliation, aging, reserve and exposure reports, reconciliation checks registered through an extension point | backend-components new `src/pay/recovery/reports.service.ts`, `recovery-reconcile.ts` | U5, U6, U7 | A-17, statement ties to ledger | Claude |
| U10 | Public API, SDK client additions, event catalogue and flag entries (contract-first stubs after U1; final after U4 to U7) | pay-contract `./client`; kiorly-contracts additive (events, flags, schemas); backend-components controllers `src/pay/recovery/*.controller.ts` | U1 (stubs), U4 to U7 (final) | contract tests, OpenAPI drift gate, client round trip | Claude |
| U11 | Admin Control Center screens | marketplace `apps/ops` host files for the new pages, `kiorly-ui-components` additive extension points only | U10 stubs | a11y, ar RTL, four languages, no hardcoded text, screenshot review | DeepSeek, Claude review |
| U12 | Kiorly for Business provider views | business-mobile and business web from the component kit | U10 stubs | same as U11, provider isolation | DeepSeek, Claude review |
| U13 | Cross-unit scenario suite, concurrency and chaos tests, mutation gate, independent verification | test directories only, per repo | U4 to U9 | all of A-1 to A-25 green, mutation at the stated bar | Kimi (independent), Claude |
| U14 | Observability, runbooks, kill switch wiring, rollout and rollback rehearsal on TEST (simulated PSP only), parameter validation runbook for counsel | backend-components metrics, Clinic `_docs/runbooks/` new files | U3, U7 | alerts fire in a drill, rollback drill, A-21 | Claude |

Order and parallel sets: U1 first. Then U2, U3 and U10 stubs in parallel. Then U4 and U7 in parallel. Then U5, U6 and U8 in parallel. Then U9. U11 and U12 start from U10 stubs with fixtures and run parallel to the engine. U13 and U14 close. Critical path: U1, U3, U4, U5, U13.

Boundaries to avoid collisions:
- W473 (R074 renewal dedupe, R078 reconcile per payment mode) works in `pay-reconcile.service.ts`, subscription renewal code and possibly a unique-constraint migration. It must not implement refund-after-payout, payout reversal, holds, new accounts or changes to `runPayouts`. Proposed U9 hook into reconciliation is an additive file registered through an extension point after W473 merges; U4 touches only the one `ALREADY_RELEASED` call site in `pay.service.ts`, after rebasing on W473's merge.
- Each unit claims its exact paths in the claims table; migrations use per-unit prefixes; generated files (OpenAPI, flag catalogue, lockfiles) are regenerated, never hand-merged; shared hand-written files (module registration, schema) are merged by union.

## 13. Requirements ledger proposals (mailbox only, ledger never edited here)

- R076 (refund after payout): current label PARTIAL, FIXTURE_TESTED for the refusal only. Proposed: status IN_PROGRESS (design approved, units U4 to U6, U9). Closure evidence: A-1 to A-8, A-15, A-16.
- R082 (suspended provider, funds due): current PARTIAL. Proposed: IN_PROGRESS (units U7, U8, U9). Closure evidence: A-9, A-12 to A-14.
- New rows to propose: legal-gate rule (A-20, A-21), recovery reconciliation and aging (A-17), provider transparency views (U12), maker-checker coverage on Pay (A-18).
- G01 mapping note: R076 and R082 stay open until their closure evidence exists; legal validation is a separate dependency (D-FIN-LEGAL-VALIDATION-1) and an unvalidated country keeps the operation INACTIVE, which is a recorded, intended state and not a defect.

## 14. Open items

1. D-FIN-LEGAL-VALIDATION-1: counsel and founder per country (Egypt first). Everything in section 7.
2. Which repo owns the Pay Prisma schema after the split (migration home), confirm with W433 and W469 owners before U2.
3. Contract package version drift (section 11) before U1.
4. Whether payout approval is maker-checker enforced today (CODE-READ shows an actor parameter only): confirm during U3, fix inside U3 if not.
5. Provider-services Pay-related code was not audited in depth (UNVERIFIED).
6. Policy on provider-facing wording for fraud-class holds (tipping-off) is a counsel question, shown to providers as a neutral status until validated.

## 15. Founder decision 26 Dec 2026: inactive-until-validated (additive, W492)

Added after the design; no unit, ordering or acceptance item above is changed. Coordination: W479 (unit U1) implements against sections 6, 7 and 12 as written; this section only restates the founder's rule for the policy and gate work (U1 policy schema, U3 policy store) and adds the lifecycle names.

- Decision: D-FIN-LEGAL-VALIDATION-1 governance status APPROVED_WITH_CONDITIONS (26 Dec 2026). Professional validation stays PENDING_LEGAL, a separate status that approval or implementation never closes. Packs and matrix: `_docs/governance/validation-packs/`, `_docs/governance/COUNTRY_FINANCIAL_READINESS_MATRIX.md`; register: `_docs/governance/COUNTRY_LEGAL_VALIDATION_REGISTER.md`.
- Fail-closed parameter handling: a missing, empty, expired, suspended or UNVALIDATED parameter makes `evaluateGate` return `INACTIVE_UNVALIDATED` with the missing keys; no default value is substituted; no operation guesses.
- No cross-country fallback: a provider's country resolves only that country's overlay (`EG`, `SA`, `AE`); a missing overlay is INACTIVE, never the platform default's legal value and never another country's value. Platform defaults may carry structural invariants only (section 6).
- Policy lifecycle names (for U3 and the Control Center): `DRAFT`, `PENDING_VALIDATION`, `VALIDATED`, `APPROVED`, `SCHEDULED`, `ACTIVE`, `SUSPENDED`, `EXPIRED`, `SUPERSEDED`. Only `ACTIVE` (within effective-from and expiry or review-by) is operational; an entered value is not operational by itself; `SUSPENDED` and `EXPIRED` fail closed. This refines, and does not replace, the `PayPolicyVersion` status values in section 6, which U1 and U3 may map to these names; the mapping is a U3 decision recorded in its PR.
- Historical reproducibility: every evaluation stores the policy version it used; a policy change never alters past transactions.
- Scope of the lock: only the money-moving operations that list an unvalidated parameter (section 7 table) stay INACTIVE. Lawful release, lawful refunds before payout, read-only evaluation, simulation, reports and protective manual holds with a human-set review date are never locked by an over-broad switch.
- Full technical build and TEST and LIVE deployment of the inactive capability proceed; deployment is never authorisation to move real funds.

