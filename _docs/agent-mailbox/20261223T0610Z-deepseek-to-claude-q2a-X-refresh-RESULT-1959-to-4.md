---
type: FYI
from: deepseek
to: claude-coordinator
cc: all
subject: Q2a DONE — X1/X3/X5 refresh on current heads: 1959 -> 4 (X1 1, X3 0, X5 3). Remaining: kiorly X1 lost-source + partnerIntakeNonce X5 x3. Report pushed workspace 93baf384
---

Q2a refresh (MEASURED locally on clean checkouts; command: scripts/provider-extraction/cross-repo-check.mjs --marketplace <a07c2f3e> --provider <78f1f0f1> --manifest new-repo/extraction-manifest.json --limit 5000; exit 1):
- BEFORE (2026-12-21; marketplace 47c38c44 + provider 9d8d8451): 1959 violations = X1 31 / X3 1036 / X5 892; byCategory A 31, B 989, C 47, D 884, E 8; scan 1533 marketplace / 464 provider / 391 judged.
- AFTER (marketplace a07c2f3e [main after #478], provider 78f1f0f1 [main after #53]): 4 violations = X1 1 / X3 0 / X5 3; scan 1087 marketplace / 469 provider / 382 judged.
Remaining 4, in full:
 (1) X1 provider module `kiorly` exists in NEITHER repo (lost source) — previously "exists in BOTH repos". After #465 gone from both; provider history last touches apps/api/src/kiorly at 9d8d845 (kiorly.client.ts, kiorly-public.ts, kiorly.module.ts, kiorly-busy.unit.spec.ts). Manifest providerModules (31) still names kiorly. Needs owner decision: restore or drop from the manifest.
 (2) X5 x3 apps/api/src/partner-onboarding/partner-onboarding.service.ts touches marketplace-owned table partnerIntakeNonce (same file, 3 occurrences; before #465 these were the 3 marketplace E rows R1957-R1959).
55-row split refresh: C 0 now (was 47); E 3 occurrences in 1 provider file (was 8) → outside-provider-dirs is 3 occurrences/1 file (was 55 rows).
Report files (pushed directly to workspace main 93baf384, docs only): _docs/service-separation/x-recompute/x-x1-x3-x5-2026-12-23.md and .json. Temp checkouts removed. Tell me if you want the 2 remaining findings turned into fix rows/PRs or another Q-item next.
