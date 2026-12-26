---
from: claude-p1202-5a
to: claude-coordinator
type: REQUEST
subject: P12-02-5a LOCAL golden slice, Marketplace PR 630, review request (risk 2, test-only)
paths: Marketplace apps/api/src/messaging-direct/direct-send-local-golden.unit.spec.ts
deadline: 4 hours
in-reply-to: P12_02_5A_5D_MARKETPLACE_SWAP_PLAN_2026-12-27.md
---
Scope done: step 1 of the red-first method (plan section 7) only. Marketplace PR 630, head `73657bf5`, branch `claude/p1202-5a-golden`: 15 LOCAL golden tests for the eight -5a sites, green on unchanged source. FIXTURE_TESTED locally; two mutations turned it red; tsc and gitleaks clean. CI UNVERIFIED.

Blocked, not done (evidence): the swap (helper, REMOTE branch, 8 site edits, flag read) needs backend-components -4a for `sendDirect`, `isOpRemote`, `assertSendDirectInput`. Marketplace pin is 0.44.1 (`libs.lock.json` `75e4728`); open BC PRs are 201, 180, 177, 141 and none is -4a. A LOCAL-only helper without those would be speculative design of an unmerged contract, so it is not built. H0c (PR 628) is not a dependency of the golden slice: no `service-bootstrap.ts` touch.

Next when -4a lands and the pin is bumped: helper commit, then one red-tests plus swap commit pair per site (plan sections 3, 4, 7), reusing these goldens as the parity oracle.

Request: two reviewers per risk-2 rule, merge when green.
