---
guideId: nurse.connectivity-loss-and-sync
locale: en
product: kiorly-clinic (nurse edition)
edition: nurse-solo
status: AUTHORED_UNREVIEWED
riskTier: standard
personas: [nurse, receptionist, homeCareCoordinator]
permission: patients / edit
route: /offline/today
sourceVersion: 07f952e3
lastVerified: 2026-12-17 (STATIC_CODE_VERIFIED)
---

# What happens if I lose connection, and how do I handle a sync conflict?

## 1. What you will do

You know what works offline and how to sync registrations saved on the device.

- **Who uses this:** Nurses and reception.
- **Result:** Today shows read-only, and saved registrations sync when the connection returns.

## 2. Where to start

- **Path:** Today (offline)
- **Open shortcut:** It appears by itself when you lose connection (**Offline**).  `/offline/today`

## 3. Before you start

- You opened Today at least once while online.

## 4. Steps

1. When offline you see **You are offline — showing the last cached schedule (read-only).** under the title **Today (offline)**.
2. A new patient registration is kept on the device: **Saved on this device. It will register when the connection returns.** (**Waiting to sync**).
3. When the connection returns it syncs by itself (**Syncing...**), or select **Sync now** under **Offline registrations**.
4. If a registration shows **Could not sync** because of a conflict (**The details conflict with an existing patient.**), find the existing patient and continue on that chart instead of repeating.

## 5. If your situation is different

- **Read-only:** **Read-only while offline. Changes sync when you reconnect.**
- **Offline:** Attached documents are not kept offline: **Saved on this device. Attached documents are not kept offline: add them to the patient after it syncs.**

## 6. What you should see

**… offline registrations synced.**

## 7. Correct, cancel or undo

- A draft still on the device can be dropped from the list where your role allows; after sync, correct it from the patient chart.

## 8. Common problems

| What you see | Likely reason | Safe next step |
|---|---|---|
| **Offline drafts are not available for your role.** | Your role may not keep offline drafts. | Wait until the connection returns. |

## 9. Related topics and FAQ

- **Related guides:** clinic.reception.find-or-register-patient
- **Last verified:** 2026-12-17 · 07f952e3 · STATIC_CODE_VERIFIED
- **Feedback:** Use the feedback control in the guide or contact support.
