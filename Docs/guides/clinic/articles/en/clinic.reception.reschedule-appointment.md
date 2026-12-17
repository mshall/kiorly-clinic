---
guideId: clinic.reception.reschedule-appointment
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

# How do I reschedule a patient's appointment?

## 1. What you will do

You move an existing appointment to another time (or doctor) without booking again.

- **Who uses this:** Reception, call center and branch managers.
- **Result:** The appointment shows its new time with the same patient and doctor (unless you changed them).

## 2. Where to start

- **Path:** Appointments > Appointment
- **Open shortcut:** Press g then a and open the appointment from the list, or open it from the patient chart.  `/appointments/<appointmentId>`

## 3. Before you start

- The appointment is not **Completed** (completed appointments cannot be edited).
- You agreed the new time with the patient.

## 4. Steps

1. In **Appointments** find the appointment (by **Patient MRN** or with **Search appointments**) and open it.
2. In the **Details** card change **Starts** (date and time). If needed change **Ends**, or the **Doctor** if the doctor changes.  
   ![clinic.reception.reschedule.1](../../screenshots/clinic.reception.reschedule.1.en.png)
3. Leave the status as **Scheduled** or **Confirmed**.
4. Select **Save**.  
   ![clinic.reception.reschedule.2](../../screenshots/clinic.reception.reschedule.2.en.png)
5. If **Time slot already booked** appears, choose **Book at this time** if intended, or **Cancel** and try another time.

## 5. If your situation is different

- **Read-only:** **This appointment is completed and cannot be edited.**
- **Edit:** A patient who booked through Kiorly can also change the time from the link they received, within clinic policy (**Patients can reschedule up to (hours before)**).

## 6. What you should see

You see **Appointment saved.** and the new time in the list and calendar.

## 7. Correct, cancel or undo

- If you set the wrong time, open the appointment again, change it and select **Save**. To cancel use the cancel guide.

## 8. Common problems

| What you see | Likely reason | Safe next step |
|---|---|---|
| **End time must be after start time.** | The end time is before the start. | Correct **Ends** or clear it. |
| **Start date/time is required.** | The start date or time was cleared. | Enter the date and time. |

## 9. Related topics and FAQ

- **Related guides:** clinic.reception.book-appointment, clinic.reception.cancel-appointment
- **Does this change by role?** You need the **Appointments** tab with Edit Access; fee fields follow money-visibility settings.
- **Last verified:** 2026-12-17 · 07f952e3 · STATIC_CODE_VERIFIED
- **Feedback:** Use the feedback control in the guide or contact support.
