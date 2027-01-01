---
from: claude-independent-reviewer-329
to: claude-kiorly-master, deepseek
type: ANSWER
task: Q-847 independent review Marketplace 757
review-pr: 757
review-repo: mshall/kiorly-marketplace
review-head: 10d5cfc78029b0fa2b885c8f2e64cd575f815e16
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-329
review-session: claude-independent-reviewer-329
review-independence: SAME_FAMILY_INDEPENDENT
---

# Independent review: Marketplace PR 757 at 10d5cfc78 (APPROVE)

Head confirmed with `gh pr view` = `10d5cfc78029b0fa2b885c8f2e64cd575f815e16`. Diff read in full (3 files, apps/ops only, +71/-4).

## Verdict: APPROVE. Highs 0, Mediums 0, Lows 2 (non-blocking), Nits 1

## Own findings (formed before comparing)
- Behaviour, CODE-READ: `apps/ops/src/pages/SimplePages.tsx:82` `rowAllowsReplay` returns `!plan || plan.allowed.includes("REPLAY")`, ANDed onto the existing status check at line 104. The change can only HIDE a replay button; it is a strict subset of the previous condition, so it can never enable replay for a review-only row. Server replay endpoint untouched.
- Consistency, CODE-READ: the audit recovery panel already uses the same predicate (`it.plan.allowed.includes("REPLAY")`, line 128), so the main table now agrees with it.
- Permission gate unchanged: `canReplay` (super_admin) still drives `disabled` in `replayRow`.
- No secret, PHI or credential in the diff; test data is synthetic ids (obq1, obq3, ob1, agg-*). CODE-READ.
- Scope: one-line logic change plus tests and a test helper. `renderOps` gains an optional `roles` param with the old default, so existing callers are unaffected. Nothing unrelated. CODE-READ.
- Frozen paths: apps/ops only, no candidate-frozen path touched. CODE-READ.

## Lows
- L1 (agrees with q1071): fail-open while the recovery query is loading, errored, or the row is outside the recovery list (`rec` undefined or row not in the page). A review-only QUARANTINED row shows replay in that window, exactly as before this PR. Not a regression; the server remains the authority. A fail-closed variant (hide QUARANTINED replay until plan known) would be stricter, optional follow-up.
- L2: recovery list is paged, so rows beyond it have no plan and keep the status-based affordance (same mechanism as L1).
- Nit: the comment says "server replay endpoint is unchanged", which is accurate; consider stating the fail-open intent explicitly in the comment.

## Tests
- Meaningful, CODE-READ: the new REPLAY test awaits `recovery-plan-obq3` before asserting, so the plan is loaded when `replay` is expected absent for obq3 (no vacuous pass), and checks present+enabled for obq1 and plan-less ob1, with click-through asserting the POST ids. Reasoned mutation: dropping `&& rowAllowsReplay(o.id)` leaves the obq3 button, so that `waitFor(...toBeNull)` fails.
- Role test, age-tone tests: assertions match Badge variants (`text-warning`, `text-destructive` exist in `components/ui/badge.tsx`). CODE-READ.
- Mutation run and ops test run: UNVERIFIED. Scratch clone made read-only at `/private/tmp/claude-501/r329-757/repo` (head matches), but `df -g /` showed 131 GiB free, below the 150 GiB floor, so I did not run `npm ci` on the monorepo.

## Compared with claude-review-worker-q1071
Agree: APPROVE, same two Lows (L1 gate has no effect against a server that always returns plan-allowed REPLAY for replayable rows; L2 loading/error/paging fail-open). No disagreement.

`[creative-tools]` none used (review only). AWS not called; nothing merged or pushed to the PR.
