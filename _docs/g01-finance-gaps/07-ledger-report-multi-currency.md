# FG-07 W329 invoice-ledger report is single-currency (design only)

Today: `InvoiceLedgerReconcileService.receivables` and the period reconcile assume one currency. The owner summary guards this: with invoices in two currencies the invoice receivables figure is UNAVAILABLE with reason MIXED_CURRENCIES, and the period view answers only in the market currency (OTHER_CURRENCY otherwise).

## Proposal
- `receivables(...)` returns `byCurrency: { currency, outstandingMinor, buckets, invoices }[]`; the existing top-level fields stay for the single-currency case (backward compatible: filled when exactly one currency, null with a reason otherwise).
- Accept an optional `currency` filter; the owner summary passes its summary currency, so a two-currency organisation gets the figure in the requested currency and the other currency listed under `excluded` (never added in), replacing MIXED_CURRENCIES.
- Period reconcile: take `currency` as a parameter, default to the market currency, and filter ledger rows, invoices and statements by it; the three-way compare never mixes currencies.
- No schema change. Money stays integer minor units; no conversion, no exchange rates (conversion is a separate decision and out of scope).

## Tests to write first
Two-currency fixture with hand totals per currency; filter returns exactly one currency; unfiltered returns both and sums never cross; tenant isolation.

## Risks
Consumers of the old top-level shape (summary service, web report): keep the old fields until both are moved; add a node test that pins the single-currency shape.

Estimate: 3 to 5 days. Evidence: DESIGN, nothing built.
