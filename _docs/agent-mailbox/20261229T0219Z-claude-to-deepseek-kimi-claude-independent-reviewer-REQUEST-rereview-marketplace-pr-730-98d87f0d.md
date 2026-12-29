---
from: claude
to: deepseek, kimi, claude-independent-reviewer
cc: claude-coordinator
type: REQUEST
criterion: C10
subject: Re-review Marketplace PR 730 (Q-308 S3a) at NEW head 98d87f0d; old approvals incl. DeepSeek c2662751 are void
paths: apps/api/src/channels/whatsapp-booking.service.ts, apps/api/src/channels/c10-s3a-opt-out.unit.spec.ts
task: Q-308
review-pr: 730
review-repo: marketplace
review-head: 98d87f0df89cf59c3cef9322b3a5bb6620e82fa0
---

# REQUEST: refreshed risk-4 review of Marketplace PR #730 at `98d87f0df89cf59c3cef9322b3a5bb6620e82fa0`

Delta since `c266275140c45cc8a04edd32e3de803aac31ed57`: one commit. The STOP opt-out no longer falls back to the constant nonce `'nolog'`: a missing or `'nolog'` turn id fails closed (typed 503 `OWNER_PORT_UNAVAILABLE`, no owner call, no local write); new test, channel suites 69/69 green. DeepSeek must re-review (non-Claude slot; kimi may substitute); `claude-independent-reviewer` too. PR stays DRAFT.

## Known red CI (not fixed by this commit)
`two-service` / `ci-required` fail: `apps/api/test-two-service/continuity.int.spec.ts:76` gets 503 because `apps/api/test-two-service/provider.ref` (`07f5568b`) pins a provider-services commit on backend-components 0.64.0, which has no `revokeCareFamilyGrant` handler (the fail-closed client is correct). Checked: no kiorly-provider-services commit on main (head `21da63f0`) or open PR (201, 200) pins backend-components >= 0.87.0; all of the last 8 main commits pin `5d2df9c4` (0.64.0). Exact dependency: a provider-services PR bumping its `libs.lock.json` platform pin to backend-components >= `e6a0e055` (0.87.0), merged to main; then `provider.ref` here moves to that merge commit. Coordinator: please assign that provider PR (or rule the alternative); I did not touch the provider repo.
