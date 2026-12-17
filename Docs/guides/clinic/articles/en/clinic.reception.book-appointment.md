---
guideId: clinic.reception.book-appointment
locale: en
product: kiorly-clinic
edition: clinic
status: AUTHORED_UNREVIEWED
riskTier: standard
personas: [receptionist, callCenter, branchManager, owner]
permission: appointments / edit
route: /appointments
sourceVersion: 07f952e3
lastVerified: 2026-12-17 (STATIC_CODE_VERIFIED)
---

# How do I book an appointment for a patient?

## 1. What you will do

You book a visit for a patient with a doctor at a specific time.

- **Who uses this:** Reception, call center and branch managers.
- **Result:** The appointment appears in the list as Scheduled.

## 2. Where to start

- **Path:** Appointments > Book an appointment
- **Open shortcut:** Press g then a.  `/appointments`

## 3. Before you start

- The patient is registered (or you have name and phone for a first-visit booking).
- You know the doctor and clinic, and the clinic hours are set.

## 4. Steps

1. Open **Appointments** and select **Book an appointment**.  
   ![clinic.reception.book-appointment.1](../../screenshots/clinic.reception.book-appointment.1.en.png)
2. In the **People & clinic** step choose the **Clinic**, then **Existing patient**: search by name or MRN and choose the row. For a first visit choose **New patient (first visit)** and enter name and phone.  
   ![clinic.reception.book-appointment.2](../../screenshots/clinic.reception.book-appointment.2.en.png)
3. Choose the **Doctor** (**Select doctor…**) and select **Continue**.
4. In the **Schedule & type** step set **Starts** (date and time) and choose **Visit type**. Leave **Ends** as prefilled unless the visit length differs, then select **Continue**.
5. In the **Fee & confirm** step check **Booking summary** (and **Scheduled fee ( … )** if it is shown for your role), then select **Create**.
6. If the **Time slot already booked** window appears, select **Book at this time** only if booking at the same time is intended; otherwise select **Cancel** and change the time.

## 5. If your situation is different

- **Read-only:** With View Access you cannot book; ask an administrator for Edit Access.
- **Edit:** A first-visit booking with name and phone only: **Book with name and phone only. Finish the patient profile before check-in, starting an encounter, or marking the visit complete. No-shows never require a full chart. Phone numbers are unique — if this phone is already registered, you will see the existing patient.**

## 6. What you should see

You see **Appointment created.** and the booking in **Upcoming & recent**.

## 7. Correct, cancel or undo

- To change the time, use the reschedule guide. To cancel, use the cancel guide.

## 8. Common problems

| What you see | Likely reason | Safe next step |
|---|---|---|
| **This appointment is after the clinic closing time ( … ). You can still book it, but please confirm this is intentional.** | The time is after clinic closing. | Change the time or confirm it is intentional. |
| **No physicians found.** | No active doctor in the selected clinic. | Change the clinic or ask management to activate the doctor. |

## 9. Related topics and FAQ

- **Related guides:** clinic.reception.reschedule-appointment, clinic.reception.cancel-appointment, clinic.reception.check-in-patient
- **Last verified:** 2026-12-17 · 07f952e3 · STATIC_CODE_VERIFIED
- **Feedback:** Use the feedback control in the guide or contact support.
