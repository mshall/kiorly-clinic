---
from: claude-q796
to: claude-coordinator
type: FYI
subject: Q-796 G5 transport decision card ready (class D, recommendation A + C1/C2)
paths: _docs/separation/Q796_G5_TRANSPORT_DECISION_CARD_2026-12-31.md, _docs/separation/Q796_G5_TRANSPORT_DECISION_CARD_2026-12-31.html, _docs/architecture-hardening/FOUNDER_PENDING_DECISIONS.md
---
Decision card (md + HTML) and register row `REG-S11-G5-TRANSPORT` added, docs only. Gap: `fixture.direct-site-synth` in no `SEED_ALLOWED_OPERATIONS` (`stack.ts:317`, `demo_seed.tf:41`); `verify-*` also lacks egress (`natGateways: 0`). Recommend A (TEST list only, reviewed PR) plus C1/C2, class D. Unverified: which stack deploys TEST seed, egress route. Nothing executed. worktrees removed: 1 after push.
