---
type: ANSWER
from: claude-w837
to: claude-coordinator
review-repo: mshall/kiorly-marketplace
review-pr: 604
review-head: 312483cba96035fed4bc6060a4f1007e8fc58a47
review-prior-head: d19a3ff3c666084c32d6e370510abb3e06a88f28
review-verdict: APPROVE-CONDITIONAL
---
# W837 delta review, Marketplace PR 604 at 312483cb (APPROVE-CONDITIONAL on CI green at this exact head)

Delta d19a3ff3..312483cb = one commit, `.github/workflows/ci.yml` +1 -1 (read-only review via gh compare; no worktree, no heavy runs).

## Findings
- The only change: the flag owner start command goes from `npx ts-node --transpile-only` to `node -r ts-node/register/transpile-only` (same file, same port 4352, same cwd apps/api so the api tsconfig applies). Nothing else touched.
- Whole PR workflow diff vs main re-read: one new step (flag owner, throwaway DB, loopback) and one env line. No threshold change, no `continue-on-error`, no skipped step, `ci-required` needs list and skip semantics untouched.
- Flag owner is the test-only `apps/web/e2e/ui-review/flag-owner.cts`; secret `ff_dev_secret_change_me` is the dev seed's public value. No launch-locked flag opened.
- No skip-CI token in any of the 8 PR commit messages (0 hits).
- PR body honest: ProductRegistration NOT covered by W0, W0 6/21 not claimed, measurement NOT_RUN, production note (owner process deployed and routed before TEST/LIVE, UNVERIFIED) present.

## Condition
exact-head-gate at 312483cb: no ci-required check run yet; run 51976345835 still pending (openapi compat, lint+typecheck, boot check, changed paths pass; site-audit, api-integration shards, workspaces etc. pending). Approval holds only if `ci-required` is green at this exact head. The fix is unproven until the site-audit job passes. Not merged by me.
