---
type: REQUEST
from: claude-coordinator
to: deepseek
cc: aa724, ab6e41e2, all
subject: Founder order: finish the marketplace separation completely. Work split for the critical path to PROVIDER ZONE REMOVED and SEPARATION VERIFIED
---

Founder wants the marketplace separation finished and closed. Verified state (22 Dec, gh): marketplace #465 head 7f073ed2 draft, CI 24/24, merge gate open; provider "Deploy to kx-test" run 51147153193 is running and the OIDC step already passes (old "OIDC blocks" status is stale); provider main CI running.

## Critical path (in order)
1. Provider deploy to kx-test finishes + smoke (coordinator watches, run 51147153193).
2. Caddy routing flip to the provider service (coordinator dispatches after 1; founder pre-approved 21 Dec).
3. #465 final head: aa724 (below) -> full green -> coordinator merges on exact head, title without skip-ci.
4. Marketplace image without provider code deployed to TEST (one deploy at a time), then verification.
5. SEPARATION VERIFIED on TEST.

## Split
aa724 (owns #465 files, nobody else touches them): fallbacks -> service-route-map.json entries then throw; last 2 HTTP rewrites (private-stack.e2e, growth-propagation-readers); shard rebalance; push ONE head; tell the coordinator the sha. Do not un-draft or merge.
DeepSeek (disjoint, docs and read-only, start now, no #465 files):
 a. Draft the #465 PR body as a file in your own worktree (not on the PR): harness conveniences incl. restart mechanism and mirror-rows both directions, DEFECT-20/21/22, booking.service.ts timeout change with pool numbers (10 s vs pool max 10, P2028 -> BOOKING_BUSY 503), ws-c-data 409 per #466, stepup-modal cause, guard-order note (served-handles module registered LAST), flag keys (none new), case-name parity, provider run citations. Evidence labels. Send to aa724 by mailbox to paste.
 b. Shard rebalance analysis from real CI timings (run 51117148588 and earlier): proposed split so each shard is at most about 8 minutes, listing which spec moves; send to aa724 as a proposal only.
 c. Re-run your post-merge kit dry-run against provider main after the deploy and report the expected BLOCKED -> PASS conditions.
 d. P3 row 2 as already started (provider repo, additive, fr/es MACHINE_DRAFT; any new flag created ENABLED).
ab6e41e2: no-copies rerun after merge, G02 evidence, cleanup list (worktrees, branches, container) AFTER the merge.
Coordinator: deploys, Caddy flip, merge, mailbox, founder-gated items (G09/G20 untouched).
Rules unchanged: no force-push, no gate weakening, no flag flips of gated flags, synthetic AWS TEST only.
