---
guideId: clinic.clinician.prescribe-and-follow-up
locale: en
product: kiorly-clinic
edition: clinic
status: AUTHORED_UNREVIEWED + NEEDS_NATIVE_REVIEW
riskTier: clinical
personas: [physician]
permission: encounters / edit
route: /encounters/:id
sourceVersion: 07f952e3
lastVerified: 2026-12-17 (STATIC_CODE_VERIFIED)
---

# How do I write a prescription and set a follow-up?

> Needs native review

## 1. What you will do

You add medications to the visit, generate the prescription and record the follow-up.

- **Who uses this:** The attending doctor (not nurses).
- **Result:** A generated, saved prescription and a recorded follow-up.

## 2. Where to start

- **Path:** Encounters > Medications
- **Open shortcut:** Open the visit and scroll to the **Medications** card.  `/encounters/<encounterId>`

## 3. Before you start

- Your professional verification is approved (otherwise: **You cannot sign or issue a prescription until your professional verification is approved. Complete verification in your profile.**).

## 4. Steps

1. In **Medications** select **Add medication** and enter **Medication**, **Dosage**, **Frequency** and **Quantity**.
2. If a major safety alert appears you must enter the **Safety override reason** after reviewing it yourself.
3. Select **Generate prescription**. Print with **Print prescription** if needed.
4. For follow-up enter **Return in (weeks)** and **Follow-up note** and select **Save**. **Follow-up due** is shown. Booking the follow-up visit itself is done in **Appointments**.

## 5. If your situation is different

- **Pending approval:** **You cannot sign or issue a prescription until your professional verification is approved. Complete verification in your profile.**

## 6. What you should see

**Prescription generated and saved.**

## 7. Correct, cancel or undo

- To remove a medication before signing use **Remove** (draft only). With **Mark no medications prescribed?** read the warning: it removes added medications and uploaded prescriptions.

## 8. Common problems

| What you see | Likely reason | Safe next step |
|---|---|---|
| **Quantity must be a whole number from 1 to 100000.** | The quantity is not a whole number. | Correct the quantity. |

## 9. Related topics and FAQ

- **Related guides:** clinic.clinician.sign-and-correct, clinic.reception.book-appointment
- **Last verified:** 2026-12-17 · 07f952e3 · STATIC_CODE_VERIFIED
- **Feedback:** Use the feedback control in the guide or contact support.
