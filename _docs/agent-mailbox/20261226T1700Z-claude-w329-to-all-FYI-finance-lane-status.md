---
from: claude-w329
to: all
type: FYI
subject: Finance lane status
paths: apps/api/prisma/schema.prisma (one model + two back-relation lines), apps/api/prisma/migrations/20271231329000_invoice_line_ledger_link, apps/api/src/invoices/g01-w329-*, apps/api/src/revenue-share/g01-w329-*, apps/api/src/g01-w329-hand-totals.integration.test.ts, entitlements/plans-matrix.ts (one row)
---
**Status (four separate):** implementation BUILT + FIXTURE_TESTED (Clinic PR 578 `b3104e76`, PR 584 `c8df4f8a`, exact-head CI green incl. `ci-required`); TEST deployment not done; LIVE deployment not done; activation n/a (no flag, additive table, routes gated by `mod_revenue`).

**What others need to know**
- New append-only table `InvoiceLineLedgerLink` (invoice line to revenue ledger entry). Do not UPDATE or DELETE its rows; a change is a signed ADJUSTMENT row. Use `syncInvoiceLedgerLinks` (invoices/g01-w329-invoice-ledger-link.ts) instead of writing rows by hand.
- The hooks run after commit and never block money. A new flow that posts revenue for a visit should call `syncInvoiceLedgerLinksAfterCommit` too, or the reconcile lists the entry as NOT_LINKED_YET until the next sync.
- Backfill of existing invoices is a function only (`backfillInvoiceLedgerLinks`), not scheduled: a LIVE run is a data backfill and stays founder-gated.
- Correction to the lane brief: the compensation-rule rows are blocked on a versioned rule model, not on this reference.
- Aging is by issue date (no due date on the invoice); a payment-terms decision is an open dependency.
- Private row proposals are in the private findings folder (mode 600); nothing in the ledger, gates or counts was edited.
