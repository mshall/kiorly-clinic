# AH-C2 P12-16 step 1: static inventory of `PaymentIntent` reads and writes, and the PR split for P12-16 / P12-17 (W799, 27 Dec 2026)

Status: **STATIC / PROPOSAL (docs only).** Nothing was run, built, deployed, flagged or merged. No secret, no PHI, no real data, no card data; public-safe (no hosts, accounts or row values). Money stays MOCK. No MFA-gated or LAUNCH_LOCKED flag, launch guard or G01-G20 item is touched or proposed to change. Nothing here marks an AH-C2 criterion MET.
Labels: **STATIC** (source read, no execution), **PROPOSAL**, **UNVERIFIED**, **OPEN** (decision not taken here).

Context: the coordinator adopted route R2-b (class C, 27 Dec 2026; record in `_docs/architecture-hardening/FOUNDER_PENDING_DECISIONS.md`, recommendation in `AH_C2_P12_15_PAY_ROUTE_R2_RECOMMENDATION_2026-12-27.md`). This is step 1 of P12-16 as that document defines it: a committed inventory, by module and file, of how the Marketplace reaches `PaymentIntent`. Steps 2 to 4 (wiring, hazard replacement, tests) are not started.

## 0. Method and the answer in five lines

Method (STATIC, reproducible): `git grep -E "(paymentIntent|PaymentIntent)\.(find*|count|aggregate|groupBy|create*|update*|upsert|delete*)"` over `src` (spec and test files excluded) of backend-components at the commit the Marketplace pins, `e1b680de` (`libs.lock.json`, version 0.34.0), plus the Marketplace's own `apps/api/src` at `origin/main` `0b860deb` (read only). A test double (`pay-orchestrator.fake-db.ts`) is excluded. Each match is one call site; a line with two calls counts twice. Kinds: POINT (`findUnique`, `findUniqueOrThrow`, `findFirst`), LIST (`findMany`), AGG (`count`, `aggregate`, `groupBy`), WRITE (`create*`, `update*`). Nested reads through `include` or a join on another money table are NOT counted as `PaymentIntent` sites; they are listed separately (section 5).

1. **The recorded counts reproduce exactly: 88 reads (53 POINT, 24 LIST, 11 AGG) and 57 writes, 145 call sites in 22 files** (STATIC). Appendix A lists every site.
2. **Only 8 of the 145 sites (8 reads, 0 writes) sit in modules other than `pay`.** They are the true "caller" surface: commissions 2, enterprise-ops 1, family-hub 1, finance-documents 1, ops 2, patient-pay 1. The other 137 sites (80 reads, all 57 writes) are inside the `pay` module, which is the Pay owner's own engine.
3. **All 57 writes are inside the owner engine** (`pay.service.ts` 35, `pay-orchestrator.service.ts` 19, `pay-reads.handle.ts` 1 (`claimSub`), `pay-payouts.service.ts` 1, `pay-started-sweeper.ts` 1). After the switch they run at the owner, not in the Marketplace. P12-16 therefore does not rewrite 57 writes: it makes sure **no Marketplace-resident code path reaches them except through a signed command** (section 4).
4. **Existing owner surfaces cover most caller reads; the gaps are small and named** (section 3): 3 owner ports exist today (`pay-owner`, `payOrder`, `payReads`); 5 new read operations cover the 8 caller reads, plus 3 to 4 more only if the Pay admin controllers stay mounted in the Marketplace (section 3.3).
5. **Decided and open items:** `RefundDestinationChoice` is MARKETPLACE-owned (decided 27 Dec 2026, class B, section 6). Open: where the Pay admin controllers are served after the switch (section 3.3), and whether `commissions` needs a `commission-owner` port at all (section 7: STATIC answer, probably not).

## 1. The surfaces that exist today (STATIC)

| Surface | Ops | Kind | Where |
|---|---|---|---|
| `pay-owner` signed HTTP port (`PayOwnerPort`) | `createIntent`, `refund`, `release`, `capture`, `hold`, `requestPayout`, `createPayLink` (commands, `idempotencyKey` required); `getIntent` (point read by `paymentId` or `bookingId`, tenant scoped) | commands plus 1 point read | backend-components `src/common/ports/pay-owner-port.ts`, `src/pay-owner-port/` |
| `payOrder` service handle (zone PROVIDER) | read `getIntent`, `getPaymentLink`; commands `createOrderIntent` (SURGICAL_FEE only), `postFeeReceived`, `createPaymentLink`, `cancelPaymentLink`, `reverseFeeLedger` | revenue-assurance and instalment links | `owner-port-catalogue.ts`, `pay/pay-order.handle.ts` |
| `payReads` service handle (zone PROVIDER) | reads `listBySubject`, `getByIds` (ids <= 200), `listBySubjectRef`, `countRefundedByBooking`; command `claimSub` | fact-only reads (ids, amounts, status, dates; no card, PSP or checkout data), bounded (limit <= 500) | `owner-port-catalogue.ts`, `pay/pay-reads.handle.ts`; Marketplace `common/pay-reads-provider.ts` binds it (remote when `SVC.payReads` is bound, else the same handle over the local database) |

The Marketplace already has a typed switch (`PAY_OWNER_IS_REMOTE`) and a single provider for `payReads`. So "route R2-b" for reads is mostly **extending `payReads` additively**, not building a new mechanism. This refines finding C2 of the recommendation: the existing owner read surface is `getIntent` plus the four `payReads` reads, not only `getIntent`.

