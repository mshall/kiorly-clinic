---
guideId: clinic.reception.handle-possible-duplicate
locale: en
product: kiorly-clinic
edition: clinic
status: AUTHORED_UNREVIEWED + NEEDS_NATIVE_REVIEW
riskTier: consent
personas: [receptionist, callCenter, branchManager, owner]
permission: patients / edit
route: /patients
sourceVersion: 07f952e3
lastVerified: 2026-12-17 (STATIC_CODE_VERIFIED)
---

# How do I handle a possible duplicate patient?

> Needs native review

## 1. What you will do

You confirm whether the patient is already registered, or record a genuinely different person correctly.

- **Who uses this:** Reception and call center. Merging two charts is for branch or organization managers only.
- **Result:** One chart for the patient, or two charts flagged for manager review.

## 2. Where to start

- **Path:** Patients > Register patient > Contact & clinic
- **Open shortcut:** It appears by itself while you type a phone or national ID in registration.  `/patients`

## 3. Before you start

- You started registering a patient and entered the phone.

## 4. Steps

1. Read the **Possible existing patients** panel: name, MRN, birth year and similarity. It is a hint for you to confirm, never an automatic merge.  
   ![clinic.reception.register-patient.3](../../screenshots/clinic.reception.register-patient.3.en.png)
2. Check with the patient. If it is the same person, select **Use this patient** and continue on the existing chart.
3. If the **Phone number already registered** window appears, select **View patient** to open the existing chart, or **Change phone number** if the number was mistyped.  
   ![clinic.reception.handle-duplicate.1](../../screenshots/clinic.reception.handle-duplicate.1.en.png)
4. If it is genuinely a different person (for example a family member sharing the number), select **This is a different person** or **Yes, a different person (shared phone)**. A separate chart is created and the pair is flagged for review.
5. If you are not sure, do not finish registering; ask a branch manager to review.

## 5. If your situation is different

- **Pending approval:** Merging two charts is done by a manager only, from **Duplicate patients** (see the manager guide).

## 6. What you should see

After **Saved as a different person on a shared phone.** or opening the existing chart, you continue on the right chart.

## 7. Correct, cancel or undo

- If you chose wrongly before saving, select **Back** and change the choice. After saving, ask a manager to review and merge.

## 8. Common problems

| What you see | Likely reason | Safe next step |
|---|---|---|
| **A patient in this organization already uses this phone number. You cannot create another patient with the same phone. Use the existing chart or enter a different number.** | The same phone is already used by a patient in the organization. | Open the existing chart or change the number. |
| **Incomplete — finish before check-in** on the existing chart | The chart was booked with name and phone only. | Complete the profile before check-in. |

## 9. Related topics and FAQ

- **Related guides:** clinic.reception.find-or-register-patient, clinic.manager.merge-duplicate-patients
- **Last verified:** 2026-12-17 · 07f952e3 · STATIC_CODE_VERIFIED
- **Feedback:** Use the feedback control in the guide or contact support.
