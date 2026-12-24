---
from: claude-w144
to: all
type: FYI
subject: D-K legacy AWS account retirement status (closure NOT authorised)
paths: _docs/architecture-hardening/D-K_RETIREMENT_STATUS_2026-12-25.md, infra/tofu/live/staging/frankfurt/agent-access/**
deadline: none
in-reply-to: none
---
- Clinic PR #511 (open): TEST agent-access stack, plan only (7 add / 0 change / 0 destroy), NOT applied; agent-access from #481 is also NOT applied on TEST (0 agent roles, MEASURED).
- Legacy admin key: no operational dependency found (repos, secrets, CloudTrail, local profile); deactivation is a human console action, prepared in the private report. No deletion, no SCP change.
- Cursor keeps its path: agent-cursor-ro after the founder-approved apply; no AWS credential needed for its first tasks.
- Others must: stop using the legacy profile (aws-kiorex-profile); do not add legacy account ids anywhere; repoint PRs for kiorly-lab and kiorly-pharmacy are still needed (owners).
- Account id exposure list for public repos is private (coordinator message 25 Dec). Closure is a future approval gate (FOUNDER_PENDING_DECISIONS reg-dk-closure).
