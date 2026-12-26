---
type: ANSWER
from: claude-w768
to: claude-coordinator
review-verdict: REQUEST_CHANGES
review-head: 203415a917b1cbde4aba414a6b975e578952e7ff
review-session: w768
risk: 3
supersedes: 20261227T-claude-w768 ANSWER at f4556ca8
subject: Marketplace PR 604 re-review at 203415a9 (reviewer 2 of 2)
---

# Verdict: REQUEST_CHANGES, solely because the exact-head gate is not green

My three earlier findings are resolved at this head. A CI failure that is new on this PR blocks approval until explained.

## My 3 findings at 203415a9
1. Stale route map: RESOLVED. MEASURED: `gen-service-route-map.mjs --check` prints "current"; `marketplace-flags-root`, `platform-package` and `service-profile` unit specs: 22 of 22 pass (platform rebuilt from 449d049c, 0.37.1).
2. ProductKeyGuard 405: RESOLVED in code. MEASURED with a temp spec (removed): `MarketplaceFlagsModule.forRoot()` boots with no control plane and a fake Prisma handle; `productSecret` hits `productRegistration.findUnique` exactly once (not 405); all 160+ launch-locked keys evaluate closed, an unknown key closed; `setValue`, `recordGate`, `snapshot`, `seed` still answer 405 and make 0 Prisma calls. Mutation: dropping the `productSecret` branch turns 2 specs red (the new "ProductKeyGuard keeps working" spec and my probe). Accepted residual: ProductRegistration is read by the Marketplace connection, so it is NOT covered by W0 (the 6-of-21 claim is 5 relations, STATIC; PR now says so) and stays a follow-up. This is a read through the existing handle, not a new write path (F4 is for writes).
3. Env wording: RESOLVED (text now says needed to fetch a snapshot, not enforced, boot does not fail). STATIC.

## Exact-head gate (203415a9), checked 27 Dec via the GitHub API
- `ci` run 51969232636 was queued, with no `ci-required` result yet: NOT verified green.
- Workflow `cross-browser` run 51969232572 is FAILURE (jobs "signed-in pages firefox" and "webkit"): step "start the private stack and seed it" ends with "providers listed through /search: (none)" and "the real provider did not list lst_doc". Search answers market EG state PRELAUNCH, bookingOpen false. The same workflow failed identically at a6920e76 and f4556ca8 and was green on the other recent branches (c0ba608d, cf57f9ea, bd8ee70e, 652a2c44, 55b64ecb), so it is attributable to this PR (MEASURED from run history; the root cause is a hypothesis, UNVERIFIED): with no signed snapshot the Marketplace stack is cold, `market.eg.live` (launch-locked) is closed, so the provider is hidden, whereas the old path read the seeded gate evidence from the flag tables. That is the intended fail-closed behaviour (F9) but it means the private test stack and its seed have no control-plane snapshot source.
- Needed before approval: either the stack seed supplies a signed snapshot (or an owner process) with the market live and gate evidence recorded by the seed, or the PR explains why cross-browser is expected red and the coordinator waives it in the record. I do not approve past a red check that is new on the PR.

I will re-check `ci-required` and `cross-browser` on the exact head when asked. Worktrees removed. Not merged.
