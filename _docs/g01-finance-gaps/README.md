# G01 S15 finance gaps (W432)

Source: W419 first half of S15 (PR 637) found seven gaps; W420 found an eighth (ledger row S15-R056). Row text and findings stay private; this folder holds the public-safe design notes.

| # | Gap | Status | Where |
|---|---|---|---|
| 1 | Invoice has no due date or payment terms | BUILT (PR 638, FIXTURE_TESTED locally) | `Invoice.dueDate`, `Invoice.paymentTermsDays`, `PATCH /invoices/:id/terms`, aging by due date |
| 2 | Void loses the amount and has no actor history | BUILT (PR 638) | `RevenueVoidRecord`, written in the void transaction |
| 3 | No cash movements drill-down | BUILT (PR 638) | `GET /dashboards/owner-finance-summary/cash-movements` |
| 4 | Supplier payables model | DESIGN ONLY | [04-supplier-payables.md](04-supplier-payables.md) |
| 5 | Practitioner dues organisation level vs statement based | DESIGN ONLY | [05-practitioner-dues.md](05-practitioner-dues.md) |
| 6 | Web invoice preview lacks discount, paid, status, Kiorly branding | DESIGN ONLY | [06-web-invoice-preview.md](06-web-invoice-preview.md) |
| 7 | Invoice-ledger report is single-currency | DESIGN ONLY | [07-ledger-report-multi-currency.md](07-ledger-report-multi-currency.md) |
| 8 | Posted revenue edited in place, no history, no closed-day guard (S15-R056) | History table BUILT (second PR); closed-day enforcement DESIGN ONLY, founder or accountant rule pending | [08-posted-revenue-history-and-period-close.md](08-posted-revenue-history-and-period-close.md) |

Backlog rows with effort: [BACKLOG.md](BACKLOG.md). Evidence labels only: nothing here is VERIFIED, nothing is deployed.