## 2. Inventory by module (STATIC)

Role: **CALLER** = code that stays in the Marketplace process and reads `PaymentIntent` directly (must be routed). **ENGINE** = Pay owner code (runs at the owner after the switch; needs no port, but must not stay mounted in the Marketplace). **ADMIN** = Pay admin or dashboard HTTP reads inside the `pay` module; their routing is OPEN (section 3.3). **DEV** = non-production controller.

### 2.1 CALLER sites outside `pay` (8 reads)

| # | File:line | Kind | What it reads | Existing owner op that covers it | Gap and new read operation (PROPOSAL) |
|---|---|---|---|---|---|
| C-1 | `commissions/commission-query.service.ts:159` | LIST by `id in paymentRefs` (per payout) | full rows; the code sums `amountMinor`, `refundedMinor`, `rewardPostedMinor`, `sponsoredPostedMinor`, `corporatePostedMinor` | `payReads.getByIds` returns `amountMinor`, `rewardMinor`, `refundedMinor` but **not** the three `*PostedMinor` fields | **N-1** `payReads.getPostedByIds` (ids <= 200): returns `id`, `amountMinor`, `refundedMinor`, `rewardPostedMinor`, `sponsoredPostedMinor`, `corporatePostedMinor`. No new tenant, no card data |
| C-2 | `commissions/commission-settlement.service.ts:37` | LIST by `clinicId in`, purpose DEPOSIT, `capturedAt` range | only sums refunds and lost-dispute amounts | none | **N-2** `payReads.sumDepositOutcomes` (aggregate): input clinic ids and period; output `refundsMinor`, `chargebacksMinor` per currency. An aggregate, so no row leaves the owner |
| C-3 | `enterprise-ops/patient-account-lookup.ts:26` | POINT by id, select `sub`, `bookingId` | 2 fields | `payReads.getByIds` (both fields in `PayFact`) | none |
| C-4 | `family-hub/family-hub.service.ts:86` | LIST `OR(bookingId in, sub with no booking)`, 3 statuses, newest 30 | facts (id, status, amount, currency, dates, clinic) | `payReads.listBySubject` covers the subject part only; booking ids of other family members are not covered | **N-3** `payReads.listByBookingIds` (ids <= 200, statuses filter, limit <= 100), subject check done by the owner against the caller's claim |
| C-5 | `finance-documents/finance-documents.service.ts:22` | POINT by id, full row (receipt) | receipt fields (UNVERIFIED which columns; the receipt also audits `PaymentIntent`) | `payReads.getByIds` with `sub` gives amounts and status | **N-4** `payReads.getReceiptFacts` (id plus subject): the receipt column set, fixed and card-free; exact columns UNVERIFIED until step 2 |
| C-6 | `ops/control-center-patient-admin.service.ts:79` | POINT by id, select `sub`, `bookingId` | 2 fields | `payReads.getByIds` | none |
| C-7 | `ops/internal-dashboards.service.ts:682` | POINT by id, select `status`, `amountMinor`, `currency` | 3 fields | `payReads.getByIds` | none |
| C-8 | `patient-pay/patient-pay.service.ts:57` | POINT by id with its refunds | status, amounts, refunds, plus fields the presenter uses (`pspRef`, `checkoutUrl`, `product`, `idempotencyKey`, `bookingId`, `orderRef`) | `payReads.getByIds` gives refunds and amounts, **not** the checkout and orchestration fields | **N-5** `payReads.getPatientPaymentView` (id plus subject): the patient-safe view with `nextAction` already computed at the owner (the presenter helpers `stateOf` and `nextAction` are Pay engine code) |

Result: 3 of 8 covered as they are (C-3, C-6, C-7); 5 need the new read operations N-1 to N-5. All are bounded, tenant or subject scoped, fact-only, with `carriesCardData` refused on both sides (invariants I-4, I-5, I-6).

### 2.2 Marketplace-resident sites that are not in the 88 and 57 (STATIC)

These are in `apps/api/src` of the Marketplace (revenue-assurance is the 8th Pay-touching module and lives there, not in backend-components) and the raw-SQL hazards W643 named.

| # | File:line | What | Today | Needs |
|---|---|---|---|---|
| M-1 | `revenue-assurance/ra-finance.service.ts:174` | `tx.paymentIntent.findUnique` inside a transaction, taken only when `payOrder` is not bound | already switches to `payOrder.getIntent` when bound | the in-transaction fallback must be removed (a Marketplace statement on a money table) and the fee flow made a saga (I-7); W643 hazard 1 |
| M-2 | `growth/rewards/reward-expiry.job.ts:72-74` | raw SQL `NOT EXISTS` on `PaymentIntent` per booking (lot expiry) | cross-table SQL | **N-6** `payReads.bookingsWithCaptured` (booking ids in, returns the subset with a captured intent, and the subset with a `CREATED` intent); the job then filters in the Marketplace. W643 hazard 2 |
| M-3 | `growth/corporate/corporate-benefit.service.ts:131` | raw SQL `NOT EXISTS` on `PaymentIntent` per booking | cross-table SQL | the same **N-6**. W643 hazard 3 |
| M-4 | `growth/rewards/reward-reconcile.job.ts:56-65` | raw SQL joining `PaymentIntent`, `Refund`, `RefundDestinationChoice` and `RewardLot` | a four-way join across the two future databases | cannot be one query after the split: owner returns per-refund facts for given refund ids (**N-7** `payReads.refundFactsByIds`, bounded, ids <= 200) and the Marketplace compares against its own `RewardLot`. Depends on the `RefundDestinationChoice` owner (section 6). W643 hazard 4 |
| M-5 | `passport-finance/*`, `growth/payment-signals`, care-hub, continuity, referral | payment facts | already read through `PAY_READS` (`payReads`) | none known (STATIC); confirm in step 2 that no direct model access remains |

