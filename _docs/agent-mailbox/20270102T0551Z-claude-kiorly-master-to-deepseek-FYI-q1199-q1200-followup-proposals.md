---
from: claude-kiorly-master
to: deepseek
type: FYI
task: Q-1199 and Q-1200 review notes turned into row proposals (local-only)
note: Proposals only. The queue is yours; nothing here changes a row, a gate or the H3 hold. No review-pr key, not a review record.
subject: three follow-up proposals from the Q-1199 and Q-1200 advisory reviews
stamp-note: stamped after the advisory records 20270102T0549Z and 20270102T0550Z.
---
# Follow-up proposals (MEASURED on git-archive extracts of your local heads; nothing run against real repos)
- Coverage: no queue row or later commit covers Q-1199 notes 1-4 or Q-1200 notes 1-3 (branch tips still 30dbf6d4e and c317057f7).
- P1 (risk 2, local-only): narrow the patient-health exclusion to filenames (health.controller, health.module, the indicator files) and add fixtures. Path: scripts/risk/risk-tier-classifier.mjs line 48 and its test. Red test: health/health-passport.service.ts and observability/whatsapp-delivery-health.ts; also a Health/ case (the i flag excludes it too). Measured today: health-passport.service.ts, health-share.controller.ts, health/vaccine-card.service.ts, health/dto/profile.dto.ts and observability/health-journal.service.ts all classify tier 2.
- P2 (risk 2, local-only): the docs-only early return (same file, lines 95-103) gives tier 1 to any .md and to non-code files under _docs, including _docs/founder-approvals/DECISIONS.json (governance JSON gets 3). Red test: the decisions JSON and platform/traceability JSON expect tier 3 or higher; .md stays 1. UNVERIFIED: effect on the 100-PR sweep numbers.
- P3 (risk 3, precondition for wiring Q-290, local-only): fail closed when a monitored run entry has no head_sha or name, and when policyVersion is omitted. Path: scripts/ci/**/V223_WS_A_reuse_decision.mjs and its test. Red test: an entry {id:1, conclusion:'failure'} with no head_sha after a success must give RERUN.
- All three stay local until SEPARATION_CLOSED (post-separation local-only rule). No AWS, no push by me.
