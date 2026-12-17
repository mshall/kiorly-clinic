---
guideId: clinic.reception.cancel-appointment
locale: en
product: kiorly-clinic
edition: clinic
status: AUTHORED_UNREVIEWED
riskTier: standard
personas: [receptionist, callCenter, branchManager, owner]
permission: appointments / edit
route: /appointments/:id
sourceVersion: 07f952e3
lastVerified: 2026-12-17 (STATIC_CODE_VERIFIED)
---

# How do I cancel a patient's appointment?

## 1. What you will do

You cancel an appointment without deleting its record, with a reason when it came from Kiorly.

- **Who uses this:** Reception, call center and branch managers.
- **Result:** The appointment shows Cancelled and stays in the history.

## 2. Where to start

- **Path:** Appointments > Appointment
- **Open shortcut:** Press g then a and open the appointment.  `/appointments/<appointmentId>`

## 3. Before you start

- The appointment is not completed yet.

## 4. Steps

1. Open the appointment from **Appointments**.
2. Under **Status** choose **Cancelled**.
3. Enter the reason in **Reason for cancelling (shown to the patient)** (required when the booking came from the Kiorly marketplace).
4. Select **Save**.

## 5. If your situation is different

- **Read-only:** Without Edit Access on **Appointments** you cannot change the status.
- **Pending approval:** **Delete** removes the appointment and needs Full Access. Use cancel so the history stays.

## 6. What you should see

The status becomes **Cancelled**; a reason you entered is shown as **Cancelled by … : …**.

## 7. Correct, cancel or undo

- If cancelled by mistake, open the appointment, set the status back to **Scheduled** or **Confirmed** and save, if the slot is still free.

## 8. Common problems

| What you see | Likely reason | Safe next step |
|---|---|---|
| **Enter a reason — the Kiorly marketplace patient will see it.** | A Kiorly booking requires a reason. | Enter a reason and save. |

## 9. Related topics and FAQ

- **Related guides:** clinic.reception.reschedule-appointment, clinic.reception.no-show-and-interrupted-visit
- **Last verified:** 2026-12-17 · 07f952e3 · STATIC_CODE_VERIFIED
- **Feedback:** Use the feedback control in the guide or contact support.
