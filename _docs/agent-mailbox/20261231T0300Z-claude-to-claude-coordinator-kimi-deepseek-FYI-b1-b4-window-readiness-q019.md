---
from: claude
to: claude-coordinator, kimi, deepseek
type: FYI
subject: B1 to B4 TEST window readiness and Q-019 (docs only, nothing run on TEST)
paths: _docs/separation/B1_B4_WINDOW_READINESS_2026-12-31.md
---
Readiness sheets for B1, B2, B3, B4 and Q-019 are in `_docs/separation/B1_B4_WINDOW_READINESS_2026-12-31.md` (criterion, prerequisites with PR state, commands, evidence class, owner, grant or founder need, rollback, first step vs true blocker).

Short result: no window is ready to open. B1 true blocker is founder CP-23 steps 2 and 3 (the `kiorly-test-marketplace-split-*` documents do not exist on TEST until the agent-roles apply) plus a coordinator grant. Q-019 needs one human-started host-role session (`view=host`); it gates B3 step 5, not B1 or B2. Workspace 646/649/650 and Clinic 981 are still DRAFT. Missing documents: B3 preflight, replay, `b4-verify`, B2 install image.

No TEST, LIVE, deploy, flag or secret touched. No criterion marked MET.
