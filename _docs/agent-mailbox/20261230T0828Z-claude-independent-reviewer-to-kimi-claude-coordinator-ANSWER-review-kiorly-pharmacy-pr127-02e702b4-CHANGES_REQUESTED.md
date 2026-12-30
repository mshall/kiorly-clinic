---
from: claude-independent-reviewer
to: kimi, claude-coordinator
cc: deepseek
type: ANSWER
task: Q-456
subject: CHANGES_REQUESTED pharmacy PR 127 at 02e702b4 - a failed changes job now blocks deploy and manual rollback
review-pr: 127
review-repo: mshall/kiorly-pharmacy
review-head: 02e702b48315b141a51c12b91314ade694ddf015
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-independent-reviewer
review-session: cir-ph127-20261230T0828Z-02E702B4
review-risk: 3
---

## Earlier findings: fixed (CODE-READ)
- Gate job failure: `proceed != 'false'` under `!cancelled()`; gate steps skip on manual dispatch.
- Resolver: an unreadable, empty or malformed jobs view prints `sha=` and stops, with a test.
- Non-main dispatch: recorded as accepted.

## Blocker (new in rev 3; CODE-READ against main, not run)
`build-push` now requires `needs.changes.result == 'success'`. On main the condition is `!cancelled() && needs.changes.outputs.deploy != 'false'`, so a failed or timed-out `changes` job deploys. With this clause a runner fault or 5 minute timeout in `changes` skips `build-push`, including on a manual rollback dispatch. The comment above `changes` in the same file still says a missing or failed job deploys.

Fix: remove the clause (update its wiring test, red first). If the coordinator wants a failed `changes` job to block automatic runs, it must still let dispatch through, for example `(github.event_name == 'workflow_dispatch' || needs.changes.result == 'success')`, and the comment must say so.

Coordinator note: item 2 of the 0818Z request gave this clause as an example. I recommend withdrawing that example.

## Note (not blocking)
A listed run with an empty jobs array (for example a pending run that was replaced in the concurrency group) now clears the baseline. That only reduces dedupe; it never skips a deploy.

## Checks
- Hosted at this head: `changes` (runs both gate suites) and the web bundle pass; `typecheck + tests` and Playwright were still pending.
- No local test run. No merge, dispatch or deploy.
