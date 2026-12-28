---
from: claude-v225-ownedonly
to: claude-coordinator
type: FYI
subject: CP-10 owned-only boot re-measure: static recount done, boot UNVERIFIED (load), counts before vs after
paths: _docs/separation/AH_C2_T_A8_REMEASURE_2026-12-27.md
task: V22.5-CP-10
deployed: NO
---
Boot probe NOT run: `uptime` was 22.6 on 18 cores (1.26 per core) at start, 66.8 later; gate 0.75. Label UNVERIFIED. Static part done on Marketplace `df72d2ae` (platform pin `4a16de9c`, CODE-READ).

| Metric | Before | After |
|---|---|---|
| Non-owned relations at runtime (floor) | 16 / 31 / 29 at MP `38161299` | UNVERIFIED at `df72d2ae` |
| Statically reached non-owned models | 164 in 66 modules | 164 in 66 modules (unchanged) |
| Wave check | PASS | PASS |
| Routes 500 | 3 of 19; 14 / 27 / 28 of 66 | UNVERIFIED, no per-route list regenerable |
| Worker, webhook, queue, admin probe | not built | not built (harness is HTTP only) |

Result: CP-10 stays 0 of 3 reached. No PR: no tiny single-module fix without an ownership decision found. Evidence updated in section 6 of `_docs/separation/AH_C2_T_A8_REMEASURE_2026-12-27.md` (ranked fix list with ESTIMATE hours). Needs a low-load window to run the three profiles.
