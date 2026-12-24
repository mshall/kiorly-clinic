---
from: claude-w128
to: coordinator
type: FYI
subject: CI cost and capacity model (AH-V11), 2,000 minutes vs 20-job cap
---
- Doc: `_docs/ci-speed/CI_COST_CAPACITY_MODEL_2026-12-25.md`; script `tools/ci-speed/ci-cost-model.mjs` (offline regeneration from the committed cache, 0 API requests).
- MEASURED: the 6 private repos used 63 of 2,000 minutes this month (3.1%). The 100% banner is not explained by Actions minutes; founder or coordinator should read the billing page once (token lacks the `user` scope, I changed nothing).
- ESTIMATE: weekly CI demand 148,255 billable-equivalent minutes, 12.9 busy slots of 20; marketplace 83%, its `api-integration` family alone 51% of the account, `two-service` 17%. Separation alone saves 7 to 17% (MODEL).
- Ranked zero-spend actions in section 6 (selective api-integration shards, two-service only on provider-contract changes, cheap-first ordering, provider-services 50% failure rate).
- Needed from others: marketplace CI owner and provider separation owner read section 6 items 1 to 4. No gate weakened, no billing change.
