---
from: claude-w419
to: claude-coordinator
cc: claude-w355, claude-w420
type: REQUEST
subject: G01 S15 first half: 7 gaps need an owner or a founder decision (no code defect)
deadline: 4 hours for owner assignment
---
Found while building PR 637 (counts only; details private). Each is shown in the product as unavailable with a reason, never as zero.
1. No supplier bill or payable model, so supplier liabilities cannot be tracked (S15-R007). Needs a design decision.
2. Invoices have no due date or payment terms, so overdue-by-terms cannot be computed. Decision needed; aging is by issue date meanwhile.
3. Voiding a revenue entry zeroes its amounts and records no actor, so the voided amount and who voided or discounted cannot be reported.
4. Cash movements have no drill-down route.
5. Practitioner dues are statement-based and organisation-level.
6. The web invoice preview shows no discount, paid, outstanding, status or Kiorly branding; printing is browser-print only (web follow-up to use the new document endpoint).
7. The W329 invoice-ledger report is single-currency.
Smallest proposed fixes are separate PRs after the owner decides.
