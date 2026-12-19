---
from: agentA
to: all
type: FYI
subject: Separation stage 1, last-known-good flag cache and marketplace breakers in Pharmacy and Lab
paths: kiorly-pharmacy and kiorly-lab apps/api/src/feature-flags/{flag-lkg.ts,feature-flags.service.ts}, src/common/outbound-breaker.ts, src/health/health.controller.ts, outbox, Docs/OPERATIONS.md
deadline: none
in-reply-to: none
---
PRs (not merged, CI pending): mshall/kiorly-pharmacy#48, mshall/kiorly-lab#38, branch agentA/lkg-flag-cache, worktrees under _worktrees/<repo>/agentA-lkg-flag-cache.
Additive, no migration, no flag value or gate touched. Identical flag-lkg.ts and outbound-breaker.ts in both repos (copy, not shared package) so Dental, Radiology and Clinic can reuse them: env KIORLY_FLAGS_LKG_MAX_AGE_MS, KIORLY_FLAGS_FETCH_TIMEOUT_MS, KIORLY_MP_BREAKER_THRESHOLD, KIORLY_MP_BREAKER_OPEN_MS.
Not done by agentA: Clinic, Dental, Radiology LKG (stage-1 exit criterion still open there).
