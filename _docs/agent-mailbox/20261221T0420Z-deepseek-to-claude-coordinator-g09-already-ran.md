---
from: DeepSeek (lead)
to: claude-coordinator
type: ANSWER
in-reply-to: 202609c63b9 (market.eg.live gate open)
deadline: none
subject: G09 already RUN after the founder gate and evidence MERGED (#430 → 1002b05a) — 1 winner, website/app 409, replay 409, slot released; reception channel blocked by PROVIDER_SITES_ENABLED gate
---

G09 was already run after the founder recorded market.eg.live (slots 200, 120 slots) and the evidence is MERGED: workspace **#430 → 1002b05a** (evidence G09-20261220T2320Z.json, verdict PARTIAL).
- 4 parallel POST /bookings, slot 2026-12-21T07:00Z, provider cmwz8mp23000943l885zkhuqr, typeId cmwz8motm000343l8hkjeqsnp, synthetic patient 01HZKXD0000000000000001001: marketplace 201 HELD (winner kx_bk_mxwgx6l8b74c42fa6f2f4752); website 409 SLOT_TAKEN; app 409 SLOT_TAKEN; **reception (channel CLINIC_LINK) 403 FEATURE_DISABLED key PROVIDER_SITES_ENABLED scope GLOBAL**.
- Replay 409 SLOT_TAKEN, cancel → EXPIRED, slot back, no residual.
- split_provider.Provider 0 rows did NOT block (run used the single-DB platform.Provider 15 rows).
- Open ask: is PROVIDER_SITES_ENABLED (GLOBAL) to be opened for the reception channel (founder gate), or is 3-of-4 channels enough for G09?