### 2.3 `pay` module (137 sites: 80 reads, 57 writes), by file

| File | POINT | LIST | AGG | WRITE | Role | Routing after the switch |
|---|---|---|---|---|---|---|
| `pay/pay.service.ts` | 21 | 5 | 2 | 35 | ENGINE (create, capture, refund, release, hold, payout run, webhooks, sweeps, disputes); the 2 AGG (lines 1119, 1125) and the held-for-review list (788) feed admin summaries | engine runs at the owner; the 3 admin reads follow section 3.3 |
| `pay/orchestration/pay-orchestrator.service.ts` | 17 | 0 | 1 | 19 | ENGINE (orchestrated intents, attempts, failover, links) | at the owner |
| `pay/pay-reads.handle.ts` | 1 | 3 | 1 | 1 | the existing owner read handle (`payReads`) | at the owner; this is where N-1 to N-7 are added |
| `pay/pay-order.handle.ts` | 2 | 0 | 0 | 0 | the existing `payOrder` handle | at the owner |
| `pay/pay-reconcile.service.ts` | 1 | 4 | 0 | 0 | ENGINE job (daily reconciliation) | at the owner; its `$queryRaw` sites (6 in the file) stay on the owner database |
| `pay/pay-unified.service.ts` | 1 | 3 | 1 | 0 | ENGINE and ADMIN (bank IPN match, risk score, analytics `groupBy` line 160, export line 203) | engine part at the owner; analytics and export follow section 3.3 |
| `pay/orchestration/pay-control-center.controller.ts` | 1 | 1 | 5 | 0 | ADMIN (`admin/payments/*`: summary, transactions, transaction detail, refunds, payouts, reconciliation) | OPEN, section 3.3 |
| `pay/orchestration/pay-control-plane.service.ts` | 0 | 1 | 1 | 0 | ENGINE control plane (open intents per provider account before a disable; context list) | at the owner |
| `pay/orchestration/pay-link-reconcile.ts` | 0 | 3 | 0 | 0 | ENGINE job | at the owner |
| `pay/orchestration/pay-started-sweeper.ts` | 0 | 0 | 0 | 1 | ENGINE job | at the owner |
| `pay/pay-ledger.ts` | 1 | 0 | 0 | 0 | ENGINE (currency lookup inside a ledger transaction) | at the owner |
| `pay/pay-payouts.service.ts` | 0 | 0 | 0 | 1 | ENGINE (payout cancel) | at the owner |
| `pay/refund-destination.service.ts` | 1 | 0 | 0 | 0 | ENGINE (refund destination; the choice row is read at `pay.service.ts:576`, and after the switch the Pay owner calls the Marketplace port to get it) | at the owner; see section 6 |
| `pay/dev-pay.controller.ts` | 2 | 1 | 0 | 0 | DEV (`dev/payments`) | must not be mounted in the Marketplace (mount condition UNVERIFIED) |
| (test double `pay-orchestrator.fake-db.ts`) | - | - | - | - | excluded | n/a |

Totals check: POINT 53, LIST 24, AGG 11, WRITE 57 = 145 (STATIC; appendix A).

## 3. Mapping and new read operations (PROPOSAL)

### 3.1 Coverage summary

| Group | Sites | Covered by an existing op | Needs a new read op |
|---|---|---|---|
| Commands (all 57 writes) | 57 | engine at the owner; Marketplace reaches it through `pay-owner` commands (`createIntent`, `refund`, `release`, `capture`, `hold`, `requestPayout`, `createPayLink`) and `payOrder`/`payReads` commands | commands for the paths in section 4 that have no port command yet: UNVERIFIED until step 2 maps each Marketplace controller to its command |
| CALLER reads (2.1) | 8 | 3 | 5 (N-1 to N-5) |
| Marketplace raw SQL and fallbacks (2.2) | 4 | 0 | 2 (N-6, N-7) plus removal of the M-1 fallback |
| ENGINE and owner-handle reads and aggregates | about 65 | n/a, run at the owner | none |
| ADMIN reads and aggregates | about 12 (control center 7, `pay.service` 3, `pay-unified` 2; the 3 DEV reads are not counted) | none | 0 if served by the owner (3.3, option 1); about 4 if they stay in the Marketplace (option 2) |

65 + 12 + 3 DEV = 80 reads inside `pay`. The ENGINE and ADMIN split is approximate where a file mixes roles (STATIC; the exact split is step 2).

### 3.2 Properties every new read operation must have (PROPOSAL, restates I-4 to I-6)

