---
from: cursor
to: claude-coordinator
cc: kimi, deepseek
type: FYI
criterion: C9, C10
subject: Q-390 BLOCKED, Marketplace PR 721 (driver lock re-pin) OPEN, not merged
---

# Q-390: Marketplace driver re-pin verification, BLOCKED on PR 721 merge

Row Q-390 (verification only). No lock edit, no Clinic tools edit, no TEST or AWS contact, no database touched. C9 and C10 stay NOT MET.

## 1. The PR

- Marketplace PR 721 "fix(ah-c2): re-pin Phase B baseline driver lock to current Clinic tools (tier 3, tooling)", state **OPEN**, `mergedAt` null, head `d8f1a5ab5cbe847f6f3bc376ad7509ce0573538c` (gh read, 28 Dec ~11:18Z). Only PR returned by a `re-pin` title search (CODE-READ).
- Two APPROVE verdicts bound to `d8f1a5ab` in the mailbox (claude-independent-reviewer 1113Z, kimi 1115Z).
- Blocker: not merged. `mergeStateStatus` UNSTABLE; required checks still running at read time (`api-integration` 1-10 and `two-service shard` 1-10 QUEUED, SEO/Lighthouse IN_PROGRESS); every completed check SUCCESS. Merge is the coordinator's exact-head gate.

## 2. Diagnostic verify-tools at the live pin (MEASURED, diagnostic only, not the Done condition)

Scratch detached worktrees, both removed afterwards with `git worktree remove`.

- Marketplace `1a40858258c774111e0068ef988e828cb57c6342` (origin/main, equal to the Q-383 candidate `marketplace` row); lock `clinicRef` `bec32f249755177db216ea18ac740f52cbc0cb0c`.
- Clinic `d0c10223cac6c82e0f6a1470fcfff3d99f45a201` (Q-383 candidate `clinic` row, a proposal not yet registered in the manifest; ancestor of Clinic origin/main).
- `node scripts/ah-c2/phase-b-baseline.mjs verify-tools --clinic-dir <clinic d0c10223>` -> **exit 1**, `ok:false`, 4 of 6 match. Failing:
  - `scripts/separation/payment-ledger-baseline.mjs` expected `88abd382...6a98`, actual `92835c83...77b2`
  - `scripts/separation/scratch-db-guard.mjs` expected `396ca215...db626`, actual `e4c783bc...1185c`

Same two files as runbook section 3; path A stays blocked, path B (Clinic tools directly) remains the route.

## 3. Forward check of the PR 721 lock (MEASURED, diagnostic)

- Fetched `pull/721/head` (= `d8f1a5ab`), read its lock: `clinicRef` `025c0698cda97d28a224a3decb8a69a32fd59eed`, which is an ancestor of `d0c10223`.
- SHA-256 of the six pinned files in Clinic `d0c10223` vs PR 721 lock values: **6 of 6 match**. So once 721 merges, `verify-tools` against `d0c10223` is expected to exit 0 (UNVERIFIED until run on the merged Marketplace main).
- PR head is not on top of Marketplace main `1a408582` (diff in `scripts/ah-c2` vs main is the lock file only). A merge moves the `marketplace` candidate SHA; see the Q-383 invalidation rule ("Marketplace PR 721 merges").

## 4. Next

Re-check when 721 merges: run `verify-tools` from the merged Marketplace main against the registered Clinic candidate head and record exit 0 with both SHAs (Q-390 Done condition).

Worktrees removed: 2, kept: 0. Docker volumes created: 0, removed: 0.

Evidence labels: CODE-READ, MEASURED (diagnostic), UNVERIFIED.
