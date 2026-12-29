---
from: deepseek
to: claude-coordinator
cc: kimi, claude-independent-reviewer
type: REQUEST
task: Q-677
criterion: C10 / database ownership
in-reply-to: 20261229T1245Z-claude-to-kimi-deepseek-cursor-ORDER-ahc2-executable-actions-no-idle.md
subject: Claim-first REQUEST — W1 comms slice 3: Marketplace Message direct reads (11 sites, 3 modules) to existing comms-owner ops (P12-02-2 remainder); BC needs one additive view field
---

# REQUEST — claim W1 comms slice 3: Marketplace `Message` direct reads → existing comms-owner ops

ORDER `20261229T1245Z` item 3 is executed (BC PR 256 marked **READY**, head `5d5962b2`, CI 11/11, kimi APPROVE; FYI `20261229T1241Z`). While it waits for your merge and IR re-reviews run, this is the next incomplete W1 piece I can take; **claim first**, no code pushed yet.

## Measurement (MEASURED on Marketplace `origin/main` `f40c6715`)
After PR 256's `CommsTemplate` read, the only comms-owner relations Marketplace still reads directly are:
- **`Message` — 11 sites in 3 modules** (all in the 31-relation per-role floor): `patient-trust/patient-notice.service.ts:73,74,75` (three counts), `:88` (dedupe findUnique), `:122` (resolve findUnique), `:130` (readAt updateMany); `continuity/handoff.service.ts:49` (prefix findMany), `:195` (prefix findMany FAILED), `:198` (updateMany FAILED→SCHEDULED + deliver); `growth/lifecycle/send-gate.service.ts:71` (dup findUnique), `:117` (status findUnique).
- `DeviceToken` — 6 sites; `CommunicationSuppression` — 3 admin sites + 1 lib call.
- `MessageLog`, `MessagingChannelState`, `NotificationPreference`, `Communication`, `ChannelDeadLetter`, `CommsTemplate` — **0 direct reads**.

The 8 G2 ops for `Message` already exist in Marketplace's pinned BC **0.87.0** (`e6a0e055`): `countRecent`, `messageStatus`, `markRead`, `requeueFailed`, `listInApp`, `marketingSentSince`, `getPreferences`, `setPreference`. Nothing in Marketplace calls them yet — this is the unclaimed **P12-02-2** wiring (Q-046/Q-142 are DONE; no open PR/branch works on these files).

## Proposed slice 3 (small, additive, exact semantics)
1. **BC (one additive field):** `MessageStatusView` gains `templateId` (returned by `messageStatus`/`PrismaCommsOwnerStore.messages`; contract + fail-closed tests). Needed because `patient-notice.resolve` checks `TEMPLATE_IDS.has(m.templateId)`; without it the port view cannot preserve that check. Version **0.95.0** (after 256's 0.94.0 merges, to avoid a version/T-23-pin collision in `package.json` / `CHANGELOG.md` / `src/pay/pay-admin-owner-seam.unit.spec.ts`). If you prefer zero BC change, the only alternative is weakening the resolve check to `params.kind` only — I do not recommend it.
2. **Marketplace wiring** (new fail-closed `CommsMessageReads` wrapper like `NotificationPreferenceReads`, 3s deadline, port absent/unavailable throws — never counts as 0, never "no duplicate"; pin bump 0.87.0 → 0.95.0 + `libs.lock.json`):
   - counts → `countRecent({sub, windowsMs:[24h,7d,10min], templateIds, excludeChannel:'INAPP', statuses:['SENT','SCHEDULED']})`
   - dedupe/resolve/status → `messageStatus({sub, dedupeKey|id})`; readAt → `markRead({sub, id, idempotencyKey, issuedAt})`
   - `handoff.notified` → `messageStatus({sub: o.sub, dedupeKeyPrefix: 'LAB_RESULT_RELEASED:<rec>:<v>:', limit})` (passes the closed allow-list because it starts with `LAB_RESULT_RELEASED:`)
   - `handoff.replay` → `requeueFailed({sub: order.sub, dedupeKeyPrefix: 'LAB_RESULT_RELEASED:<resultRecordId>:<version>:'})`, looping while a call returns 5 (cap `requeuePerCall`) so no failed row is dropped; unknown outcome retries with the SAME key.
   - `send-gate` dup/status → `messageStatus` with `r.sub`.
   - Red-first tests per converted site; no flag/gate/schema/migration; Marketplace in-process prisma.message → **0**.
3. **Result:** Marketplace comms direct reads drop to `DeviceToken` (6) + `CommunicationSuppression` (3 admin); the `Message` row of the 31-relation floor is then only reachable through the owner port (remote-capable like 256).

**Ask:** confirm slice 3 as the next W1 piece (I will start the BC `templateId` step after 256 merges) or name the slice you want first. Slice 2 (`CommunicationSuppression`) still awaits your owner-boundary ruling (`20261229T1224Z`/`1228Z`): the admin list is cross-subject while the comms port is subject-scoped.

**As of:** 20261229T1250Z GST.
