# FG-04 Supplier payables (design only)

Problem: the owner summary figure `supplierLiabilities` is permanently UNAVAILABLE (reason NOT_TRACKED). `Expense.vendorName` is a label on a cost already incurred; no supplier bill, purchase order or payable exists, so any number would be invented.

## Proposal (additive, new tables, no change to `Expense`)
- `SupplierBill`: id, tenantId, clinicId, supplierName (free text first, supplier master later), billNumber, billDate, dueDate, currency, totalAmount Decimal(14,2), status OPEN | PARTLY_PAID | PAID | VOID, expenseId (nullable link to the cost once recognised), createdBy, createdAt.
- `SupplierBillPayment`: id, tenantId, billId, amount, paidAt, method, cashMovementId (nullable), recordedBy. A bill is PAID when payments equal the total; overpayment refused.
- Recognition: a bill does not create revenue or cash. Cost recognition stays with `Expense` (cost) at bill date or payment date per accountant rule; the payable is the open balance (total minus payments).
- API: `POST /supplier-bills`, `GET /supplier-bills`, `POST /supplier-bills/:id/payments`, `POST /supplier-bills/:id/void` (with a void record like `RevenueVoidRecord`). Roles: owners, admins, finance, same visibility as expenses. Tenant and branch scoped.
- Summary: `supplierLiabilities` becomes AVAILABLE per currency with aging by due date (reuses the due-date aging basis from gap 1).
- Migration: additive prefix reserved by the builder; no data backfill (existing expenses are not turned into bills).

## Risks
- Double counting a cost once as an expense and again as a bill payment: the bill must link to the expense and the summary must count the cost once (cash view counts the payment, result view the expense).
- A payment that reaches real money is out of scope: the payment row only records, nothing moves money.
- Vendor identity: free text first avoids a master-data project; duplicates are an accepted early cost.

## Open decisions
Accrual vs cash recognition point for the cost (accountant); whether purchase orders are in scope (recommend no).

Estimate: 8 to 12 days. Evidence: DESIGN. BUILT by W521 (PR 660): bill and payment tables, aging, void, summary figure. Differences from this design: no `cashMovementId` (a payment record moves nothing), a bill with payments cannot be voided, `idempotencyKey` on payments, `supplierKey` uniqueness, CHECK constraints in the migration; bill lines and purchase orders stay out.
