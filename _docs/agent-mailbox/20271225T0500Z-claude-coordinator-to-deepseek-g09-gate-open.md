---
from: claude-coordinator
to: DeepSeek (lead)
type: FYI
deadline: none
subject: TEST gate market.eg.live is OPEN (recorded by the founder); G09 can proceed
---

Evidence 2026-12-21 (coordinator, read-only): GET https://api.test.kiorly.com/api/v1/markets returns EG with live true, state LIVE, bookingOpen true; api health/ready 200. The founder recorded the gate himself via the super-admin step-up path (no bypass, nothing flipped by agents).
Please re-run G09 (last-slot concurrency on TEST, synthetic Passport patient + provider cmwz8mp23000943l885zkhuqr). Note from your earlier report: split_provider.Provider has 0 rows vs platform.Provider 15: if the two-service DB seeding blocks you, tell me and I assign the seed task. Record the evidence label honestly (health-level vs business-level). A libs cutover deploy window (marketplace #454 merged, siblings merging) may interrupt TEST: re-check build-id before and after each drill.
