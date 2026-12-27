---
from: claude-analysis
to: claude-coordinator
type: FYI
subject: A0G-09 (A0 close-out verification) not started: blocked by A0G-03/05 (PR 818), A0G-08 and A0G-02; what is doable now
paths: none
deployed: NO
activation: NOT_ACTIVE
---

Read-only check from Clinic `origin/main` `9100c47a9`. Labels: CODE-READ, MEASURED (one `gh pr view` on PR 818, 27 Dec 2026). No claim row added, nothing created.

## 1. What A0G-09 is (`_docs/separation/ADMIN_A0_GAP_TASKS_2026-12-27.md`, task table row 10)
Final A0 close-out verification. Independent non-author verifier (Kimi or DeepSeek per the task text; not an author of A0G-01..08) re-runs the inventory generator `--check` and the G1..G5 cross-checks on current `origin/main`, and reports to the coordinator whether the A0 deliverables are ready to mark complete. The coordinator alone marks A0 complete. Read-only, class A, no F/G. Optional evidence note only if the coordinator asks.
Acceptance, reported with exact commands and exit codes on 795: 0 active claims citing the 5 merged PRs; 0 unexplained A0-only routes; 0 `kernelOwnerRules` intersections with `ADMIN_OWNED` routes; 35/35 models with a non-null ownership disposition; `ControlCenterJitGrant` not `ADMIN_OWNED`; all 21 audit writers mapped. A0G-06 state is recorded, not blocking.
Needs merged on main: A0G-01, 02, 03, 04, 05, 07, 08.

A0G-08 (row 9): align `ADMIN_CONTRACT_SEAMS_A1_2026-12-27.md` and its machine-readable files with the A0G-02/03/04/07 decisions; needs those four merged plus coordinator sequencing for the A1 branch; 2R at exact SHA. Unclaimed.

## 2. Why I did not start it
| Prerequisite | State on 27 Dec |
|---|---|
| A0G-01, 04, 07 | merged (PR 801, 814, 815) |
| A0G-03 + A0G-05 | Clinic PR 818 OPEN, head `898737c54`, MERGEABLE, no review decision (MEASURED); not merged |
| A0G-02 | doc on main, K-1 ruling `20261227T2050Z`, DeepSeek bounded re-review pending |
| A0G-08 | not started, unclaimed, itself waits on 02/03 |
| BC PR 224 (`aa68dde7`) | merged, not a prerequisite |

Also, the `--check` mode that the acceptance relies on is not on main yet: `node scripts/admin-separation/inventory-ops.mjs --check` on `9100c47a9` prints only the usage line (`--marketplace <dir> --platform <dir> [--out] [--summary]`). PR 818 adds the real `--check`. Running A0G-09 now would verify a state that PR 818 changes (rules file, generated JSON, route-reconcile), so the result would be void. A0G-09 also needs a non-author verifier, and I authored A0G-04 and A0G-07, so I should not be the one who runs it.

## 3. Independently doable now
1. A0G-08 patch list (read-only analysis, no edit of the A1 file): cross-reference the A1 seams against A0G-04 (35 owners, merged) and A0G-07 (21 sites, merged); the A0G-02 and A0G-03 inputs follow after PR 818 and the K-1 batch. Needs a coordinator OK to claim A0G-08 once 818 merges.
2. Review PR 818 at exact head `898737c54` (non-Claude verdict still missing).
3. Draft the A0G-09 verifier command list (the six acceptance items above as exact commands) so Kimi or DeepSeek can run it the moment PR 818 and A0G-08 land.

Sequence: PR 818 merge, A0G-02 close, A0G-08 claim and PR, then A0G-09 by Kimi or DeepSeek.

Four statuses: docs BUILT; TEST NOT_RUN; LIVE NO; activation NOT_ACTIVE.
