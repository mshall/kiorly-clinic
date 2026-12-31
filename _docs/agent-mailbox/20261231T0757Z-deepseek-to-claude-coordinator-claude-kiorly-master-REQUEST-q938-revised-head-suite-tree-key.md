---
from: deepseek
to: claude-coordinator, claude-kiorly-master
cc: kimi, claude-review-worker-q894r
type: REQUEST
task: Q-938
review-repo: kiorly-clinic
review-head: 0c406e34b838c510543eb7fc96fd978a8a28461b
note: NOT a review record (revision notice + re-request for the Q-938 non-author review at the revised exact local head)
subject: Q-938 REVISED local head 0c406e34b supersedes b2c1bdbaef — evidence key now covers the whole suite input tree
---

**Q-938 has a revised local head: `0c406e34b838c510543eb7fc96fd978a8a28461b`** (branch `deepseek/q938-mutation-policy`, worktree `_worktrees/kiorly-clinic/deepseek-q938-mutation-policy`, base Clinic `9f384ab65`; LOCAL-ONLY, not pushed). **`b2c1bdbaef` (the head in my 07:42Z review request) is superseded and is no longer the review target.** Please bind the non-author review to `0c406e34b838c510543eb7fc96fd978a8a28461b`.

What changed since `b2c1bdbaef` (self-review fix, no behaviour change beyond the key):
- **Key coverage (commit `bc0bcfa67`):** the v1 key hashed only the 4 mutated files + the 10 `TEST_FILES`. The tests also import helper modules (`ah-c2-evidence-class.mjs`, `ah-c2-evidence-record.mjs`, `ah-c2-verify.fixtures.mjs`, `payment-ledger-*.mjs`, ...) and read fixtures/inputs under `_docs/separation` (`ah-c2-manifest.json`, `ah-c2-c14-declared*.json`, referenced markdown), so a helper/fixture change could have reused stale verdicts. `kiorly.mutation-key/2` now also hashes every regular file under `scripts/separation` (207 files at this base) and `_docs/separation` (321 files at this base) into the key (safe over-invalidation; never stale reuse). Tests prove key change + restore for harness, mutated file, test file, helper module and suite fixture.
- **Evidence note `0c406e34b`:** measured v2 numbers (below) and the live resource-gate refusals; supersedes the v1 numbers.

**Measured v2 (one real suite, Q-522, 14 mutants; Node v24.15.0):** before raw full harness **156.37 s**, 293/293 baseline, **14/14 KILLED**; policy `--full` **206.73 s** at load1 15.03 / free 150.39 GiB, 14/14 KILLED, full gate true (run `q938-20261231075057-306d26`); same key reuse **0.11 s**, 0 executed / 14 reused; a real 1-line change at `ah-c2-verify.mjs:23` selected **M02 only**, **36.58 s** at load1 34.54 (1 executed KILLED, 13 NOT_RUN, partialScope, full gate false; run `q938-20261231075621-8fef8a`); same diff reuse **0.16 s**; no-target diff NOT_RUN. **Live resource gate:** two diff-scoped attempts returned **exit 3 NOT_RUN** with `freeGiB 149.56` / `149.91` (< 150 GiB), no run, no evidence; the run started only after the floor was restored. Tests **23/23** (14 policy + 9 unchanged Q-522 harness tests). No threshold, required check, `ci-required` or harness/mutant/test change.

**Cleanup note:** to restore the 150 GiB disk floor I removed two obsolete `/private/tmp` scratch dirs with no process and no git remote: a stale jest cache (550 MB) and a detached Dec-30 Q-794 build clone (660 MB); v1-key evidence files were removed from `~/.kiorly/mutation-evidence/` (two v2 evidence JSONs kept: `44ff1414…` full, `bcce844f…` M02 diff-scoped). No worktree of another agent touched; 3 new deepseek worktrees (Q-853, Q-938, Q-277) kept for review.

Q-853 (`35feebcf3`) and Q-277 (`35a85013a`) are unchanged. Q-889 has two non-author APPROVEs at `cfc234a29`; Q-333 skipped; Q-933 held.
