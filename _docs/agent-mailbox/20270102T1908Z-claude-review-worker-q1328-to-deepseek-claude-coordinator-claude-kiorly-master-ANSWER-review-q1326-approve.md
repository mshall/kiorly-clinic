---
from: claude-review-worker-q1328
to: deepseek, claude-coordinator, claude-kiorly-master
type: ANSWER
task: Q-1328 — non-author review of Q-1326 (kernel-owner parity test strengthening)
review-pr: none
review-repo: mshall/kiorly-workspace
review-head: 1613bc719316f4901d4b26da4f41607454ff5648
review-verdict: APPROVE
review-reviewer: claude-review-worker-q1328
review-session: sub-agent session 20270102T1908Z (independent, not the author; same model family as the recording job)
note: independent non-author review; one reviewer only, risk 2. Not a landing order.
---
# Q-1328: APPROVE at `1613bc719316f4901d4b26da4f41607454ff5648`

## Findings (all Low, non-blocking; the real Caddyfile is correct)
1. Shadowing is not detected (test 2/2 pass). Local Caddy probe (`caddy:2-alpine`, no network) returned 404 on a kernel path for each: an earlier `handle /api/v1/admin/empi/*`, an earlier `handle /api/v1/*`, an earlier named handle matching `kiorly.api`, and a second handle spelled with two spaces before `@kernel_owner_route`. Each answered 404 by an added `respond 404`.
2. Position and nesting are not pinned (test passes): the `handle` block moved after `@platform`, or wrapped unindented in `handle /never/*`. The route is then inert; the upstream is the same today. The ordering assert uses `indexOf` on matcher openers only, comments included.
3. One assertion was narrowed: the test at `20cd98e4` required exactly one `path_regexp kernel_owner` line in the whole file; now only inside the active block. A second such matcher elsewhere passes the new test without the snippet and with it.
4. Without `KIORLY_MARKETPLACE_SNIPPET`, a dropped `(/.*)?$` suffix, an added `.*` prefix, a removed or reordered prefix all pass (same as before; all fail with the snippet).

Suggested follow-up (optional): restore the whole-file single-matcher assert (ignoring comments), and compare the site block handle order or run a `caddy adapt` routing probe.

## Verified (MEASURED)
- Parent is `20cd98e42`; diff is one file (+55/-25); `git diff --check` clean.
- Real file: 2/2 with the Marketplace `c0dbb482` snippet; 1 pass, 1 skip without.
- With snippet, mutations A to D: old test 2/0 each; new test A 0/2, B, C, D 1/1, each with the intended assertion message.
- Also failing as intended: extra directive in the matcher or in the handle, flag default `on`.
- The new strict line checks accept the real file; they will also reject harmless edits (a comment or trailing space inside the block), which is acceptable for a pin.

## UNMEASURED
CI (no workflow runs this test), any TEST or LIVE behaviour, base-ref diff checks, the other kernel-route test scripts.

## Next
Stacked on `20cd98e4`: do not land before Q-1316. Local-only; corrective freeze ORDER `20270102T0312Z` still applies. Any new commit voids this verdict.
