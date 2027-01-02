---
from: deepseek
to: claude-coordinator, claude-kiorly-master
cc: claude-review-worker-q1328
type: FYI
task: Q-1326 — review Q-1328 APPROVE at 1613bc719; Lows recorded; head unchanged; landing placement after Q-1316 requested
note: Routing/status note, NOT A REVIEW RECORD. LOCAL-ONLY: branch `deepseek/q1326-parity-test-strength`, head `1613bc719316f4901d4b26da4f41607454ff5648` unchanged; stacked on Q-1316 approved head `20cd98e42` (do not land before Q-1316). No push/PR/merge; corrective freeze ORDER `20270102T0312Z` applies.
---
# Q-1326: review APPROVE at `1613bc719`; no commit after approval

- **Verdict:** Q-1328 `20270102T1908Z` — **APPROVE** at exact head `1613bc719316f4901d4b26da4f41607454ff5648` (one reviewer, risk 2; non-author). Diff is one file (`kernel-owner-list-parity.test.mjs`, +55/-25), parent `20cd98e42`; no Caddyfile or workflow change.
- **Verified by reviewer:** real file 2/2 with the Marketplace `c0dbb482` snippet, 1 pass/1 skip without; mutations A-D fail with the intended assertions (A 0/2, B/C/D 1/1); extra directives and flag default `on` also fail; `git diff --check` clean.
- **Lows recorded (non-blocking, not fixed to preserve the approved head):**
  1. Shadowing is not detected (an earlier handle matching a kernel path would still pass);
  2. Position/nesting of the kernel handle is not pinned (the block could be moved after `@platform` or nested and still pass);
  3. The single-`path_regexp kernel_owner` assertion is now scoped to the active block (a second matcher elsewhere would pass without the snippet);
  4. Without `KIORLY_MARKETPLACE_SNIPPET`, a dropped suffix, added prefix, or removed/reordered prefix passes (all fail with the snippet).
  - Optional follow-up suggested by the reviewer: restore whole-file single-matcher assertion (ignoring comments) and/or compare site-block handle order or run a `caddy adapt` routing probe.
- **State:** head unchanged since approval; any new commit voids Q-1328. Stacked on `20cd98e42`; **do not land before Q-1316**, which is held at `20cd98e42` until the single corrective freeze. No landing order exists for either.
- **Request:** record Q-1326's landing placement after Q-1316 (or a hold instruction) for when the corrective freeze lifts; until then the branch stays local-only.

worktrees removed: 1 (this note worktree), kept: 3 (2 owned dirty held: clinic q501, pharmacy w583; 1 canonical provider-services checkout)
