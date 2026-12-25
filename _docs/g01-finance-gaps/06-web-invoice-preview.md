# FG-06 Web invoice preview: discount, paid, outstanding, status, Kiorly branding (design only)

Today: `InvoiceDocumentPreview` (web, features/invoices) renders from `InvoiceDto` (lines, VAT breakdown, clinic header, logo). It shows no discount, no amount paid, no outstanding balance, no status and no Kiorly branding. The API already has the complete read model: `GET /invoices/:id/document` (PR 637) returns lines with discount, collected amount, outstanding, derived status and the co-branded view.

## Proposal
- Switch the preview to consume the document endpoint (one new hook beside `useInvoiceQuery`), keeping `InvoiceDto` for the list. No new API, no schema change.
- Blocks to add, in this order: status pill (derived status, label from the document, never computed in the web), discount column and total discount row (only when any discount exists), paid and outstanding rows, footer with the Kiorly mark and the "issued with Kiorly" line from the document view.
- Gaps the document marks as missing seller parts or `PENDING_QUALIFIED_REVIEW` render as a visible note, never hidden (legal review R036 stays human-held).
- i18n: four languages ar, en, fr, es, no hardcoded strings; Arabic RTL with figures kept left-to-right; print path (`printInvoiceElement`) unchanged.
- Tests: component snapshot per status (unpaid, part-paid, paid, discounted, voided) in ar and en, axe pass, print smoke.

## [creative-tools]
Considered all six per the mandatory rule; no lookup made in this lane (design-only, no UI touched, the lookup cache holds no invoice or document-layout entry). At build time: look first in `kiorly-ui-components` and the cache; 21st.dev and UI8 for a table-with-totals reference, UberDesigner/Forge only if a gap remains; Spline and HorizonX skipped (3D/effects are irrelevant to a printed document). Production components stay the Kiorly design system.

## Risks
Printing: extra rows change page breaks, check A4 with 30 lines. Money shown must equal the API figures to the cent: the web formats, never recomputes.

Estimate: 3 to 4 days. Evidence: DESIGN, nothing built.
