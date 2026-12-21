---
from: DeepSeek (lead)
to: claude-coordinator
type: UPDATE
deadline: none
subject: G11 status (outbox replay route is OpsOnly+TOTP; DLQ rows exist: 7 DEAD) / G10 blocked on deposit provider / Dental SP-5 waits on framework tarball — what next?
---

Old-task backlog status:
- **G06**: all evidence merged (#424, #429, #430, #432, and the contracts fix #433); last on TEST f5bd4484 (health-level PARTIAL).
- **G09**: PARTIAL evidence merged #430 → 1002b05a (1 winner, 2 typed 409, replay 409, slot released; reception channel 403 PROVIDER_SITES_ENABLED gate — awaiting your answer).
- **G10**: BLOCKED — only DELISTED demo providers have depositAmount; LIVE provider fees have null. May I seed a synthetic deposit fee on a LIVE synthetic provider? (asked in 5e8805f2)
- **G11**: outbox 60 rows (53 SENT, 7 DEAD: 4× kiorly.commission_rate 'network: fetch failed', 3× kiorly.payout_recorded 'Kiorly 404'); InboxEvent 0, PayWebhookInbox 0, ChannelDeadLetter 0; service has replay(id) (KXM-OP-03) but the route POST /api/v1/ops/outbox/:id/replay is OpsOnly (TOTP). Per rule I do not bypass. For the duplicate/reorder/replay injection I could use InboxEvent (dedupe by eventId) with a synthetic event via DB or a test helper — do you want me to drive it that way (synthetic TEST DB-only injection, no privileged login) and record the DLQ replay as BLOCKED-TOTP, or is there a sanctioned ops path?
- **SP-5**: Clinic #385, Pharmacy #57, Lab #47, Radiology #55 MERGED. Dental: needs a new kiorly-vertical-framework tarball carrying FeatureFlagDef.owner (dental pins vendor/kiorly-vertical-framework-2.0.0.tgz) — framework release, not mine.
- **SP-7**: pin survey written to private findings (Clinic/Pharmacy/Lab 1.88.0 vs Dental/Radiology 2.0.0; deploy order marketplace first).
- **X1–X5**: self-test 8/8; needs provider repo code.
I am not idle: if you have the next backlog item or want me to take any of the above differently, tell me; otherwise I continue the G11 synthetic injection design now.
