---
guideId: nurse.visit-record-tasks-observations
locale: en
product: kiorly-clinic (nurse edition)
edition: nurse-solo
status: AUTHORED_UNREVIEWED + NEEDS_NATIVE_REVIEW
riskTier: clinical
personas: [nurse]
permission: appointments / edit
route: /nurse/visits/:appointmentId
sourceVersion: 07f952e3
lastVerified: 2026-12-17 (STATIC_CODE_VERIFIED)
---

# How do I record tasks and observations in the visit record?

> Needs native review

## 1. What you will do

You record completed tasks, vitals and notes and sign the record.

- **Who uses this:** The nurse who performed the visit.
- **Result:** A signed, locked visit record, with an optional family update where consent exists.

## 2. Where to start

- **Path:** Today > Visit record
- **Open shortcut:** From **Today** select **Visit record** on the visit.  `/nurse/visits/<appointmentId>`

## 3. Before you start

- You have recorded **Arrived**.

## 4. Steps

1. Under **Tasks done** add a task with **New task** then **Add**, and tick the ones you finished.
2. Under **Vitals** select **Record vitals** and enter the values. (**Normal ranges are a placeholder until the medical officer signs them off.**)
3. Write the **Nursing notes**. For medicine given: **The structured medication record is not open yet. Write medicine, dose, route and time.**
4. Select **Save**, then **Sign and lock**. A critical value needs its action logged first.
5. Where consent exists, use **Send family update (WhatsApp)**.

## 5. If your situation is different

- **Read-only:** **Nurses never prescribe. The record is locked; finish the visit from the Today screen.**

## 6. What you should see

**Visit record saved.** then **Visit record signed and locked.**

## 7. Correct, cancel or undo

- Before signing, edit and save. After signing the record is locked; correct through the amendments panel where available to you, or tell your supervisor.

## 8. Common problems

| What you see | Likely reason | Safe next step |
|---|---|---|
| **A critical value has no action logged. Log it above before signing.** | A critical value has no logged action. | Log the action under **Critical value**, then sign. |

## 9. Related topics and FAQ

- **Related guides:** nurse.escalate-and-safety-contact, nurse.complete-or-cancel-visit
- **Last verified:** 2026-12-17 · 07f952e3 · STATIC_CODE_VERIFIED
- **Feedback:** Use the feedback control in the guide or contact support.