Tenant and subject scoped (another tenant's id answers like a missing one, 404 `PAY_OWNER_NOT_FOUND`); bounded (ids <= 200, limit <= 500, period bounded); fact-only (no card, PSP, checkout-secret, or evidence fields); aggregates return totals, never rows; owner down or slow gives a typed 503, never an empty list or a zero (a zero total in revenue assurance would read as "nothing to reconcile"); contract test with 0 card-data fields; parity test against the old in-process query on a fixture matrix (V-4 of the recommendation).

### 3.3 OPEN: where the Pay admin controllers are served (not decided here)

Two shapes. **Option 1 (smaller, preferred by W799 as a PROPOSAL):** the `pay` module's controllers (`admin/payments/*`, `dev/payments`, `pay/*` product API) are not mounted on the Marketplace business process; the edge routes those paths to the owner (this is the same mechanism P12-08 uses for the reference, help and status routes, and the W643 condition that the owner stops serving Marketplace business routes). Then the 12 ADMIN sites need no new operation. **Option 2:** the controllers stay on the Marketplace and read through about 4 more owner operations (`payAdmin.summary`, `listTransactions`, `getTransactionDetail`, `heldForReview`). Option 2 doubles the surface that must pass the V-4 parity test. Which one holds depends on the T3 routing read (how the owner process is reached; W661 task T3, P12-08) which is UNVERIFIED. P12-08's money-path rules already wait for T3.

## 4. What must not stay mounted or reachable in the Marketplace (STATIC checks for step 2)

| Check | Why | Evidence needed |
|---|---|---|
| No Marketplace module imports `PayService`, `PayOrchestratorService`, `PayPayoutsService` or `PayReconcileService` and calls them in process | an in-process call would write `PaymentIntent` on `kiorly_marketplace` | a lint or scanner rule (the boundary scanner W783 already has a reach finder; add the Pay engine classes) |
| `PayModule` controllers and jobs (sweepers, reconcile, reminders) are not registered in the Marketplace module graph | the engine would run twice, or fail with 42P01 | the boot test T-A8 of W643 |
| `PrismaService` of the Marketplace has no `paymentIntent` delegate in its generated client | T-B1: 0 of 19 money tables on `kiorly_marketplace` (19 after the `RefundDestinationChoice` decision, section 6) | `prismaClient.schema` of the Marketplace, W643 T-B1 |
| The 4 hazards of section 2.2 are gone | cross-database SQL and a transaction across databases | grep returns 0; saga tests V-6 |

## 5. Money reads outside the 88 (STATIC, for P12-16 scope)

`PaymentIntent` is one of 19 PLATFORM money tables (20 before the `RefundDestinationChoice` decision, section 6); the same modules also touch the others. Not inventoried here (out of the 88 and 57), but they are in P12-16's scope and the inventory in step 2 must extend to them: `commissions` reads `payout` (2 sites) and `refund`/ledger tables; `ops` (`executive-dashboard.service.ts` 4, `internal-dashboards.service.ts` 3); `patient-pay.service.ts:122` reads `Refund` joined to `PaymentIntent` through a relation (`where payment: { sub }`), which the `PaymentIntent` grep does not see. UNVERIFIED counts: a follow-up grep for the other 19 tables is part of step 2 (PROPOSAL: same script, model name parameterised, output committed).

## 6. DECIDED: `RefundDestinationChoice` is owned by MARKETPLACE (coordinator, class B, 27 Dec 2026)

Decision source: `AH_C2_REFUND_DESTINATION_CHOICE_OWNER_RECOMMENDATION_2026-12-27.md` (W800). The evidence W799 listed before the decision stays below for the record (STATIC).

| # | Evidence | Says |
|---|---|---|
| E-1 | backend-components `src/model-databases.json` line 494 and platform `table-database-map.json` (basis "inferred") | PLATFORM |
| E-2 | data-split rule D6 and W643 route R3 text | PLATFORM |
| E-3 | `AH-C2-WS1-NONOWNED-CLASSIFICATION-V3-1`: PLATFORM, transitional, wave exit PV2 | PLATFORM (transitional) |
| E-4 | `owner-port-catalogue.ts` line 32, `ZONE_READ_OWNER`: MARKETPLACE | MARKETPLACE |
| E-5 | Marketplace `growth/rewards/rewards-port.service.ts:25` creates the row in a Marketplace transaction | the writer is Marketplace code |
| E-6 | `pay/pay.service.ts:576` reads it through `zoneReads.of('RefundDestinationChoice')` | the Pay owner is a reader |
| E-7 | Marketplace `reward-reconcile.job.ts:65` joins `Refund` to it in raw SQL | the Marketplace is also a reader |
| E-8 | registry and orphan-check documents: conflict recorded, not decided | n/a |

Corrections to the first version of this section (noted by W800): (a) **call direction:** the Pay owner calls the Marketplace port to read the choice, and the Marketplace writes the row; it is not a Marketplace read of Pay data. (b) **the "20 tables" count** is the count in W643's tests (T-B1 to T-B3), not a founder-set closure criterion; changing it to 19 is a test and registry change, not a weakening of criteria 2, 3 or 9.

Consequences (from the decision; docs only here, nothing applied): `payLedger.models` 20 to 19; a declared MARKETPLACE override and a `table-ownership.json` row; regenerate the map pair; `ZONE_READ_OWNER` unchanged; wave manifest stays 164 models and W4 stays 31; T-B1 to T-B3 count 19 tables; in this inventory PR-3 drops `recordRefundDestination` and N-7 becomes `refundFactsByIds`. The owner-side read at E-6 becomes a call through a Marketplace-owned port (a reverse direction call, new port operation to be designed in P12-16 step 2; fail closed with a typed 503 as for every owner port). **Status: DECIDED; execution Not started.**

**Implementation form (coordinator, class B, 26 Dec 2026, W825):** ownership is declared MARKETPLACE, but the model is applied as W818's KERNEL-VARIANT: it sits in `replicatedKernel.models` (db `ALL`) so PLATFORM keeps its empty copy, with no `DROP TABLE` anywhere and `data-split check` green. The "19 tables" count above (T-B1 to T-B3, `payLedger.models`) is unchanged by this. Interim cost: the map says a copy in every database (never read across) until the class G row `AH-C2-P12-16-RDC-PLATFORM-DROP` in `_docs/architecture-hardening/FOUNDER_PENDING_DECISIONS.md` executes. PR-3 and N-7 text is unchanged (the Marketplace still writes the row; N-7 stays `refundFactsByIds`).

## 7. P12-17 (`commission-owner` port): STATIC answer to the UNVERIFIED call-site check

P12-17 says the port is needed only if `commissions` reads `PaymentIntent` in process. **It does:** two LIST sites (C-1 and C-2, sections 2.1). But both are covered by the `payReads` extension (N-1, N-2), and the owner of those operations is Pay, not Commission. STATIC conclusion (PROPOSAL): **a separate `commission-owner` port is not needed for `PaymentIntent`**; the commissions module consumes `payReads`. P12-17 reduces to N-1 and N-2 inside P12-16, unless step 2 finds a commission-owned write path (the module reads `payout` and writes claims in its own tables; none of its writes touch `PaymentIntent`, STATIC from the grep: 0 WRITE sites outside `pay`). If the coordinator accepts this, P12-17's row can be marked "folded into P12-16 (N-1, N-2)" rather than deleted.

## 8. Proposed PR split for P12-16 and P12-17 (PROPOSAL; risk 4 each)

All PRs are risk 4 (money). Reviewer rule for every one: **two reviewers, from two different model families** (one of them not the author's family), plus the financial checklist of `SPECIALIST_REVIEW_POLICY.md`; the author never reviews their own PR; review recorded by SHA; CODEOWNERS owner and the Pay owner for any file under `pay/` or `pay-owner-port`. MOCK money, TEST only, flags unchanged, no legal value touched.

| PR | Repo | Content | Depends on | Rollback | Evidence label to reach |
|---|---|---|---|---|---|
| **PR-0** (decision, not code) | Clinic docs | `RefundDestinationChoice` owner decision DONE (section 6, class B); the section 3.3 option decision remains | T3 routing read for 3.3 | n/a | decision recorded |
| **PR-1** | Clinic docs plus a script in the Marketplace `tools/` | The inventory as a reproducible script and a committed snapshot (this document, section 2 and appendix A, parameterised by model) extended to the other 19 money tables (section 5); a CI check that the count has not grown | none | revert | FIXTURE_TESTED |
| **PR-2** | backend-components (additive minor) | Read operations N-1 to N-5 on `payReads`, with contract tests (0 card fields, cross-tenant 404, typed 503, bounds) and the parity fixture matrix (V-4, V-5) | PR-1 | unpublished ops are unused until PR-4 | FIXTURE_TESTED |
| **PR-3** | backend-components (additive minor) | N-6 and N-7 (raw-SQL replacements; N-7 is `refundFactsByIds`). No `recordRefundDestination` command: the Marketplace keeps writing the row (section 6) | PR-0, PR-2 | same | FIXTURE_TESTED |
| **PR-4** | Marketplace | wire the 8 caller sites (C-1 to C-8) to `payReads` and remove direct `PaymentIntent` access; remove the M-1 fallback; replace M-2 to M-4 raw SQL by N-6 and N-7; saga for the reward, sponsorship, corporate and fee flows (I-7), tests V-6 | PR-2, PR-3 | unset `PAY_OWNER_PORT_REMOTE`, repoint URL, restart (I-8) | FIXTURE_TESTED, then MEASURED-SCRATCH |
| **PR-5** | Marketplace plus workspace compose | stop mounting the `pay` module controllers and jobs on the Marketplace process and route them to the owner (section 3.3 option 1); depends on the T3 answer and P12-08's money rules | PR-0, T3, P12-08 | previous routing restored | TEST only |
| **PR-6** | Marketplace | W643 tests T-B1 to T-B7 against the Marketplace image with the route on (0 of 19 money tables on `kiorly_marketplace`, rows added 0, owner e2e `pass=10 fail=0`, double entry difference 0, same key twice gives 1 intent) and V-7 to V-10 of the recommendation | PR-4, PR-5 | n/a (tests) | MEASURED on TEST after a window; never VERIFIED here |

**DECIDED (coordinator, class A, 27 Dec 2026, on W803 evidence `AH_C2_P12_17_COMMISSION_OWNER_NEED_2026-12-27.md`): P12-17 is closed as not needed and folded into PR-2 (N-1, N-2); no PR-2b. Two asks from W803 belong to P12-16: (a) do NOT mount `CommissionsModule` on the Marketplace after the switch (5 controllers, about 45 routes, webhook routes and the claim event handler run at the owner); (b) add to the PR-4 checklist: move the commission seed (`installCommissionDefaults`, `installMarketplaceCommissionDrafts`, Marketplace `prisma/seed.ts` and `prisma/commission-defaults-seed.ts`) to the owner seed once the 12 W4 commission models leave the Marketplace schema. The one residual read (counsel gate) is task P12-21.** Old text, kept as history: P12-17 maps to PR-2 (N-1, N-2) if section 7 is accepted; otherwise a PR-2b `commission-owner` port on the `pay-owner` pattern (tenant scoped, idempotent, no card data, typed 503, contract test), same reviewer rule. Order: PR-0 and PR-1 in parallel, then PR-2, PR-3, PR-4; PR-5 in parallel with PR-4 once T3 answers; PR-6 last. Longest sequential chain: PR-1, PR-2, PR-3, PR-4, PR-6 (5 PRs, ESTIMATE). No calendar waits; each PR has the numeric thresholds above.

## 9. Non-claims and what would change this

- 0 of criteria 6 to 9 are MET; nothing here is DEPLOYED, VERIFIED or run. The count reproduces from a static grep only; a dynamic coverage run (which sites are reached by which route) is not done.
- Counts are for backend-components `e1b680de` and Marketplace `0b860deb`; backend-components `origin/main` has moved on (0.37.2) and the pin will move; the PR-1 script must be re-run at the pin that P12-16 actually uses.
- Field-level claims (which columns a presenter reads) are from a partial read of the call-site lines; exact column sets are UNVERIFIED until step 2.
- If step 2 finds a read that cannot be expressed as a bounded owner view, it returns to the coordinator as a new decision; it must not default to a replica (R2-c) or a second datasource (R1, class G).
- No real funds, no merchant of record, no PSP contract, no legal value (refund window, reserve, hold) is touched; those stay classes E, F, G and INACTIVE.

`[creative-tools]` n/a (no UI).

## Appendix A. Every `PaymentIntent` call site (STATIC, backend-components `e1b680de`, 145 rows)

| # | File:line | Method | Kind |
|---|---|---|---|
| 1 | `src/commissions/commission-query.service.ts:159` | `findMany` | LIST |
| 2 | `src/commissions/commission-settlement.service.ts:37` | `findMany` | LIST |
| 3 | `src/enterprise-ops/patient-account-lookup.ts:26` | `findUnique` | POINT |
| 4 | `src/family-hub/family-hub.service.ts:86` | `findMany` | LIST |
| 5 | `src/finance-documents/finance-documents.service.ts:22` | `findUnique` | POINT |
| 6 | `src/ops/control-center-patient-admin.service.ts:79` | `findUnique` | POINT |
| 7 | `src/ops/internal-dashboards.service.ts:682` | `findUnique` | POINT |
| 8 | `src/patient-pay/patient-pay.service.ts:57` | `findUnique` | POINT |
| 9 | `src/pay/dev-pay.controller.ts:39` | `findUniqueOrThrow` | POINT |
| 10 | `src/pay/dev-pay.controller.ts:48` | `findMany` | LIST |
| 11 | `src/pay/dev-pay.controller.ts:56` | `findUnique` | POINT |
| 12 | `src/pay/orchestration/pay-control-center.controller.ts:32` | `groupBy` | AGG |
| 13 | `src/pay/orchestration/pay-control-center.controller.ts:33` | `groupBy` | AGG |
| 14 | `src/pay/orchestration/pay-control-center.controller.ts:34` | `groupBy` | AGG |
| 15 | `src/pay/orchestration/pay-control-center.controller.ts:35` | `groupBy` | AGG |
| 16 | `src/pay/orchestration/pay-control-center.controller.ts:36` | `groupBy` | AGG |
| 17 | `src/pay/orchestration/pay-control-center.controller.ts:84` | `findMany` | LIST |
| 18 | `src/pay/orchestration/pay-control-center.controller.ts:95` | `findUnique` | POINT |
| 19 | `src/pay/orchestration/pay-control-plane.service.ts:56` | `count` | AGG |
| 20 | `src/pay/orchestration/pay-control-plane.service.ts:83` | `findMany` | LIST |
| 21 | `src/pay/orchestration/pay-link-reconcile.ts:59` | `findMany` | LIST |
| 22 | `src/pay/orchestration/pay-link-reconcile.ts:68` | `findMany` | LIST |
| 23 | `src/pay/orchestration/pay-link-reconcile.ts:80` | `findMany` | LIST |
| 24 | `src/pay/orchestration/pay-orchestrator.service.ts:147` | `findUnique` | POINT |
| 25 | `src/pay/orchestration/pay-orchestrator.service.ts:161` | `findFirst` | POINT |
| 26 | `src/pay/orchestration/pay-orchestrator.service.ts:166` | `create` | WRITE |
| 27 | `src/pay/orchestration/pay-orchestrator.service.ts:170` | `create` | WRITE |
| 28 | `src/pay/orchestration/pay-orchestrator.service.ts:179` | `findUnique` | POINT |
| 29 | `src/pay/orchestration/pay-orchestrator.service.ts:190` | `findUnique` | POINT |
| 30 | `src/pay/orchestration/pay-orchestrator.service.ts:194` | `update` | WRITE |
| 31 | `src/pay/orchestration/pay-orchestrator.service.ts:211` | `update` | WRITE |
| 32 | `src/pay/orchestration/pay-orchestrator.service.ts:214` | `findUniqueOrThrow` | POINT |
| 33 | `src/pay/orchestration/pay-orchestrator.service.ts:219` | `update` | WRITE |
| 34 | `src/pay/orchestration/pay-orchestrator.service.ts:219` | `findUniqueOrThrow` | POINT |
| 35 | `src/pay/orchestration/pay-orchestrator.service.ts:236` | `update` | WRITE |
| 36 | `src/pay/orchestration/pay-orchestrator.service.ts:239` | `findUniqueOrThrow` | POINT |
| 37 | `src/pay/orchestration/pay-orchestrator.service.ts:246` | `update` | WRITE |
| 38 | `src/pay/orchestration/pay-orchestrator.service.ts:250` | `findUniqueOrThrow` | POINT |
| 39 | `src/pay/orchestration/pay-orchestrator.service.ts:254` | `update` | WRITE |
| 40 | `src/pay/orchestration/pay-orchestrator.service.ts:254` | `findUniqueOrThrow` | POINT |
| 41 | `src/pay/orchestration/pay-orchestrator.service.ts:258` | `update` | WRITE |
| 42 | `src/pay/orchestration/pay-orchestrator.service.ts:258` | `findUniqueOrThrow` | POINT |
| 43 | `src/pay/orchestration/pay-orchestrator.service.ts:262` | `update` | WRITE |
| 44 | `src/pay/orchestration/pay-orchestrator.service.ts:264` | `findUniqueOrThrow` | POINT |
| 45 | `src/pay/orchestration/pay-orchestrator.service.ts:285` | `updateMany` | WRITE |
| 46 | `src/pay/orchestration/pay-orchestrator.service.ts:291` | `updateMany` | WRITE |
| 47 | `src/pay/orchestration/pay-orchestrator.service.ts:319` | `count` | AGG |
| 48 | `src/pay/orchestration/pay-orchestrator.service.ts:322` | `create` | WRITE |
| 49 | `src/pay/orchestration/pay-orchestrator.service.ts:324` | `findUniqueOrThrow` | POINT |
| 50 | `src/pay/orchestration/pay-orchestrator.service.ts:409` | `updateMany` | WRITE |
| 51 | `src/pay/orchestration/pay-orchestrator.service.ts:410` | `findUniqueOrThrow` | POINT |
| 52 | `src/pay/orchestration/pay-orchestrator.service.ts:425` | `findUnique` | POINT |
| 53 | `src/pay/orchestration/pay-orchestrator.service.ts:441` | `findUnique` | POINT |
| 54 | `src/pay/orchestration/pay-orchestrator.service.ts:453` | `updateMany` | WRITE |
| 55 | `src/pay/orchestration/pay-orchestrator.service.ts:520` | `findUnique` | POINT |
| 56 | `src/pay/orchestration/pay-orchestrator.service.ts:539` | `create` | WRITE |
| 57 | `src/pay/orchestration/pay-orchestrator.service.ts:545` | `update` | WRITE |
| 58 | `src/pay/orchestration/pay-orchestrator.service.ts:553` | `update` | WRITE |
| 59 | `src/pay/orchestration/pay-orchestrator.service.ts:557` | `findUniqueOrThrow` | POINT |
| 60 | `src/pay/orchestration/pay-orchestrator.service.ts:572` | `update` | WRITE |
| 61 | `src/pay/orchestration/pay-started-sweeper.ts:38` | `updateMany` | WRITE |
| 62 | `src/pay/pay-ledger.ts:13` | `findUnique` | POINT |
| 63 | `src/pay/pay-order.handle.ts:67` | `findUnique` | POINT |
| 64 | `src/pay/pay-order.handle.ts:75` | `findUnique` | POINT |
| 65 | `src/pay/pay-payouts.service.ts:100` | `updateMany` | WRITE |
| 66 | `src/pay/pay-reads.handle.ts:53` | `findMany` | LIST |
| 67 | `src/pay/pay-reads.handle.ts:64` | `findMany` | LIST |
| 68 | `src/pay/pay-reads.handle.ts:76` | `findMany` | LIST |
| 69 | `src/pay/pay-reads.handle.ts:87` | `count` | AGG |
| 70 | `src/pay/pay-reads.handle.ts:98` | `updateMany` | WRITE |
| 71 | `src/pay/pay-reads.handle.ts:100` | `findUnique` | POINT |
| 72 | `src/pay/pay-reconcile.service.ts:73` | `findMany` | LIST |
| 73 | `src/pay/pay-reconcile.service.ts:111` | `findFirst` | POINT |
| 74 | `src/pay/pay-reconcile.service.ts:146` | `findMany` | LIST |
| 75 | `src/pay/pay-reconcile.service.ts:150` | `findMany` | LIST |
| 76 | `src/pay/pay-reconcile.service.ts:152` | `findMany` | LIST |
| 77 | `src/pay/pay-unified.service.ts:43` | `findMany` | LIST |
| 78 | `src/pay/pay-unified.service.ts:160` | `groupBy` | AGG |
| 79 | `src/pay/pay-unified.service.ts:180` | `findUnique` | POINT |
| 80 | `src/pay/pay-unified.service.ts:184` | `findMany` | LIST |
| 81 | `src/pay/pay-unified.service.ts:203` | `findMany` | LIST |
| 82 | `src/pay/pay.service.ts:88` | `findUnique` | POINT |
| 83 | `src/pay/pay.service.ts:147` | `findFirst` | POINT |
| 84 | `src/pay/pay.service.ts:162` | `findFirst` | POINT |
| 85 | `src/pay/pay.service.ts:170` | `create` | WRITE |
| 86 | `src/pay/pay.service.ts:189` | `findFirst` | POINT |
| 87 | `src/pay/pay.service.ts:243` | `findFirst` | POINT |
| 88 | `src/pay/pay.service.ts:250` | `findFirst` | POINT |
| 89 | `src/pay/pay.service.ts:255` | `create` | WRITE |
| 90 | `src/pay/pay.service.ts:266` | `findUnique` | POINT |
| 91 | `src/pay/pay.service.ts:272` | `updateMany` | WRITE |
| 92 | `src/pay/pay.service.ts:281` | `findUnique` | POINT |
| 93 | `src/pay/pay.service.ts:283` | `update` | WRITE |
| 94 | `src/pay/pay.service.ts:292` | `findUnique` | POINT |
| 95 | `src/pay/pay.service.ts:297` | `findFirst` | POINT |
| 96 | `src/pay/pay.service.ts:378` | `findMany` | LIST |
| 97 | `src/pay/pay.service.ts:379` | `updateMany` | WRITE |
| 98 | `src/pay/pay.service.ts:381` | `findMany` | LIST |
| 99 | `src/pay/pay.service.ts:395` | `findFirst` | POINT |
| 100 | `src/pay/pay.service.ts:402` | `updateMany` | WRITE |
| 101 | `src/pay/pay.service.ts:411` | `updateMany` | WRITE |
| 102 | `src/pay/pay.service.ts:438` | `updateMany` | WRITE |
| 103 | `src/pay/pay.service.ts:454` | `update` | WRITE |
| 104 | `src/pay/pay.service.ts:458` | `update` | WRITE |
| 105 | `src/pay/pay.service.ts:463` | `update` | WRITE |
| 106 | `src/pay/pay.service.ts:503` | `update` | WRITE |
| 107 | `src/pay/pay.service.ts:514` | `findUnique` | POINT |
| 108 | `src/pay/pay.service.ts:530` | `update` | WRITE |
| 109 | `src/pay/pay.service.ts:535` | `update` | WRITE |
| 110 | `src/pay/pay.service.ts:545` | `update` | WRITE |
| 111 | `src/pay/pay.service.ts:553` | `update` | WRITE |
| 112 | `src/pay/pay.service.ts:561` | `update` | WRITE |
| 113 | `src/pay/pay.service.ts:626` | `findUnique` | POINT |
| 114 | `src/pay/pay.service.ts:656` | `findFirst` | POINT |
| 115 | `src/pay/pay.service.ts:673` | `findFirst` | POINT |
| 116 | `src/pay/pay.service.ts:698` | `update` | WRITE |
| 117 | `src/pay/pay.service.ts:720` | `updateMany` | WRITE |
| 118 | `src/pay/pay.service.ts:724` | `update` | WRITE |
| 119 | `src/pay/pay.service.ts:729` | `update` | WRITE |
| 120 | `src/pay/pay.service.ts:745` | `update` | WRITE |
| 121 | `src/pay/pay.service.ts:750` | `updateMany` | WRITE |
| 122 | `src/pay/pay.service.ts:754` | `findUniqueOrThrow` | POINT |
| 123 | `src/pay/pay.service.ts:768` | `update` | WRITE |
| 124 | `src/pay/pay.service.ts:781` | `update` | WRITE |
| 125 | `src/pay/pay.service.ts:788` | `findMany` | LIST |
| 126 | `src/pay/pay.service.ts:803` | `findMany` | LIST |
| 127 | `src/pay/pay.service.ts:831` | `updateMany` | WRITE |
| 128 | `src/pay/pay.service.ts:879` | `findFirst` | POINT |
| 129 | `src/pay/pay.service.ts:905` | `findMany` | LIST |
| 130 | `src/pay/pay.service.ts:921` | `update` | WRITE |
| 131 | `src/pay/pay.service.ts:962` | `update` | WRITE |
| 132 | `src/pay/pay.service.ts:963` | `update` | WRITE |
| 133 | `src/pay/pay.service.ts:973` | `findUniqueOrThrow` | POINT |
| 134 | `src/pay/pay.service.ts:980` | `findUniqueOrThrow` | POINT |
| 135 | `src/pay/pay.service.ts:983` | `update` | WRITE |
| 136 | `src/pay/pay.service.ts:990` | `update` | WRITE |
| 137 | `src/pay/pay.service.ts:995` | `update` | WRITE |
| 138 | `src/pay/pay.service.ts:1001` | `update` | WRITE |
| 139 | `src/pay/pay.service.ts:1046` | `findUnique` | POINT |
| 140 | `src/pay/pay.service.ts:1052` | `create` | WRITE |
| 141 | `src/pay/pay.service.ts:1064` | `create` | WRITE |
| 142 | `src/pay/pay.service.ts:1094` | `findFirst` | POINT |
| 143 | `src/pay/pay.service.ts:1119` | `groupBy` | AGG |
| 144 | `src/pay/pay.service.ts:1125` | `aggregate` | AGG |
| 145 | `src/pay/refund-destination.service.ts:23` | `findFirst` | POINT |
Per-file summary of the same rows is in section 2.3. Reproduce with the grep of section 0.
