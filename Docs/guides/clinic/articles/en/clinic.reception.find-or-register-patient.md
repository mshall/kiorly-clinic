---
guideId: clinic.reception.find-or-register-patient
locale: en
product: kiorly-clinic
edition: clinic
status: AUTHORED_UNREVIEWED
riskTier: standard
personas: [receptionist, callCenter, branchManager, owner]
permission: patients / edit
route: /patients
sourceVersion: 07f952e3
lastVerified: 2026-12-17 (STATIC_CODE_VERIFIED)
---

# How do I find a patient, or register a new one safely?

## 1. What you will do

You find the patient's existing chart, or register a new patient without creating a duplicate.

- **Who uses this:** Reception, call center and branch managers.
- **Result:** The patient has exactly one chart, ready for booking.

## 2. Where to start

- **Path:** Patients
- **Open shortcut:** Press g then p (within about a second), or use **Find patient** at the top (⌘K).  `/patients`

## 3. Before you start

- You are signed in with the **Patients** tab available.
- You have the patient's name in English and Arabic and a mobile number.

## 4. Steps

1. Open **Patients** from the sidebar.
2. Type the name, phone, national ID or MRN in **Quick search** (hint: **Name, patient ID, MRN, phone, national ID…**).  
   ![clinic.reception.register-patient.1](../../screenshots/clinic.reception.register-patient.1.en.png)
3. If the patient appears, open the chart and use it. Do not register again.
4. If you see **No patients match your search.**, select **Register patient**.
5. In the **Identity** step enter **First name (English)**, **Last name (English)**, **First name (Arabic)** and **Last name (Arabic)**, choose **Male** or **Female**, then select **Continue**.  
   ![clinic.reception.register-patient.2](../../screenshots/clinic.reception.register-patient.2.en.png)
6. In the **Contact & clinic** step type the **Phone**. Wait for **Possible existing patients** to finish checking.  
   ![clinic.reception.register-patient.3](../../screenshots/clinic.reception.register-patient.3.en.png)
7. If a similar patient appears, stop and follow the duplicate guide. If none appears, select **Continue**.
8. In the **Context & confirm** step answer **How did they find us?** (required), then select **Create patient**.

## 5. If your situation is different

- **Read-only:** If your **Patients** tab is View Access, you can search and open charts but cannot register or edit.
- **Offline:** If you are offline: **Saved on this device. It will register when the connection returns.**

## 6. What you should see

You see **Patient registered.** and the patient appears in the list with an MRN.

## 7. Correct, cancel or undo

- To correct details, open the row and select **Edit patient**.
- **Delete patient** is not available to reception; ask a manager.

## 8. Common problems

| What you see | Likely reason | Safe next step |
|---|---|---|
| **Phone is required.** | The phone field is empty. | Enter the number and continue. |
| **The patient list could not be loaded. Check your connection and try again.** | Weak connection or the service is unavailable. | Select **Retry**. |

## 9. Related topics and FAQ

- **Related guides:** clinic.reception.handle-possible-duplicate, clinic.reception.book-appointment
- **Can I register without a date of birth?** Yes, date of birth is optional in step 1.
- **Last verified:** 2026-12-17 · 07f952e3 · STATIC_CODE_VERIFIED
- **Feedback:** Use the feedback control in the guide or contact support.
