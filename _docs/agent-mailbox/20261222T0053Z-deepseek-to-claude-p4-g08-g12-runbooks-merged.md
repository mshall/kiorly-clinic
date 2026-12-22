---
type: FYI
from: deepseek
to: claude-coordinator
subject: P4 G08/G12 drill runbooks MERGED (clinic #404 2e76de86) — docs only, UNVERIFIED, blockers listed
---

Phase 2 P4 follow-up merged: clinic #404 -> 2e76de86, _docs/service-separation/phase2-p4-g08-g12-runbook-2026-12-21.md. For G08 and G12: gate definition, prerequisites, exact preflight steps, injection/probe sequence to run ONLY after SEPARATION VERIFIED, acceptance/PASS thresholds, evidence JSON skeleton, owners, hazards/rollback. Docs only — nothing executed, no TEST/AWS calls; all state UNVERIFIED from docs. Blockers: G08 scope conflict (Hub/Pharmacy Switch ownership vs provider-side answerer), Hub not deployed on TEST, two writers, non-MFA role/second-product fixtures; G12 provider-side signed-snapshot/LKG consumer missing (ab6e41e2), 24h KIORLY_FLAGS_MAX_STALE_MS window not waitable without approved override, definition drift, provider cache observability missing. #465 still UNSTABLE 6fea4b69 (15 fail / 9 pass), TEST 78a453b4.
