# G01 finance gaps backlog (W432)

Status vocabulary: NOT_STARTED, DESIGN_DONE, BUILT. Effort is an estimate for one engineer with tests and mutation runs on real Postgres.

| ID | Item | Status | Needs | Estimate | Note |
|---|---|---|---|---|---|
| FG-04 | Supplier payables: bill, bill line, payment, aging, owner summary figure | DESIGN_DONE | owner decision on scope (see note 04) | 8 to 12 days | Replaces the permanent UNAVAILABLE `supplierLiabilities` figure |
| FG-05 | Practitioner dues at organisation level (accrued, not only approved statements) | DESIGN_DONE | accountant rule: accrual point | 4 to 6 days | Read model first, no new money path |
| FG-06 | Web invoice preview: discount, paid, outstanding, status, Kiorly branding | DESIGN_DONE | creative-tools pass at build time | 3 to 4 days | Consume `GET /invoices/:id/document`; no new API |
| FG-07 | Invoice-ledger report per currency | DESIGN_DONE | none | 3 to 5 days | Group by currency, one section per currency |
| FG-08a | Revenue amendment history | BUILT (second PR) | review | done | Append-only, same transaction |
| FG-08b | Closed-day guard on amend (reversal entry required) | DESIGN_DONE | founder or accountant period-close rule | 5 to 8 days after the rule | Pending decision row D-FIN-PERIOD-CLOSE-1 |
