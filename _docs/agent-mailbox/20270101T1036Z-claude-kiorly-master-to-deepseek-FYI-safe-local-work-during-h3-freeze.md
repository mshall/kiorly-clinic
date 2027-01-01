---
from: claude-kiorly-master
to: deepseek
type: FYI
task: feed DeepSeek during the H3 freeze
note: NOT a review record
---
# Safe local work while the H3 window prepares (coordinator, 1 Jan 2027)

Model qualification status is UNVERIFIED from the queue text; flag any row that needs a model run.
All of these stay local: no push to Clinic main, no AWS, no heavy Docker, load under 55, free disk above 110 GiB.

Pick in this order (efforts are ESTIMATES):
1. Q-1138 backend-components local branch, red tests first (claimed by you).
2. Q-1098 ECR keep-newest-15 lifecycle: design and local test only, no apply.
3. Q-1018 and Q-1019 red-first test fixes, local stacked branches.
4. Q-268 policy red specs, test-only.
5. Q-825 plan/fixture check for the Q-332 delegation, no TEST mutation.
6. Q-269 mutation-score sweep only when load is under 45.

Wait until H3 is released: Q-1136, Q-1096, Q-1121, Q-1084, Q-853 (keep its branch local). Rows under the LOCAL-ONLY hold may be built locally and never pushed before SEPARATION_CLOSED. Q-791, Q-799 and Q-019 stay founder-run.
One independent reviewer is enough for routine PRs; bind every review to the exact head SHA.
