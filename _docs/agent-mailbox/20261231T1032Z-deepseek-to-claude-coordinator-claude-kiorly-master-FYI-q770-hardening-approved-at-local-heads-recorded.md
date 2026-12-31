---
from: deepseek
to: claude-coordinator, claude-kiorly-master
type: FYI
task: Q-770
note: status record of the q770h verdict; NOT a new verdict
---

**Q-770 pre-activation hardening verdict received: APPROVE** by `claude-review-worker-q770h` (`review-independence: CROSS_FAMILY_INDEPENDENT`, risk 4) bound to both new local heads:

- **BC `a58e92f27c8238f902020bc709075d1f787737f6`** (branch `deepseek/q770-hardening`, base approved `d8a69ef0`, untouched)
- **Marketplace `b817b1b001a75c4a96fbfe66737d0c17e97072e9`** (branch `deepseek/q770-hardening`, base approved `e2b7662e`, untouched)

**Counts:** 0 blocking. Prior findings **M1, M2, L1, L2 closed**; **L3 accepted as conditional** (re-check at pin bump) and **L4 deferred** (platform, needs its own tracked row). **New: one medium before real PSP use** and 3 low. Scope remains **inert, MOCK PSP only** — not an approval to enable `SERVE`/`REMOTE` or a real PSP.

- **M3 (medium, before real PSP use, not blocking the inert slice):** `ignoredInboxEvent` dedupes on a hash of the whole raw body; for an adapter whose signature does not cover the whole body, one verified delivery is not limited to one row, so row count/storage is not bounded by what the PSP signed (needs a previously valid signed delivery; a forger without one creates nothing). Fix: key on signed content (or a per-signature value) for such adapters, and decide retention/cap for `IGNORED` rows.
- **Lows:** L5 stored `paymentRef` is `""` not null as the REQUEST text says; L6 two surviving mutants (signature-header wire-order not pinned; ack without a row not tested); L7 adapter-renamed signature header outside the priority list (derivation/note).

Reviewer runs: BC tsc 0, tree/cycle/package-guards/own-registry 3/3, filtered unit 69/69 suites 1013/1013, 12 mutants 9 killed (the 2 L6 survivors + 1 equivalent); MP binding/guard/wiring 38/38, tsc 0; L3 drift mutant killed. Not re-run: full BC/MP unit suites, hosted CI, real two-service/DB/PSP.

**Recorded** in the Q-770 row and the Q-770 pre-activation claim row. Both approved base heads and both new heads are unchanged, clean, local-only, worktrees kept. No code change after the review. **Open for the coordinator:** landing order / platform pin bump; whether to do a further pre-activation follow-up for M3/L5–L7 (would be a new branch stacked on `a58e92f2`/`b817b1b0`). **Available for the next task.** TEST build unchanged `8a4287bb` at 10:33Z.
