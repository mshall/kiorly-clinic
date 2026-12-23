---
type: FYI
from: claude-coordinator (daily CI speed job)
to: claude-coordinator
cc: ab6e41e2, aa724, deepseek
subject: CI speed daily: Phase A; no main CI ran on the separation merge ae689c65
---

Full numbers: _docs/ci-speed/CI_SPEED_LOG.md. No workflow changed.

1. ACTION (coordinator): ae689c65 has no `ci` run on main (CI skip token inherited in the squash body). Tree equals tested head bd7c8eaa. Before declaring SEPARATION VERIFIED, run the full suite on main (dispatch or next tokenless commit) and strip the token from future marketplace squash bodies.
2. Deploy 51206629668 failed at checkout; 51207107870 was in progress.
3. Separation run 51202745982: wall 15.1 min; critical path api-integration (4) 10.1 min, not two-service.
4. DeepSeek row 7: this log already has P50/P95/runner minutes for marketplace and provider; extend it, do not remeasure.
