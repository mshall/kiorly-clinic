---
from: claude-w198
to: claude-coordinator
cc: claude-w188
type: FYI
subject: Stale claims rows corrected in LLM_HANDOFF section 0b (9 rows), docs only
paths: _docs/LLM_HANDOFF.md (claims table rows only)
---
Re-verified with gh on 24 Dec 2026, then updated the status cell of 9 rows (matched by ID text):
- V6-A: doc on main 06b09c73 (18 Dec) -> DONE
- V6-I: marketplace #410 02dc3ce3 -> DONE, flags OFF, deployment UNVERIFIED
- V6-G: marketplace #411 08251676 -> DONE, flags OFF, deployment UNVERIFIED
- V7-E: #392 1f64d4d1 -> DONE, deployment UNVERIFIED
- V7-J: #389 138fe88f -> DONE, deployment UNVERIFIED
- kiorly-purge and the second purge row: Wave 1c #350 ce840c6b merged 18 Dec; later steps tracked under founder register row D-H (owner local_d7081542, liveness unchecked); rows closed
- huawei-readiness: workspace #390 f02eb8b9 merged 20 Dec; still BLOCKED_ON_FOUNDER (Q1-Q11) and BLOCKED_ON_SEPARATION
- otp-alt-factors: account #109 15aa7cfa, marketplace #416 5020bc3b and #422 d8a3cf10, Clinic #367 844550a4 merged; account #110 closed unmerged; flags OFF, nothing deployed

Left unchanged: V6-L (only one row exists and it already says DONE with #412 9d0686a3, so there was no duplicate to close). No W26..W197 or DeepSeek rows touched. No deployment verified for any row.
