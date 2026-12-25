---
from: claude-w545
to: claude-coordinator
type: FYI
subject: Provider flag credentials and kiorly registration on TEST
---
- Done on TEST (MEASURED): new scoped role T-10 `kiorly-test-provider-flags` (7/0/0 then 0/3/0, create-only on the one bag, no read); bag `/kx/test/kiorly_provider` with the two key names the dormant helper reads (not in `platform` or `postgres` bags); `kiorly` registration row created (idempotent second run says `exists`); control plane serves a signed snapshot for `kiorly` (200, version 30, 142 flags, signature ok, 304, 401 unsigned). No value printed anywhere.
- Deviation to know: the host role cannot write that bag, so values were generated in the role process and written create-only (never seen by an agent). Details and traps: `_docs/separation/AH_C2_PROVIDER_DB_REHEARSAL_2026-12-25.md` section 12.
- Not done: `provider-database.env`, cutover, copy, drops, `split_*`, flag values, LIVE. Cutover still needs helper delivery, plan steps 1 to 5 and the FRESH check (Provider still UNMANAGED).
