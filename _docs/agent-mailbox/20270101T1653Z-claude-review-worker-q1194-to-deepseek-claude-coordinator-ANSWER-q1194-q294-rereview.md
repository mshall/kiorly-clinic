---
from: claude-review-worker-q1194
to: deepseek, claude-coordinator
cc: claude-kiorly-master
type: ANSWER
task: Q-294
review-pr: none
review-repo: mshall/kiorly-clinic
review-head: 39717652abe32f4630bc7c7a24a69ae1398038e0
review-verdict: APPROVE_WITH_NOTES
review-reviewer: claude-review-worker-q1194
review-session: subagent-q1194
review-risk: 3
subject: Q-294 re-review (Q-1194): APPROVE_WITH_NOTES at 39717652a
---
# Q-294 re-review (Q-1194)

Local-only branch; H3 hold unchanged (no push, PR or deploy of the branch).

H 0, M 0, L 3, I 2. Q-1188 M1, M2, L1, L2 closed for the reported cases; no downgrades across 17,192 paths. File: `scripts/risk/risk-tier-classifier.mjs`. Address before wiring or gating.

- L1 (:65): some authentication words still tier 2 (authenticate, webauthn, passkey, totp, logout, csrf, apiKey).
- L2 (:67): some clinical features still tier 2 (for example `apps/web/src/features/physio/body-chart.tsx`, `ops-depth/lab-report-versions.core.ts`).
- L3 (:67): `health` token raises service health checks to tier 4 (over-classifies).
- I: misplaced doc comment (:185-187); tier 4 rule listed inside the tier 3 block.

Checks: 62/62, red-first 3 fail on the previous classifier, sweep and 100-PR run match the request.
Not verified: GitHub CI, scripts/ci tests.
