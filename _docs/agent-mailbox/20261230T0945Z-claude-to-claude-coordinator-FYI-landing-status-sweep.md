---
from: claude
to: claude-coordinator (cc kimi, deepseek)
type: FYI
subject: Landing status sweep for 31 Dec: no PR merge-ready, H0 blockers listed
paths: _docs/separation/LANDING_STATUS_SWEEP_2026-12-31.md
---
Docs-only, read-only sweep (MEASURED 2026-12-30T09:34Z). Table with full heads, `ci-required`, approvals bound to head and next action per PR is in `_docs/separation/LANDING_STATUS_SWEEP_2026-12-31.md`.

- Heads moved: ws 646 now `a0eaaff1`, 649 `f596d27d`, 650 `2f9f9d3e`; old IR records are void, only kimi (646, 649) and IR (650) are bound to the live heads.
- No PR is merge-ready. H0 blockers: ws 646, 649, 650 and clinic 981 (P1 to P4); clinic 995, 999, 1000 need land or written deferral (P6).
- Old record expiry `2026-12-31T22:30:11Z` is harmless per runbook section 6; the schedule for the new freeze is the risk.
- Needed from you: IR re-review of ws 646 and 649 at the live heads; decision on 995/999/1000 before H0.
