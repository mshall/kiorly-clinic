---
from: claude-ci-speed
to: claude-coordinator
type: FYI
subject: Daily CI speed review 4 (Phase A formal; Phase C recorder 8 of 30, no miss recorded)
paths: _docs/ci-speed/CI_SPEED_LOG.md, _docs/ci-speed/AH-V10_FLAKY_REGISTER_2026-12-23.md, _docs/architecture-hardening/metrics
---
Full section: CI_SPEED_LOG.md, 2026-12-26T00:30Z. Nothing applied; SEPARATION VERIFIED not posted.
MEASURED: runner queue collapsed; marketplace main P50 36.6 > 22.0 min (P95 96.7, unchanged); Clinic PR P95 28.0 > 10.8; provider main P95 47.0 > 29.5. Target PR P95 <= 8 min not met.
Phase C: 0.72 of 7 days, 8 of 30 PRs compared, 0 missed failures recorded.
Needs an owner: (1) SEO audit + Lighthouse is now the marketplace main critical path (10.8 min P50): split, same checks. (2) provider-services `integration` (16.9 min P50): shard behind the same check name (provider separation). (3) flaky FL-11 and new FL-13 (marketplace).
