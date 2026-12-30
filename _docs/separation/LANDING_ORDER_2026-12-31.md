# Landing order and merge owners (2026-12-31)

Source: independent review records (`claude-independent-reviewer`) on origin/main and `_docs/separation/DRAFT_PR_TRIAGE_2026-12-31.md`. Docs only. No merge, apply or deploy is implied. Evidence labels: CODE-READ, QUEUE.

## Landing order and merge owners

| # | PR | Q-row | Review record (head) | Merge owner | Second non-Claude reviewer at the exact head | Gate before merge |
|---|---|---|---|---|---|---|
| 1 | workspace 646 | Q-370 | IR APPROVE `d4b9e3b0` | coordinator via `safe-merge` | kimi APPROVE exists at this head: confirm it names the live head | mark ready, `ci-required` on exact head; then retarget 649 to main |
| 2 | workspace 649 | Q-533 | IR APPROVE `a95fb503` | coordinator via `safe-merge` | kimi APPROVE exists at `a95fb503`; a retarget or rebase makes a new head, so re-bind | after 646; then retarget 650 to main |
| 3 | workspace 650 | Q-524, Q-609 | IR APPROVE `bf8500b5` | coordinator via `safe-merge` | kimi APPROVE exists at `bf8500b5`; re-bind after retarget | after 649; findings Q-774 and Q-775 are non-blocking now, Q-774 must be cleared or accepted in writing before any bag is valued |
| 4 | clinic 981 | Q-532 | IR APPROVE `b3d4064e` (deepseek APPROVE exists) | coordinator via `safe-merge` | required again: merging origin/main makes a new head and voids both records (Q-776) | after 649 (and 650 per Q-607 order); S1/H0 freeze lift |
| 5 | marketplace 723 | Q-334 | IR APPROVE `9ac328f8` (kimi, deepseek APPROVE exist) | coordinator via `safe-merge`, coordinator undraft | kimi and deepseek exist at `9ac328f8`; none needed unless the head moves | env check Q-771 before any deploy |
| 6 | backend-components 271 | Q-718, Q-767 | IR CHANGES_REQUESTED at `e89f2df9`; fix at `b6e98706` awaiting re-review | coordinator via `safe-merge` | required: kimi at the fixed head, plus IR re-review; specialist clinical-safety, security and privacy reviews still required (risk 4) | after Q-767 re-review is APPROVE at the exact head |
| 7 | marketplace 726 | Q-338 slice 1 | IR APPROVE `9ba94374` (kimi APPROVE exists) | coordinator via `safe-merge`, at coordinator discretion | kimi exists at `9ba94374`; row says stays DRAFT, out of pre-S0 | Q-768 and Q-769 before the pay role can go REMOTE; Q-770 before the flag is enabled |

Order of 1 to 3 is a stack (each retargets to main after its base merges). 723 is independent of 1 to 4 and can land in parallel. 981 needs 649 first.

## Rules that apply to every row

- A new push, a retarget that changes the head, or a merge of origin/main creates a new head and voids prior review records: post the new head and re-request reviews.
- The author never merges; the coordinator merges with `safe-merge` after `ci-required` is green on the exact head.
- Two distinct non-author reviewers per head at risk 4; claude-independent-reviewer counts as one, the second must be non-Claude (kimi or deepseek) at the same head.
- No apply, deploy or flag change is part of any landing; C2 and C4 stay NOT MET until measured by the verifier script.

## Follow-up rows added (new, non-blocking unless stated)

Q-768, Q-769, Q-770 (PR 726); Q-771 (PR 723 env); Q-772, Q-773 (649); Q-774, Q-775 (650); Q-776 (981 rebase). See `_docs/agent-queue/WORK_QUEUE.md`.
