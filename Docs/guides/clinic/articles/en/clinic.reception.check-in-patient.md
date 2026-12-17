---
guideId: clinic.reception.check-in-patient
locale: en
product: kiorly-clinic
edition: clinic
status: AUTHORED_UNREVIEWED + NEEDS_NATIVE_REVIEW
riskTier: financial
personas: [receptionist, cashier, branchManager, owner]
permission: appointments / edit
route: /appointments/:id
sourceVersion: 07f952e3
lastVerified: 2026-12-17 (STATIC_CODE_VERIFIED)
---

# How do I check a patient in?

> Needs native review

## 1. What you will do

You record that the patient has arrived, take any payment, and print the queue ticket.

- **Who uses this:** Reception, cashier and branch managers.
- **Result:** The patient is in the waiting queue with a ticket number and a draft visit ready for the doctor.

## 2. Where to start

- **Path:** Appointments > Appointment > Quick check-in
- **Open shortcut:** Open today's appointment from **Appointments** (g then a) or **Front desk board** (g then b).  `/appointments/<appointmentId>`

## 3. Before you start

- The patient chart is complete; if you see **Incomplete — finish before check-in**, finish the profile first (**Complete patient profile**).
- To take a payment your account must be allowed to see fee fields.

## 4. Steps

1. Open the appointment. You will see the **Quick check-in** card.  
   ![clinic.reception.check-in.1](../../screenshots/clinic.reception.check-in.1.en.png)
2. If the patient pays now, enter the amount in **Payment today** and choose the **Payment method**: **Cash**, **InstaPay** or **Fawry**.
3. For InstaPay or Fawry enter the **Transaction ID** from the transfer receipt.
4. Pick a **Preferred exam room** or leave **Auto-assign when visit starts**.
5. Select **Check in & print ticket** (or Ctrl+Enter).  
   ![clinic.reception.check-in.2](../../screenshots/clinic.reception.check-in.2.en.png)

## 5. If your situation is different

- **Read-only:** With View Access on **Appointments** the card does not allow check-in.
- **Pending approval:** **Payment channel fee — collect with transaction ID and receipt before completing the visit.**

## 6. What you should see

You see the **Ticket** number and the **Open encounter** button.

## 7. Correct, cancel or undo

- If you checked in by mistake: **Undo check-in**. **Returns the appointment to Confirmed and clears the queue ticket and draft encounter so you can restart the visit flow.** (Warning: the draft encounter is deleted, so use it before the doctor starts writing.)

## 8. Common problems

| What you see | Likely reason | Safe next step |
|---|---|---|
| **Upload the transfer payment receipt (PDF or image) to mark this fee as collected.** | The payment channel is a transfer and no receipt is attached. | Upload the **Payment receipt**. |

## 9. Related topics and FAQ

- **Related guides:** clinic.reception.manage-queue, clinic.cashier.collect-visit-balance
- **Last verified:** 2026-12-17 · 07f952e3 · STATIC_CODE_VERIFIED
- **Feedback:** Use the feedback control in the guide or contact support.
