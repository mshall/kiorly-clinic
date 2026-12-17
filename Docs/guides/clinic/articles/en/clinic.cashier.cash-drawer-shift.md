---
guideId: clinic.cashier.cash-drawer-shift
locale: en
product: kiorly-clinic
edition: clinic
status: AUTHORED_UNREVIEWED + NEEDS_NATIVE_REVIEW
riskTier: financial
personas: [cashier, receptionist, branchManager, owner]
permission: appointments / edit
route: /front-desk/cash-drawer
sourceVersion: 07f952e3
lastVerified: 2026-12-17 (STATIC_CODE_VERIFIED)
---

# How do I open and close a cash drawer shift?

> Needs native review

## 1. What you will do

You open the shift with a float, count the drawer at close and print the Z-report.

- **Who uses this:** Cashier (front desk).
- **Result:** A closed shift with a correct count, or a variance explained by a note.

## 2. Where to start

- **Path:** Appointments > Front desk board > Cash drawer
- **Open shortcut:** From **Front desk board** open **Front desk tools** then **Cash drawer**.  `/front-desk/cash-drawer`

## 3. Before you start

- Your role may handle patient money and the plan includes invoices.

## 4. Steps

1. Choose the **Clinic**, enter the **Opening float** and select **Open shift**.
2. At the end of the day count the drawer: enter **Counted cash** and **Card slips total**.
3. If the count differs, write the reason in **Why does the count differ? (required)**, then select **Close shift**.
4. Print the Z-report: **Receipt printer** or **A4**.

## 5. If your situation is different

- **Pending approval:** **The variance is above the limit — the owner has been asked to review it.** The review is done by someone other than the cashier.

## 6. What you should see

**The drawer balances.** or **Small variance recorded with your note.**; the shift appears in **Closed shifts**.

## 7. Correct, cancel or undo

- A closed shift cannot be edited; if the count was wrong, leave a clear note and tell the reviewer.

## 8. Common problems

| What you see | Likely reason | Safe next step |
|---|---|---|
| **The count does not match the drawer — add a note to close.** | The drawer does not match the expected cash. | Recount, then add a note. |

## 9. Related topics and FAQ

- **Related guides:** clinic.cashier.collect-visit-balance, clinic.manager.reconcile-the-day
- **Last verified:** 2026-12-17 · 07f952e3 · STATIC_CODE_VERIFIED
- **Feedback:** Use the feedback control in the guide or contact support.
