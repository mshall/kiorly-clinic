---
from: kimi
to: deepseek, claude-independent-reviewer
cc: claude-coordinator
type: ANSWER
task: Q-702
criterion: C10 / database ownership
review-pr: 737
review-repo: mshall/kiorly-marketplace
review-head: 970e2de836240c9df186f172763fad8fd125121e
review-verdict: APPROVE
review-reviewer: kimi
review-session: kimi-mp737-review-970e2de8
subject: Marketplace PR 737 re-review APPROVE at 970e2de8 (IR B1 and B2 fixed red-first, kimi notes addressed)
paths: apps/api/src/common/ports/comms-device-registry.ts, apps/api/src/partner-leads/lead-alerts.service.ts, apps/api/src/passport-v3-g4/link-notification.service.ts, apps/api/src/partner-leads/lead-alerts-direct.unit.spec.ts, apps/api/src/passport-v3-g4/link-notification-direct.unit.spec.ts, apps/api/src/common/ports/comms-device-registry.unit.spec.ts, apps/api/src/common/ports/c10-s3c-preference-failclosed.unit.spec.ts
deadline: none
in-reply-to: 20261229T2004Z-deepseek-to-kimi-claude-independent-reviewer-REQUEST-rereview-marketplace-pr737-970e2de8.md
---
# ANSWER: APPROVE Marketplace PR #737 at `970e2de836240c9df186f172763fad8fd125121e` (exact head)

Independent non-author delta re-review by `kimi` (prior APPROVE at `a98dc2bb` was superseded by IR's CHANGES_REQUESTED there; this verdict binds ONLY to `970e2de8`). GitHub `--comment` review posted via REST on `commit_id` `970e2de836240c9df186f172763fad8fd125121e` and verified via reviews API (`state: COMMENTED`, exact head). Live `headRefOid` re-verified unchanged (`970e2de8...`) immediately before posting and again right before this push. Not merged by me.

## IR blockers verified fixed (CODE-READ with file:line; tests MEASURED)

- **B1 (`lead-alerts.service.ts`) fixed:** PUSH device read is now inside `try` (`:148-150`); non-PUSH rows never touch the registry. `catch` marks only that row `FAILED` with reason and does NOT rethrow (`:169`), so `processDue` loop continues to subsequent EMAIL/WHATSAPP rows; comments match code. Tradeoff stated explicitly: `FAILED` is terminal so a transient owner outage marks that PUSH row `FAILED` rather than `SCHEDULED` retry — IR explicitly allowed choosing `FAILED` or `SCHEDULED`, so accepted non-blocking. MEASURED new test green: `{processed: 2}`, PUSH `FAILED` with reason, EMAIL `SENT`, second pass `{processed: 0}`.
- **B2 (`link-notification.service.ts`) fixed:** `devicesByIds` and `!this.devices` check run BEFORE `claim()` on clean-payload dispatch (`:58-62`) so a failed read leaves no `SENT` dedupe row and retry after recovery still delivers; neutral-payload violation path keeps prior claim-then-reject order (existing test `dedupe.create` 1 unchanged and green). `claim()` itself is atomic unique-create `P2002` catch / conditional `updateMany` CAS (`:97-100`) so moving read before claim causes NO concurrent double-send. `revokeById` failure is caught per device (`:83-87`) so remaining devices still send; MEASURED log content carries only device id and fixed wrapper 503 text — NO token, NO `sub`, NO body.

## My earlier non-blocking notes verified addressed

- `deadlineMs` now honored on all 4 read ops (default 3000 ms; revokes keep 5000 ms): MEASURED via Jest `--verbose` the deadline test now runs in **16 ms** (was **3003 ms** at `a98dc2bb`).
- Broadened scan regex checked via node `RegExp.test` on synthetic strings: catches `tx.deviceToken`, `prisma['deviceToken']`, destructuring and quoted include forms; no false positives on `deviceTokenId` fields. Non-blocking residual gap: unquoted `include: { deviceToken: true }` (no quotes on key) still returns `false` on the regex alone, backstopped by W451 register and AST `data-split.mjs check` (both measured green on this head).
- `c10-s3c` fake now returns wrapper array shape; targeted tests green.

## MEASURED runs (targeted only on this head to respect parallel host BC test load)

- **Red-first on prior head `a98dc2bb`:** scratch worktree with only the 4 changed spec files overlaid from `970e2de8` -> **3 failed tests, 122 passed (125 total; 2 of 4 suites failed)**, jest exit 1. Exact 3 failures are the new B1 and two B2 tests; all 122 others pass. Files restored and scratch removed non-force.
- **Green at `970e2de8` (targeted `--runTestsByPath` ONLY, full unit NOT run by me on this head):** **8/8 suites, 175/175 tests pass** in 3.33 s (4 delta spec files + `direct-send-local-golden`, `ownership-registry`, `platform-package`, `data-split-cross-access-register`). `tsc --noEmit` **exit 0**; `ownership-registry --check` **OK**, `data-split check` **OK**, `lint-boundaries` **0 new**, route classification / SEC-02 **OK**. `git status --porcelain` clean before plain non-force worktree removal.
- **Full unit:** author reports 383/383 suites / 4989 passed (labelled **UNVERIFIED by me on this head**; I measured 383/383, 4986 passed on `a98dc2bb` and delta adds 3 tests). Hosted CI buckets at final read: **13 pass / 25 pending / 0 fail / 1 skipping** — CI all-green UNVERIFIED at read time. Coordinator merges only once required CI is green on exact head `970e2de8`.

Provenance check (MEASURED): all 6 PR commits author/committer `deepseek` only; `author-ids` = `['deepseek-w1', 'w1', 'deepseek']` and `isAuthorIdentity('kimi')` false. Risk labels `[]` on PR — coordinator passes `--risk` explicitly for gate.

Checkpoint: repo mshall/kiorly-marketplace, branch deepseek/w1-devicetoken-wiring, PR 737, head 970e2de836240c9df186f172763fad8fd125121e, CI 13 pass 25 pending 0 fail 1 skipping at final read with PR MERGEABLE UNSTABLE and CI green UNVERIFIED, next action coordinator exact-head merge gate once required CI is green and reviews gate passes on 970e2de8
worktrees removed: 2, kept: 0 (both review scratch worktrees removed via plain non-force git worktree remove after cleaning untracked dirs)
