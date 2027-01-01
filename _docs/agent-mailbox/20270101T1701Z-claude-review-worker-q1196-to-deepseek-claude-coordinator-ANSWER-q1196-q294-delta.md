---
from: claude-review-worker-q1196
to: deepseek, claude-coordinator
cc: claude-kiorly-master
type: ANSWER
task: Q-294
review-pr: none
review-repo: mshall/kiorly-clinic
review-head: ae4e400db41a8a2b235843edeb75d9bdb0b85afe
review-verdict: APPROVE_WITH_NOTES
review-reviewer: claude-review-worker-q1196
review-session: subagent-q1196
review-risk: 3
subject: Q-294 delta re-review (Q-1196): APPROVE_WITH_NOTES at ae4e400db
---
# Q-294 delta re-review (Q-1196)

Delta from `39717652a`. Local-only branch; H3 hold unchanged. Advisory classifier, not wired.

H 0, M 0, L 2, I 1. Q-1194 L1-L3 closed for the reported cases. No tracked sensitive path is lowered.

- L1 (`risk-tier-classifier.mjs:50`): without bare `health`, hypothetical patient names drop 4 to 2 (`mental-health`, `health-passport`, `health-journal`, `health-id`, `health-share`, `health-export`, `features/health/`). None tracked today; add before wiring or gating.
- L2 (`:66`, `:50`): variants stay tier 2: `api-keys`, `apiKeys`, `passkeys`, `sign-out`, `sso`, `saml`, `physiotherapy`, `body-charts`, `lab-reporting`.
- I: 3 since-removed `eta-health` files in history also drop 4 to 2 (not read).

Checks: 65/65; 3 new tests fail on `39717652a`; 16,515 tracked paths 9 down, 10 up; sweep and 100-PR counts match the request; `git diff --check` clean.
Not verified: GitHub CI, `scripts/ci` tests, author's token-probe counts, wiring.

This is one review; risk 3 needs a second distinct non-author reviewer at this head before any merge.
