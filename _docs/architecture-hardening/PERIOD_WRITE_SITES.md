# Period engine U3 — write-site inventory (D-FIN-PERIOD-CLOSE-1, Track C)

DeepSeek, 25 Dec 2026. Docs/tests only. Evidence: CODE-READ + MEASURED (grep/static scan on clinic main at 25 Dec 2026).
Re-measured revenue sites: 12 non-test `revenueEntry` writes (W483 listed 11; the visit-fee-ledger 362 updateMany is the extra row).

## Revenue writes (12 non-test sites; `revenueEntry.*`)
| File:line | Function | Op | Period key (proposed) |
|---|---|---|---|
| staging/sales-demo-reset.ts:30 | purgeSalesDemoTransactionalData | deleteMany | — (demo reset; excluded) |
| admin/data-explorer/admin-data-explorer.service.ts:1064 | admin explorer delete path | delete | payment date / period of the row |
| compliance/operation-revenue-ledger.ts:17 | syncPostedOperationContractRevenue | updateMany | postedAt / period key |
| compliance/post-revenue.ts:68 | postRevenue | create | postedAt |
| compliance/void-revenue-adjustments.ts:10 | detachRevenueFromEncounter | updateMany | postedAt |
| compliance/void-revenue-adjustments.ts:59 | loop in detachRevenueFromEncounter | update | postedAt |
| compliance/void-revenue-adjustments.ts:101 | reducePostedRevenueNet | update | postedAt |
| common/visit-fee-ledger.ts:124 | visit fee update path | update | visit date |
| common/visit-fee-ledger.ts:164 | visit fee update path | update | visit date |
| common/visit-fee-ledger.ts:362 | collectEncounterVisitFeeBalance | update | visit date |
| common/visit-fee-ledger.ts:450 | visit fee update path | update | visit date |
| common/visit-fee-ledger.ts:539 | visit fee update path | update | visit date |

Wrapper use today (CODE-READ): visit-fee-ledger.ts 3 x withRevenueAmendmentHistory; void-revenue-adjustments.ts 2; operation-revenue-ledger.ts 2; post-revenue.ts 0.

## Other write families (MEASURED counts of write calls, non-test)
- `billingPayment.*`: billing/split-payment.service.ts x2, billing/deposit-settlement.service.ts x1, billing/billing.service.ts x1.
- `expense.*`: admin/data-explorer/admin-data-explorer.service.ts x3, expenses/expenses.service.ts x5, payroll/payroll-expenses.service.ts x2, staging/sales-demo-reset.ts x1.
- refund writers: not yet enumerated in this pass (remaining).
- Admin data explorer hard-delete/update paths (revenue, expense, payment rows): refusal plan per design 5.3 step 2 — refuse when the period is locked; otherwise record actor and reason. PLAN ONLY (no code).
- Day-close concepts (three overlapping): `OpsDailyClose`, `CashierShiftClose`, `CashierShift` (Z report) — fields/services/writers/relationship: to be completed in the next pass (design 1.2: tie, never add a fourth).

## Status
All rows CODE-READ; no production code, no migration, no flag. Remaining inventory work: refund writers, explorer refusal plan detail, day-close table.

## Refund writers (MEASURED counts)
- `billingRefund.*`: billing/patient-money.service.ts x3.
- `kiorlyPaymentRefund.*`: billing-platform/kiorly-pay-refunds.service.ts x1, billing-platform/kiorly-pay-refunds.ts x7.
- `passportV2EntitlementRefund.*`: passport-v2-g3/entitlement.service.ts x2.

## Three overlapping day-close concepts (CODE-READ; tie, never add a fourth)
- `CashierShiftClose` (schema 4664): tenantId, clinicId, cashierUserId, shiftDate (date), expectedCash, countedCash, expectedCard, countedCard, notes, closedAt. Per-cashier shift close; cash/card expected vs counted.
- `OpsDailyClose` (schema 4683): finance daily close fingerprint + version history per clinic calendar day (flag clinic.ops_depth_v4 OFF).
- `CashierShift` (schema 4838): the shift itself (Z report source).
Plan: the period engine ties to these three (design 1.2) — no fourth concept. Writers/services detail: remaining (next pass).
