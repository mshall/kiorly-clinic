# G01 finance gaps backlog (W432)

Status vocabulary: NOT_STARTED, DESIGN_DONE, BUILT. Effort is an estimate for one engineer with tests and mutation runs on real Postgres.

| ID | Item | Status | Needs | Estimate | Note |
|---|---|---|---|---|---|
| FG-04 | Supplier payables: bill, bill line, payment, aging, owner summary figure | DESIGN_DONE | owner decision on scope (see note 04) | 8 to 12 days | Replaces the permanent UNAVAILABLE `supplierLiabilities` figure |
| FG-05 | Practitioner dues at organisation level (accrued, not only approved statements) | DESIGN_DONE | accountant rule: accrual point | 4 to 6 days | Read model first, no new money path |
| FG-06 | Web invoice preview: discount, paid, outstanding, status, Kiorly branding | BUILT (PR 654 `5bc9405b`, TEST deployed `c9832f17`) | axe and A4 print smoke (not run) | 3 to 4 days | Consume `GET /invoices/:id/document`; no new API |
| FG-07 | Invoice-ledger report per currency | BUILT (PR 653 `73562099`, TEST deployed `c9832f17`) | none | 3 to 5 days | Group by currency, one section per currency |
| FG-08a | Revenue amendment history | BUILT (second PR) | review | done | Append-only, same transaction |
| FG-08b | Closed-day guard on amend (reversal entry required) | PARTLY BUILT: step 2 (actor threading, write ratchet) PR 656 `c9832f17`; guard and trigger remain | founder or accountant period-close rule | 5 to 8 days after the rule | Pending decision row D-FIN-PERIOD-CLOSE-1 |

| FG-09 | Dead approval column on invoice lines | NOT_STARTED | none | 0.5 day | Finding from W420 (R056 ANSWER): the column is never read or written; decide remove (additive-only rule: leave and mark deprecated) |
| FG-10 | Receipt-style invoice lines skipped by the discount detector | NOT_STARTED | none | 1 day | Finding from W420: lines created from receipts carry no unit price so the discount figure is `discountComplete: false`; FG-06 preview shows the partial note, the detector needs the receipt price source |