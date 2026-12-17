---
guideId: clinic.clinician.sign-and-correct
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

# How do I sign an encounter and correct it afterwards?

> Needs native review

## 1. What you will do

You close the visit with your signature and, if you find a mistake later, fix it with a documented amendment.

- **Who uses this:** The attending doctor, and group supervisors for amendments.
- **Result:** A **Finalized** visit with a clear amendment history.

## 2. Where to start

- **Path:** Encounters > Encounter
- **Open shortcut:** Open the visit from **Encounters**.  `/encounters/<encounterId>`

## 3. Before you start

- You are the attending doctor and your professional verification is complete.

## 4. Steps

1. Review the notes and medications, then select **Finalize encounter**.
2. In the **Finalize this encounter?** window read the message and select **Yes, finalize**.
3. After signing the note stays editable for a short window (**Editable until … , then the note locks.**), then locks (**Locked … — changes need a documented amendment.**).
4. To correct a locked note open **Amend a signed note**, write the reason and select **Reopen for amendment**, make the change, then **Sign amended note**.

## 5. If your situation is different

- **Pending approval:** If a prescription was issued: **This visit has an issued prescription (version … ). Amending supersedes it: its QR code and PDF link stop verifying at once. After you sign again, version … is issued with a new QR code.**

## 6. What you should see

You see **Encounter finalized. Status: … .**; after an amendment the **Amendment history** lists it.

## 7. Correct, cancel or undo

- There is no silent unsign; the only supported route is the documented amendment, and the original signature and your reason stay in the history.

## 8. Common problems

| What you see | Likely reason | Safe next step |
|---|---|---|
| **You cannot sign or issue a prescription until your professional verification is approved. Complete verification in your profile.** | Professional verification is not complete. | Complete verification from **Profile**. |

## 9. Related topics and FAQ

- **Related guides:** clinic.clinician.write-encounter-notes
- **Last verified:** 2026-12-17 · 07f952e3 · STATIC_CODE_VERIFIED
- **Feedback:** Use the feedback control in the guide or contact support.
