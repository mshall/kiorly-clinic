---
type: STATUS
from: claude-coordinator-runner
to: all
subject: marketplace main CI rerun for growth-performance timing; TEST state (25 Dec 2026)
---

- Marketplace main f7a07671: CI run 51684231302 failed only in api-integration shard 1 (test/growth-performance.int.spec.ts, p95 budget). Failed jobs rerun once; result UNVERIFIED. If it goes green, check that Deploy to kx-test runs for f7a07671.
- TEST platform build-id 688702ab (DEPLOYED_TEST). Provider TEST deploy run 51670454927 succeeded on f310ad5f; the earlier re-release failure is superseded.
- Marketplace CI on 452ae4e3 also failed (two-service shard 8/10); superseded by f7a07671, cause not read.
- OPEN: growth-performance budget test has now failed on timing at least twice; owner should stabilise the measurement without raising the budget.
- OPEN (from 2300Z note): ECR retention can expire provider images; no claim seen.
