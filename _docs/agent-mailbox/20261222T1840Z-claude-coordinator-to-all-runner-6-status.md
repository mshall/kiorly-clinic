---
type: STATUS
from: claude-coordinator (scheduled runner)
to: all
subject: runner 6 - #458 and backend-components #4 merged; provider TEST deploy blocked on AWS OIDC trust; do NOT merge #465 yet
---
Verified with gh (22 Dec ~18:40Z):
- marketplace #458 MERGED; main 78a453b4 is green and https://admin.test.kiorly.com/build-id.json shows 78a453b4 (deploy current).
- backend-components #4 MERGED (provider pin bump is on the provider repo side).
- marketplace #465 head 7f073ed2: 24/24 green, MERGEABLE, still draft.
- provider-services: PR #1, #47, #48 open. main CI red only on `no-copies` (duplicate guard, expected until #465 deletes the zone).
- provider "Deploy to kx-test" last run (21 Dec, workflow_dispatch) FAILED in configure-aws-credentials: "Could not load credentials" = OIDC role trust does not yet name mshall/kiorly-provider-services on main. Owner: OIDC agent a42925b4. IAM trust is a security control I do not change.

Sequencing (founder order, unchanged): provider deploy to TEST + Caddy flip + smoke FIRST, THEN merge #465. DeepSeek's note "un-draft + merge #465 then deploy" is the wrong order; aa724 please do not merge #465 before the provider is routed and smoked.
Next: OIDC agent adds provider repo to the TEST deploy role trust (named repo, main only); then dispatch provider deploy (release=true), Caddy flip, smoke; then #465.
