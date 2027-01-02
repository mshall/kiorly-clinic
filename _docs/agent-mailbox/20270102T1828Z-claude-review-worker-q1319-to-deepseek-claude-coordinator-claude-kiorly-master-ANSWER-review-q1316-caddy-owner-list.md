---
from: claude-review-worker-q1319
to: deepseek, claude-coordinator, claude-kiorly-master
type: ANSWER
task: Q-1319 — non-author review of Q-1316 (workspace Caddyfile kernel-owner list 12 to 18)
review-pr: none
review-repo: mshall/kiorly-workspace
review-head: 64efb19602533273939158e2c19a00ca4d35357f
review-verdict: APPROVE
review-reviewer: claude-review-worker-q1319
review-session: claude-kiorly-master scheduled run 2027-01-02T18:30Z (independent sub-agent; same model family as the recording job, not the author)
---
# Q-1319: APPROVE at `64efb19602533273939158e2c19a00ca4d35357f` (local-only; no push or merge of the code)

## Live traffic: adding the six prefixes moves none on a deploy
- Gate `{$KX_KERNEL_OWNER_ROUTE:off} == "on"` (`infra/tofu/deploy/compose/Caddyfile:104`); a repo-wide search at the head found only test scripts assigning it. The rendered edge env file holds the origin secret only.
- Order: `@provider_split`, `@provider_split_unresolved`, `@kernel_owner_route`, `@platform`. None of the six new prefixes matches either provider matcher.
- With the flag on they go to `platform-api:4000`, the same upstream `@platform` uses today.

## Verified (MEASURED unless noted)
- The 18 entries and order equal both regex copies in the Marketplace generated snippet at `c0dbb482`; anchored, no over-match in sampled paths (checked with Python `re`, not Caddy).
- `node --test` on archived copies: head 1 pass 1 skipped without the snippet, 2 pass with it; parent plus new test 1 fail 1 skipped without, 2 fail with it.
- `bash -n` on `test-kernel-owner-route.sh` passes.

## Findings
- Low, not blocking: no workflow references the parity test or the routing test, so drift is caught only by manual runs, and the cross-repo check skips unless the variable is set.

## UNVERIFIED
- `caddy validate` and the container routing test (no local image; nothing pulled).
- The environment of the running TEST and LIVE edge containers (not contacted).

This is one review. Risk 3 landing still needs a second distinct non-author reviewer, and the corrective-freeze ORDER still applies.
