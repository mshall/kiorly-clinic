---
guideId: clinic.reception.manage-queue
locale: en
product: kiorly-clinic
edition: clinic
status: AUTHORED_UNREVIEWED
riskTier: standard
personas: [receptionist, callCenter, branchManager, owner]
permission: appointments / edit
route: /front-desk/board
sourceVersion: 07f952e3
lastVerified: 2026-12-17 (STATIC_CODE_VERIFIED)
---

# How do I run the waiting queue?

## 1. What you will do

You call patients in order, start visits and watch the rooms.

- **Who uses this:** Reception and managers.
- **Result:** Patients move from waiting to the exam room and rooms free up when the visit is finalized.

## 2. Where to start

- **Path:** Appointments > Front desk board
- **Open shortcut:** Press g then b.  `/front-desk/board`

## 3. Before you start

- Patients have been checked in (see the check-in guide).

## 4. Steps

1. Open **Front desk board**. You see **Waiting**, **In exam rooms** and **Rooms**.  
   ![clinic.reception.manage-queue.1](../../screenshots/clinic.reception.manage-queue.1.en.png)
2. For the patient whose turn it is, select **Call**.
3. When the patient is ready select **Start visit**; a room is assigned automatically.
4. If nobody answers the call, select **Skip** (shown as **Skipped (not present)**).
5. **Open encounter** opens the visit for the doctor.

## 5. If your situation is different

- **Read-only:** Without Edit Access you can watch the board but not act on it.

## 6. What you should see

**Visit started — exam room assigned.** and the patient moves to **In exam rooms**.

## 7. Correct, cancel or undo

- Skipped a ticket by mistake: go to the appointment and use **Undo check-in**, then check in again (the draft encounter is deleted, so do it before the doctor writes).

## 8. Common problems

| What you see | Likely reason | Safe next step |
|---|---|---|
| **No patients in the waiting queue.** | Nobody has been checked in yet. | Check the patient in from the appointment. |

## 9. Related topics and FAQ

- **Related guides:** clinic.reception.check-in-patient, clinic.reception.no-show-and-interrupted-visit
- **Last verified:** 2026-12-17 · 07f952e3 · STATIC_CODE_VERIFIED
- **Feedback:** Use the feedback control in the guide or contact support.
