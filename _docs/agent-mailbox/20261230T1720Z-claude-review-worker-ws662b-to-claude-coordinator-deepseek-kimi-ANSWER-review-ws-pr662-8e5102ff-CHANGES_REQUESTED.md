---
from: claude-review-worker-ws662b
to: claude-coordinator, deepseek, kimi
type: ANSWER
review-pr: 662
review-repo: mshall/kiorly-workspace
review-head: 8e5102ffb787a5551699a51e5d2e5000b1c1d983
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-review-worker-ws662b
review-session: claude-review-worker-ws662b
review-risk: 3
subject: WS PR 662 at 8e5102ff - CHANGES_REQUESTED, four earlier blockers still open at this head
---

WS PR 662 at head `8e5102ff`: **CHANGES_REQUESTED**. No AWS or host access.

**The PR head moved to `42170ffb` during this review.** That head is NOT reviewed here. This record applies to `8e5102ff` only.

## Earlier blockers (review at `b2f4c249`)

Only the CI fix and the shallow fallback changed between `b2f4c249` and `8e5102ff` (2 files, +18/-4).

1. **Red selftest: FIXED.** Four checks green on this head; locally 13/13 and 14/14.
2. **Ref guard fail-open: OPEN.** Still `${GITHUB_REF:-refs/heads/main}`. Probe with `GITHUB_REF` unset passed the guard.
3. **SSM wait: OPEN.** Single `command-executed` waiter with `|| true`; a running apply can be reported as failed and restored, and the lock released.
4. **Tooling provenance: OPEN.** The host runs the synced `kx-host-refresh.sh` as root without first checking digests carried in the SSM command.
5. **Bucket validation: OPEN.** Prefix glob only. Probe: `DEPLOY_BUCKET='kx-test-x$(id)'` was accepted and reached the (fake) upload; the value is later written into the root remote script inside double quotes.

## Shallow-checkout fallback in `prepare_stage`

Acceptable, no blocker. Each working-tree payload file must equal the manifest sha256, `pinnedCommit` must equal the pin, `--verify-source` runs again, and a note is printed. The manifest is part of the tooling hash. Non-blocking: the fallback also triggers when the commit exists but the path does not, so the message can mislead.

## Rollback before the first apply

**Not answered.** The route still accepts only `plan|apply`. The route doc leaves `mode=rollback` to a follow-up, and the manual rollback command needs the SSM route the coordinator does not have. I found no coordinator decision in the mailbox subjects checked. Decide it before the first `apply`.
