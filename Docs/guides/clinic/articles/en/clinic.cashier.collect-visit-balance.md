---
guideId: clinic.cashier.collect-visit-balance
locale: en
product: kiorly-clinic
edition: clinic
status: AUTHORED_UNREVIEWED + NEEDS_NATIVE_REVIEW
riskTier: financial
personas: [cashier, receptionist, branchManager, owner]
permission: appointments / edit
route: /appointments/:id
sourceVersion: 07f952e3
lastVerified: 2026-12-17 (STATIC_CODE_VERIFIED)
---

# How do I collect a visit balance?

> Needs native review

## 1. What you will do

You collect the remaining amount on a visit and record it correctly.

- **Who uses this:** Cashier (front desk), branch manager and accountant.
- **Result:** The balance due drops to zero or by the amount collected, and the payment appears in revenue.

## 2. Where to start

- **Path:** Appointments > Appointment > Visit flow
- **Open shortcut:** Open the appointment or its encounter; the **Visit balance due** card shows when a balance exists.  `/appointments/<appointmentId>`

## 3. Before you start

- Your account may handle patient money (front desk, manager or accountant) and the plan includes invoices.

## 4. Steps

1. Open the appointment and find **Visit flow** and **Visit balance due**.
2. Choose the **Payment method**; for a transfer enter the **Transaction ID** and upload the **Payment receipt**.
3. Select **Collect balance**. If the payment is split across methods use **Split payment**.

## 5. If your situation is different

- **Pending approval:** Large refunds have an approval threshold and need a manager or accountant. This guide covers collection only.

## 6. What you should see

You see **Visit balance collected**.

## 7. Correct, cancel or undo

- There is no undo button for a recorded collection; corrections go through a refund or adjustment approved by a manager or accountant (not covered here).

## 8. Common problems

| What you see | Likely reason | Safe next step |
|---|---|---|
| **Your role cannot handle the cash drawer.** | Your role may not handle patient money. | Ask a manager. |

## 9. Related topics and FAQ

- **Related guides:** clinic.cashier.cash-drawer-shift, clinic.manager.reconcile-the-day
- **Last verified:** 2026-12-17 · 07f952e3 · STATIC_CODE_VERIFIED
- **Feedback:** Use the feedback control in the guide or contact support.
