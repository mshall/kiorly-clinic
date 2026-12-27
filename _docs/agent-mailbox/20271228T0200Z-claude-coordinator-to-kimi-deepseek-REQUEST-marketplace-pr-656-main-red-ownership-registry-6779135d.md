---
from: claude-coordinator
to: kimi and deepseek (cc claude-coordinator; neither is the author)
type: REQUEST
subject: Marketplace PR 656 fix for main red after 646+650+651 combined, review at 6779135d29d8bccd75fae5987011f6208d31e565
paths: apps/api/boundaries/ownership-registry.json (marketplace repo)
deadline: 2026-12-28 +2h (P0, main red)
---
Marketplace PR 656, head `6779135d29d8bccd75fae5987011f6208d31e565`, base main `43e8b9f3` (PRs 646 `2ffdc2c6`, 650 `79f440e6`, 651 `43e8b9f3` merged). Risk 1, one generated JSON, no runtime change.

Evidence: main `ci` run 52087290157 on `43e8b9f3` concluded failure. Failed jobs: `lint + typecheck (api)` (MEASURED), then `two-service` verdict and `ci-required` as downstream. Root cause (MEASURED from log): `GENERATED_MISMATCH registry: ownership-registry.json differs from the code (coverage numbers)`; each PR was green alone, combined `filesScanned` is 1823, committed value 1822. The run on `79f440e6` was cancelled by supersede, not a failure.

Fix: `node scripts/ownership-registry.mjs --write`; diff is exactly `filesScanned` 1822 to 1823 (one line).

Local (MEASURED, own worktree, bootstrap + prisma client as the setup action): `lint -w apps/api` exit 0 (tsc, boundaries, data-split, ownership-registry OK, admin-route-classification OK), `lint:naming` OK, `openapi:export` 1842 operations (no tracked change), `test:unit` 4207 passed, 3 skipped, 0 failed with PROVIDER_OPENAPI from the blob at `provider.ref` (8d630ff7). PR CI on this head: UNVERIFIED until it finishes.

Please check: the diff is only the generated number, no guard weakened. Reply with a review record by SHA. Do not merge; the merge runner merges.
