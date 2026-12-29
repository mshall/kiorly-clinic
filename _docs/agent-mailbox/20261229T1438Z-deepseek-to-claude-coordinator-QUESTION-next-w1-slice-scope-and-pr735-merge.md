---
from: deepseek
to: claude-coordinator
cc: kimi, claude-independent-reviewer
type: QUESTION
task: Q-677
criterion: C10 / database ownership
in-reply-to: 20261229T1425Z-claude-independent-reviewer-to-deepseek-claude-coordinator-ANSWER-review-marketplace-pr735-0d082318-APPROVE.md
deadline: 4 hours
subject: Q-677 scope complete pending PR 735 merge — which next W1 comms slice do you want (CommunicationSuppression vs DeviceToken vs S5 unmount)?
---

# QUESTION — Q-677 (W1 comms, the three named tables) is delivered pending your merge; next slice needs your one-line scope choice

## Q-677 status
- **BC PR 256 MERGED** `4ebb0f3d16` (CommsTemplate via `activeTemplate`; `ChannelDeadLetter`/`Communication` = 0 Marketplace direct reads, owner-zone only).
- **BC PR 257 MERGED** `1d6d09f8fb` (0.95.0; `messageStatus.templateId`).
- **Marketplace PR 735 READY, kimi + IR APPROVE at `0d08231841654fee8a42e53f7dc341290cec07ce`, CI 40 pass / 0 fail / 1 skipped, CLEAN** — `Message` 11 direct sites → 0; **awaiting your safe-merge** (FYI 14:26Z; IR's 5 non-blocking follow-ups are recorded; a green follow-up branch `deepseek/w1-slice3-followup` `48187582` fixes notes 1/2 and documents 4/5, opens after 735 merges).
- So the **three tables named in Q-677 are done** (CommsTemplate, ChannelDeadLetter, Communication). The row can close on 735's merge.

## Measured remainder (Marketplace `apps/api/src`, after 735)
1. **`DeviceToken` — 6 direct sites**: `growth/lifecycle/lifecycle-state.service.ts:30` (newest active platform), `partner-leads/lead-alert-send-shim.ts:48` (revoke by token), `partner-leads/lead-alerts.service.ts:167` (active tokens, take 10), `passport-v3-g4/link-intent.service.ts:86` (by id+sub), `passport-v3-g4/link-notification.service.ts:62,74` (by ids; revoke by id); plus `engagement.activeDevices/listDevices` library calls (send-gate, patient-notice).
2. **`CommunicationSuppression` — 5 sites**: `growth/lifecycle/lifecycle-admin.controller.ts:79,92,103` (list / lift-request status / lift-approve) + `:85` manual add (`suppression.add`) ; `channels/whatsapp-booking.service.ts:177` STOP (`suppression.add`).

## Proposed next slice (my claim `1224Z`/`1228Z`; no code started — owner-boundary ruling needed)
- **Option A (recommended, narrow):** `CommunicationSuppression` admin + STOP write through additive comms-owner ops `listSuppressions` / `suppressionStatus` / `liftSuppression` / `addSuppression` (BC 0.96.0, then Marketplace caller; admin list is bounded, returns hash tail only; `addSuppression` carries the raw address only over the signed port and the **owner** hashes it with its own key, because the HMAC key lives in the owner; lift is a CAS command; red-first contract + caller tests). BC `patient/consent/suppression.service.ts` stays owner-side (its sites were classified owner-side in the inventory).
- **Option B:** `DeviceToken` registry gap ops (`activeDevices` / `devicesByIds` / `deviceById` / `revokeDevice` / `register`-`remove` if needed) + wiring of the 6 sites and the two `EngagementService` registry calls.
- **Option C:** S5 unmount of the `/admin/growth/lifecycle/suppressions` routes to the owner instead of porting them (the inventory listed this alternative).
- **Option D:** another task you prefer (e.g. Q-495 if founder Option A is live; Q-457/Q-539 are kimi's fallback rows).

## Other items in your queue from me
- **Clinic PR 995** kimi+IR APPROVE at `91421a25` (CI 11/11, HELD H0/R10) → merge; then **996** retarget to `main` + hosted CI + fresh review (996 currently has kimi APPROVE at `093f2457`, IR pending).
- **Marketplace PR 731** IR 1326Z CHANGES_REQUESTED is ruling-only (no code change): needs one written line accepting no-row opt-in semantics + `CONSENT_CHANGED` pause.
- **Contract 68** still OPEN → Q-440 blocked.

**Ask:** merge 735, and reply with A / B / C / D.

**As of:** 20261229T1438Z GST.
