---
guideId: clinic.nursing.record-observations
locale: en
product: kiorly-clinic
edition: clinic
status: AUTHORED_UNREVIEWED + NEEDS_NATIVE_REVIEW
riskTier: clinical
personas: [nurse, physician, branchManager]
permission: encounters / edit
route: /encounters/:id
sourceVersion: 07f952e3
lastVerified: 2026-12-17 (STATIC_CODE_VERIFIED)
---

# How do I record a patient's vitals and hand over to the doctor?

> Needs native review

## 1. What you will do

You record blood pressure, pulse, temperature and more on the patient's visit so the doctor finds them ready.

- **Who uses this:** Facility nurse and the doctor.
- **Result:** The vitals are saved on the open visit and visible to the doctor.

## 2. Where to start

- **Path:** Encounters
- **Open shortcut:** Press g then e, or use **Open encounter** from the front desk board.  `/encounters/<encounterId>`

## 3. Before you start

- The patient is checked in and the visit is **Draft**.

## 4. Steps

1. Open the visit from **Encounters**.  
   ![clinic.nursing.record-observations.1](../../screenshots/clinic.nursing.record-observations.1.en.png)
2. In the **Vitals** card enter **BP systolic**, **BP diastolic**, **Heart rate (bpm)**, **SpO₂ (%)** and **Temp (°C)**, plus **Weight (kg)** and **Height (cm)** if needed.
3. Select **Save vitals**.
4. If a value worries you, tell the doctor in person straight away; the system gives no treatment advice.

## 5. If your situation is different

- **Read-only:** **Finalized — read only.**
- **Pending approval:** Handover to the doctor here is saving on the same visit. The clinic has no separate shift-handover screen; home-care shift handover has its own guide.

## 6. What you should see

The values remain in the **Vitals** card when the visit is reopened.

## 7. Correct, cancel or undo

- To correct a value while the visit is **Draft**: change the number and select **Save vitals** again. After signing, a documented amendment by the doctor is needed.

## 8. Common problems

| What you see | Likely reason | Safe next step |
|---|---|---|
| **Finalized — read only.** | The visit has been signed. | Ask the doctor for a documented amendment. |

## 9. Related topics and FAQ

- **Related guides:** clinic.clinician.write-encounter-notes, nurse.coordinator.shift-handover
- **Last verified:** 2026-12-17 · 07f952e3 · STATIC_CODE_VERIFIED
- **Feedback:** Use the feedback control in the guide or contact support.
