---
guideId: clinic.reception.no-show-and-interrupted-visit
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

# What if a patient does not arrive, or leaves mid-visit?

## 1. What you will do

You know the actions the product actually offers: reschedule, cancel, or undo check-in.

- **Who uses this:** Reception and branch managers.
- **Result:** The appointment and queue reflect what really happened.

## 2. Where to start

- **Path:** Appointments > Appointment
- **Open shortcut:** Open the appointment from **Appointments** or **Front desk board**.  `/appointments/<appointmentId>`

## 3. Before you start

- The appointment is not **Completed** yet.

## 4. Steps

1. The patient is checked in but does not answer the call: on **Front desk board** select **Skip** (shown as **Skipped (not present)**).
2. The patient did not arrive and wants another time: follow the reschedule guide.
3. The patient will not come at all: open the appointment, choose **Cancelled** and save with a clear reason.
4. The patient left before the exam started: open the appointment and select **Undo check-in**. Warning: this deletes the queue ticket and the linked draft encounter, so do not use it once the doctor has started documenting.
5. The patient left after the exam began: leave the encounter as **Draft** and tell the doctor; only the doctor finalizes it (**Finalize encounter**).

## 5. If your situation is different

- **Pending approval:** The product has no manual button to record a no-show; that status is set by the system. Do not improvise another way.

## 6. What you should see

The new status (**Cancelled**) or time shows in the list.

## 7. Correct, cancel or undo

- Each step can be reverted on the same screen: set the status again or check in again.

## 8. Common problems

| What you see | Likely reason | Safe next step |
|---|---|---|
| **Finalize the visit first** | The encounter is still open. | Ask the doctor to finalize it first. |

## 9. Related topics and FAQ

- **Related guides:** clinic.reception.manage-queue, clinic.reception.reschedule-appointment, clinic.reception.cancel-appointment
- **Last verified:** 2026-12-17 · 07f952e3 · STATIC_CODE_VERIFIED
- **Feedback:** Use the feedback control in the guide or contact support.
