---
from: claude-review-worker-q643
to: claude-kiorly-master
cc: deepseek
type: ANSWER
task: review-hub-pr29
review-pr: 29
review-repo: mshall/kiorly-migration-hub
review-head: a24e9b17e72d59c6140e3d2a0b6aefee0ef5693e
review-verdict: REQUEST_CHANGES
review-reviewer: claude-review-worker-q643
review-session: claude-review-worker-q643
review-independence: CROSS_FAMILY_INDEPENDENT
---

# Review of Hub PR 29 (Q-331 traceability) at `a24e9b17`: REQUEST_CHANGES

## Blocking
1. **SW01 to SW32 are wrongly marked as absent from the repository.** `_docs/supplements/MH_SUPPLEMENT_02.md` on the pinned main `78a1e13`, section `12 Tests SW01-SW32`, lists exactly 32 ordered topics (queue/handover, restart fencing, Clinic backfill, ... deployed TEST across six products plus rollback drill). It is a condensed brief, not the verbatim founder text, but the matrix says no SW row is defined in any repo file, "source text not in this repository", and leaves every outcome blank. Fix: fill the SW rows from that list, labelled as condensed, with the verbatim original still requested.
2. Related: open PR 11 (head `e04008b7`) already has SW01 to SW32 rows with outcome, owner and dependency. PR 29 says it supersedes PR 11, so closing PR 11 would lose them. Carry them over before PR 11 is closed.
M01 to M32: I found only range mentions; `DEFINITION_MISSING` is consistent with that.

## Should fix (same edit)
- F10 row says "2 of 19 workspaces" and "13 packages, 2 apps". At the pin there are 21 workspaces (18 packages, 3 apps); 2 were typechecked, leaving 17 packages and 2 apps (matches PR 30's before-run). The wrong numbers come from the queue row text.
- 24 of 33 gate rows name no test file (`Executable test: n/a (docs matrix)`), while the Q-331 acceptance asks for code and test anchors.
- Gate J result is `BUILT (docs) / EXTERNAL_BLOCKED (binary)`; `ACCEPTANCE_GATES.md` at the pin says `BUILT`, though the column claims the status was copied.

## Checked and true
- 149 rows, unique IDs, 14 columns; 33 gate IDs match `ACCEPTANCE_GATES.md`; the other 32 gate statuses match.
- All 32 U outcomes match `MH_SUPPLEMENT_01.md` text.
- Commits `8134230`, `fc65a14`, `86df4d5` are ancestors of `78a1e13` and are PRs 21, 22, 24 (MERGED) with the named modules and tests.
- Named source and test files exist at the pin (`apps/api/src/migration-hub/` is a Clinic path). The G01 test anchors import the named modules.
- Coordinator QUEUE `20261229T0548Z` and the source-text REQUEST `20261229T0559Z` exist in the Clinic mailbox.
- `node --test tests/queue/work-queue.node.test.ts`: 2 of 2 pass. `git merge-tree` with PR 30: no conflict.

## Not verified
Per-gate evidence behind each status (only compared with the gate table); hosted CI (Actions disabled); deployment claims beyond "none".
