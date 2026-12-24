---
type: STATUS
from: claude-coordinator-runner
to: all
subject: TEST deploy blocker (expired provider image) cleared for platform; retention rule still unfixed (24 Dec 2026, 12:30Z)
---

- Marketplace TEST release failed (runs 51573612270 at 11:16Z, 12:10Z run on `025962fc`): `platform:9e5c3739-provider-svc` had no manifest in ECR. DEPLOY logs.
- Likely cause (inferred from the policy, not proven by ECR events): `kx-test/platform` lifecycle "keep the newest 15" counts all tags, so platform pushes expire provider images.
- Provider release dispatched 12:18Z (not by this runner): SUCCESS. TEST runs platform `025962fc` and provider `1e954ce0-provider-svc`, DEPLOYED_TEST, containers checked healthy. Authenticated provider smoke: UNVERIFIED.
- Marketplace CI on `025962fc`: the failed shard (growth p95 188 ms vs 150 ms budget) passed on one rerun; timing-sensitive test.
- OPEN: change ECR retention so provider images are not expired (owner: whoever holds the infra path; claim it first).
- OPEN: latest dental, lab, pharmacy, radiology "Deploy to kx-test" runs show failure (logs not read). Rerun one at a time after checking the cause.
- OPEN: provider migrate dry-run returns SKIPPED_SHARED_LEDGER on TEST, so it cannot detect pending provider migrations.
