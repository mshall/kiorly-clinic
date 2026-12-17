---
guideId: clinic.manager.reconcile-the-day
locale: en
product: kiorly-clinic
edition: clinic
status: AUTHORED_UNREVIEWED + NEEDS_NATIVE_REVIEW
riskTier: financial
personas: [branchManager, owner, accountant, auditor]
permission: revenue / view
route: /revenue
sourceVersion: 07f952e3
lastVerified: 2026-12-17 (STATIC_CODE_VERIFIED)
---

# How do I reconcile the day's takings?

> Needs native review

## 1. What you will do

You compare posted revenue with the cash drawer shifts and close any flagged variance.

- **Who uses this:** Manager, owner, accountant and auditor.
- **Result:** Each shift is **Reviewed** and the day's numbers agree.

## 2. Where to start

- **Path:** Revenue
- **Open shortcut:** Press g then r.  `/revenue`

## 3. Before you start

- The **Revenue** tab is available to you and the shifts are closed.

## 4. Steps

1. Open **Revenue** and set the **Reporting scope**: date range and **Clinic scope**.
2. Read **Total gross**, **Total net** and **Outstanding balances**.
3. Open **Cash drawer** and look at **Closed shifts**: compare **Expected cash** with **Variance**.
4. For any shift marked **Needs review**, write what you found in **What did you find? (required)** and select **Mark reviewed**.

## 5. If your situation is different

- **Pending approval:** You cannot review a shift you closed yourself; someone else must.

## 6. What you should see

The shift is marked **Reviewed**.

## 7. Correct, cancel or undo

- A recorded review stays in the history; if you find something new, tell the owner or accountant. There is no delete.

## 8. Common problems

| What you see | Likely reason | Safe next step |
|---|---|---|
| "Someone other than the cashier must review the variance" (SHIFT_REVIEW_SELF) | You closed that shift. | Ask another approver. |

## 9. Related topics and FAQ

- **Related guides:** clinic.cashier.cash-drawer-shift
- **Last verified:** 2026-12-17 · 07f952e3 · STATIC_CODE_VERIFIED
- **Feedback:** Use the feedback control in the guide or contact support.
