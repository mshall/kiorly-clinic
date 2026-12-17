---
guideId: clinic.clinician.write-encounter-notes
locale: en
product: kiorly-clinic
edition: clinic
status: AUTHORED_UNREVIEWED + NEEDS_NATIVE_REVIEW
riskTier: clinical
personas: [physician, branchManager]
permission: encounters / edit
route: /encounters/:id
sourceVersion: 07f952e3
lastVerified: 2026-12-17 (STATIC_CODE_VERIFIED)
---

# How do I open an encounter and write the clinical notes?

> Needs native review

## 1. What you will do

You write the complaint, findings, assessment and plan in the SOAP form and save.

- **Who uses this:** The attending doctor.
- **Result:** The notes are saved as a draft ready to sign.

## 2. Where to start

- **Path:** Encounters
- **Open shortcut:** Press g then e and open the patient's visit.  `/encounters/<encounterId>`

## 3. Before you start

- The patient is checked in and the visit is assigned to you.

## 4. Steps

1. Open the visit from **Encounters**. Choose the **Visit type**.
2. In **SOAP** write **Chief complaint**, **Subjective**, **Objective**, **Assessment** and **Plan**.
3. Select **Save**. The visit stays **Draft** (**Draft — you can save changes.**).

## 5. If your situation is different

- **Offline:** If you are offline the page stays open but saving fails; do not close it and use **Retry** when the connection returns.
- **Read-only:** **Finalized — read only.**

## 6. What you should see

You see **Encounter saved. Status: … .**

## 7. Correct, cancel or undo

- Edit and save while the visit is **Draft**. For changes after signing see the sign-and-correct guide.

## 8. Common problems

| What you see | Likely reason | Safe next step |
|---|---|---|
| **Encounter not found.** | The visit is not assigned to you or was removed. | Go **Back to list** and check with reception. |

## 9. Related topics and FAQ

- **Related guides:** clinic.clinician.request-lab-or-imaging, clinic.clinician.prescribe-and-follow-up, clinic.clinician.sign-and-correct
- **Last verified:** 2026-12-17 · 07f952e3 · STATIC_CODE_VERIFIED
- **Feedback:** Use the feedback control in the guide or contact support.
