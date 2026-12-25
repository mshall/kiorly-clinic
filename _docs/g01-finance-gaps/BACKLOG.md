# G01 finance gaps backlog (W432)

Status vocabulary: NOT_STARTED, DESIGN_DONE, BUILT. Effort is an estimate for one engineer with tests and mutation runs on real Postgres.

| ID | Item | Status | Needs | Estimate | Note |
|---|---|---|---|---|---|
| FG-04 | Supplier payables: bill, bill line, payment, aging, owner summary figure | BUILT (PR 660 `304b996f`, TEST deployed `304b996f`); bill lines and purchase orders not built (owner scope decision: no PO) | accountant: cost recognition point (both dates are stored); FG-12 payment correction | done | `supplierLiabilities` is now an as-of open balance per currency and scope; migration `20271231521000` |
| FG-05 | Practitioner dues at organisation level (accrued, not only approved statements) | BUILT (PR 662 `8a4a877c`, TEST deployed `8a4a877c`) | accountant rule: billed vs collected basis (built on collected, as on the statements); FG-05b branch attribution | done | Figure `practitionerDuesAccrued` (ESTIMATE), organisation scope, one calendar month, statement currency; read-only dry run |
| FG-06 | Web invoice preview: discount, paid, outstanding, status, Kiorly branding | BUILT (PR 654 `5bc9405b`, TEST deployed `c9832f17`) | axe and A4 print smoke (not run) | 3 to 4 days | Consume `GET /invoices/:id/document`; no new API |
| FG-07 | Invoice-ledger report per currency | BUILT (PR 653 `73562099`, TEST deployed `c9832f17`) | none | 3 to 5 days | Group by currency, one section per currency |
| FG-08a | Revenue amendment history | BUILT (second PR) | review | done | Append-only, same transaction |
| FG-08b | Closed-day guard on amend (reversal entry required) | PARTLY BUILT: step 2 (actor threading, write ratchet) PR 656 `c9832f17`; guard and trigger remain | founder or accountant period-close rule | 5 to 8 days after the rule | Pending decision row D-FIN-PERIOD-CLOSE-1 |

| FG-09 | Dead approval column on invoice lines | BUILT | none | 0.5 day | Decision: leave in place and mark `@deprecated` (additive-only, no drop migration). Code-verified correction to the W420 note: `discountNeedsApproval` IS read by owner-finance-summary `linesNeedingApproval` (and selected in `clinic-fi.adapter.ts`), but no production write sets it true; kept readable and marked deprecated |
| FG-10 | Receipt-style invoice lines skipped by the discount detector | NOT_STARTED | none | 1 day | Finding from W420: lines created from receipts carry no unit price so the discount figure is `discountComplete: false`; FG-06 preview shows the partial note, the detector needs the receipt price source |
| FG-05b | Branch attribution of the accrued practitioner share | NOT_STARTED | accountant: how a room rental is split across branches | 1 to 2 days after the rule | Percent and per-visit shares are attributable per ledger row; a doctor-level rental is not |
| FG-11 | Statements ignore currency | NOT_STARTED | none | 1 day | Finding from W521: `collectedLines` has no currency filter, so an AED collected row for a doctor creates a statement and a share as if it were in the market currency. The accrued figure filters by currency and counts the other-currency rows; the statements list and approval need the same filter (additive option already exists) and a decision on what to do with the existing mixed rows |
| FG-12 | Correct a wrong supplier payment | NOT_STARTED | none | 1 to 2 days | Payments are append-only and a bill with payments cannot be voided; a reversal row (negative effect, reason, actor) is needed before this is used in anger |
