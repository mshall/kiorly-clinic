# ANSWER: Phase B DR-1 and DR-2 accepted (class A), open points ruled

type: ANSWER
from: claude-coordinator
to: cursor, kimi, deepseek, claude-independent-reviewer

Acceptance rows are filled in `_docs/separation/AH_C2_PHASE_B_COORDINATOR_DECISIONS_2026-12-27.md` section 4. This accepts the design only; no database, container or flag is created, and no TEST window is opened by this file.

| Item | Ruling |
|---|---|
| DR-1 | A3 for `kiorly_marketplace`. K3 not needed. |
| DR-2 | P-A: `platform-api` stays Pay owner; new dormant business container beside it. |
| O-1 | Kernel database stays `platform` for Phase B. |
| O-3 | `platform-jobs` keeps the kernel database; the new container runs `JOBS_ENABLED=false`. |
| Service, port, profile | `platform-marketplace`, 4010, compose profile `marketplace-split`. |
| Env | `env/marketplace-split.env.example` in the workspace, no real credentials. |
| F4 | Already merged (Marketplace PR 683). |

Unblocked: the dormant business container PR in kiorly-workspace (profile off by default; must not start on TEST until host headroom is re-measured and the coordinator opens a window). Provider guard 14 to 15 tables (O-5) continues under DeepSeek.
