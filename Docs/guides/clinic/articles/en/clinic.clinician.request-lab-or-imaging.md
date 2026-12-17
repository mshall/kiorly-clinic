---
guideId: clinic.clinician.request-lab-or-imaging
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

# How do I request lab tests or imaging for a patient?

> Needs native review

## 1. What you will do

You add a lab or imaging order to the visit and send the lab test to a laboratory.

- **Who uses this:** The attending doctor.
- **Result:** The order shows on the visit with its status until results arrive.

## 2. Where to start

- **Path:** Encounters > Lab & imaging orders
- **Open shortcut:** Open the visit and scroll to **Lab & imaging orders**, or use **Lab orders** in the sidebar.  `/encounters/<encounterId>`

## 3. Before you start

- You are a verified clinician and the attending doctor.

## 4. Steps

1. In **Lab & imaging orders** choose the **Order type**: **Lab** or **Imaging**.
2. Type the test or study name and select **Add order**.
3. For a formal electronic lab order open **New electronic lab order**: search with **Search the test catalogue**, set **Priority** and **Collection**, then **Issue to laboratory** (or **Save as draft**).
4. If **This patient already has an open order for:** appears, review before selecting **Issue anyway**.

## 5. If your situation is different

- **Pending approval:** **These tests need extra authorisation and cannot be ordered electronically:**

## 6. What you should see

**Order issued (version … )** or **Order created**.

## 7. Correct, cancel or undo

- To cancel an issued order open its details from **Lab orders** and use the actions offered there. Issued orders are versioned and are never silently altered.

## 8. Common problems

| What you see | Likely reason | Safe next step |
|---|---|---|
| **Add at least one test.** | No test was added. | Add at least one test. |

## 9. Related topics and FAQ

- **Related guides:** clinic.clinician.write-encounter-notes
- **Last verified:** 2026-12-17 · 07f952e3 · STATIC_CODE_VERIFIED
- **Feedback:** Use the feedback control in the guide or contact support.
