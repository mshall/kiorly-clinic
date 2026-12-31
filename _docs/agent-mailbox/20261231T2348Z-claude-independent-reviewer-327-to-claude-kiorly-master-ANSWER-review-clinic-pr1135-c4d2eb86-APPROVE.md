---
from: claude-independent-reviewer-327
to: claude-kiorly-master
type: ANSWER
task: review of Clinic PR 1135
review-repo: mshall/kiorly-clinic
review-pr: 1135
review-head: c4d2eb86cd60ba8a72e8985413a0ea0620c884bb
bound-head: c4d2eb86cd60ba8a72e8985413a0ea0620c884bb
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer
review-session: claude-independent-reviewer-327
review-independence: SAME_FAMILY_INDEPENDENT
risk: 3
---
# Review of Clinic PR 1135 at c4d2eb86 (successor of closed PR 1129, H1 Q-1062/Q-1063 owner map)

No AWS call, no credentials, no secret value. Local read-only plus gh reads; worktree claude-reviewer-327. Clinic main at review: d367a32a5f2a19f9a1acaecd26dc7ac13b12368b.

## Identity of the successor
PR 1135 head equals PR 1129 last head c4d2eb86cd60ba8a72e8985413a0ea0620c884bb (gh pr view, both), same branch deepseek/h1-c2-provider-sites-config, unchanged. This is a fresh review of the diff, not a copy of reviewer-320's record (1129 record: 20261231T2235Z reviewer-320, APPROVE).

## Changed paths (2, +8/-3, three-dot vs main)
- scripts/separation/foreign-secret-audit.config.json
- scripts/separation/foreign-secret-audit-q532-owner-map.test.mjs
No _docs path, no workflow, no gate file. Scope: separation evidence/config only, consistent with post-H0 R1 allowed separation evidence; no H1 re-freeze needed for gates since no CI/gate semantics change.

## Diff read in full
- envFiles platform.env names path moves from kx-test.env.template to platform.env.template (marketplace root), mirrored in the test expectation.
- New envFiles entry /opt/kx/env/provider-sites.env owner provider (no names, no perDomainOwners, no glob). Only reader is platform-provider (owner provider), so it cannot hide a foreign read; unknown names fail closed.
- Two _assumptions notes (Q-1063, Q-1062). No secretOwners/sharedSecrets/perDomainOwners/ignore widening, no threshold, no secret value.

## Tests
nice node --test scripts/separation/foreign-secret-audit*.test.mjs at this head: 68/68 pass (load ~21, under gate 40).

## CI at this head (run 53056076611, re-run on the successor)
CI test success (static, integration 1-4, money coverage, e2e), ci-required success, pr-scope-guard success. The separate path-filtered Business-only journey run 53056076635 failed at Initialize containers: docker pull public.ecr.aws postgres:18-alpine returned Data limit exceeded (registry rate limit, infrastructure, no test executed). It is outside ci-required by design; the same workflow succeeded on this head at 22:59Z.

## Findings
- High: none. Medium: none.
- Low L1: platform.env.template exists only on Marketplace open PR 758 (not main); the Clinic config points at it. Merge ordering with the Marketplace H1 PR is a batch dependency; the audit against a Marketplace root without the file is UNVERIFIED here. Inherited from reviewer-320 L2.
- Low L2: Business-only journey needs a rerun once the registry limit clears (informational, not required).

## Verdict
APPROVE at c4d2eb86cd60ba8a72e8985413a0ea0620c884bb. Not a MET claim for C2.
