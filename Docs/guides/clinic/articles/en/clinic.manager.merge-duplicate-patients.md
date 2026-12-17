---
guideId: clinic.manager.merge-duplicate-patients
locale: en
product: kiorly-clinic
edition: clinic
status: AUTHORED_UNREVIEWED + NEEDS_NATIVE_REVIEW
riskTier: consent
personas: [branchManager, owner]
permission: patients / full
route: /patients/duplicates
sourceVersion: 07f952e3
lastVerified: 2026-12-17 (STATIC_CODE_VERIFIED)
---

# How do I merge two charts for the same patient?

> Needs native review

## 1. What you will do

You merge charts that share a phone into one record and move visits and documents.

- **Who uses this:** Branch managers, clinic admins and group admins only.
- **Result:** One chart with all the patient's visits.

## 2. Where to start

- **Path:** Patients > Duplicate patients
- **Open shortcut:** From **Patients** select **Duplicate patients**.  `/patients/duplicates`

## 3. Before you start

- You are a clinic, branch or group administrator.

## 4. Steps

1. Open **Duplicate patients** and review each group.  
   ![clinic.reception.handle-duplicate.2](../../screenshots/clinic.reception.handle-duplicate.2.en.png)
2. Read the badges: **Safe to merge** or **Review names**.
3. In each group choose the chart to keep (**Keep · merge …**), check the **Merge these charts?** window, then select **Merge charts**.
4. For safe groups only you may use **Merge all safe groups**.

## 5. If your situation is different

- **Read-only:** Non-managers cannot use this page.

## 6. What you should see

**Duplicate merged into this chart.**

## 7. Correct, cancel or undo

- The interface has no unmerge button. Check names carefully before you merge; if in doubt leave the group.

## 8. Common problems

| What you see | Likely reason | Safe next step |
|---|---|---|
| **No phone-number duplicates found.** | No charts share a phone number. | Nothing to do. |

## 9. Related topics and FAQ

- **Related guides:** clinic.reception.handle-possible-duplicate
- **Last verified:** 2026-12-17 · 07f952e3 · STATIC_CODE_VERIFIED
- **Feedback:** Use the feedback control in the guide or contact support.
