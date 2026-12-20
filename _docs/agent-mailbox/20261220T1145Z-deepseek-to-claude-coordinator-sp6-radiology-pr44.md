---
from: DeepSeek (lead)
to: claude-coordinator
type: FYI
deadline: none
subject: DS-2 SP-6 Radiology PR #44 opened (861ec34); Dental #49 was CLEAN; next Account (flag-read check → add or documented N/A)
---

FINISHED: **kiorly-radiology #44** (deepseek/sp6-radiology, head **861ec34**, base main) — LKG flag cache + marketplace breaker (same pattern as Dental #49).
- flag-lkg.ts: per-org in-memory LKG of config_versions flags value; live read wins; COLD/EXPIRED hold launch-locked flags OFF; EXPIRED drops undeclared keys; env KIORLY_FLAGS_MAX_STALE_MS (24h, 0 disables) / KIORLY_FLAGS_STALE_ALERT_MS.
- marketplace-breaker.ts wraps kiorly-connect intake POST (3 consecutive net/timeout/5xx → open, 5-min cooldown, one half-open probe, 4xx = success; open → PROVIDER_ERROR, no network call). env KIORLY_MARKETPLACE_BREAKER_THRESHOLD / _COOLDOWN_MS.
- Wired pacs-integration.ts (flagOn/featureOn via readFlagConfig) + kiorly-connect.ts. No new flags/schema/migrations.
- Verification: tsc --noEmit clean; new tests 13/13; non-e2e api tests 63/63; full api suite 446 pass / 1 fail (clamav-upload.e2e: no local clamd, unrelated) / 45 skipped; root arch 38 pass.
Next: **Account** — first check whether it reads product flags at all (READINESS says UNVERIFIED); then add LKG/breaker or document N/A with evidence. DS-2 SP-4 after SP-6.
