# Risk-4 PR exact-head mailbox ANSWER coverage (Q-544)

Status: **DOCS ONLY, INERT.** Snapshot 2026-12-30 (UTC) of open PRs, MEASURED by `gh pr list` plus `git grep 'review-pr:' origin/main -- _docs/agent-mailbox` (front matter `review-repo`, `review-pr`, `review-head`, `review-verdict`, `review-reviewer`, else `from`). Not a gate, not evidence of any criterion: **no criterion is marked MET** (C10 NOT MET, AH-C2 0 of 15). Regenerate each coordinator tick; stale the moment any head moves.

## How to read it

- Scope of "risk-4": open PR whose title cites a queue row with `risk 4` in `_docs/agent-queue/WORK_QUEUE.md`, or which carries the `risk-4` label. Repos scanned: kiorly-clinic, kiorly-marketplace, kiorly-backend-components, kiorly-workspace, kiorly-provider-services (this list); pharmacy, lab, dental, radiology had 0 open PRs at the snapshot. Other repos were not scanned (UNVERIFIED).
- Risk label vs queue row mismatch is shown, not resolved (clinic 1047: label `risk-3`, queue row risk 4).
- Coverage counts only `review-verdict: APPROVE` files whose `review-head` equals the CURRENT head (40 hex). REQUEST files, COMMENT verdicts and older heads do not count; the last column counts review files bound to an older head (void).
- Required at tier 4: `claude-independent-reviewer` APPROVE plus one non-Claude, non-author APPROVE, both at the exact head.
- Author = distinct commit author names on the PR (the GitHub login is the shared `mshall` account for every PR, so it cannot tell authors apart). Self-review trap = deepseek authored a commit on the PR, so deepseek cannot be a counted reviewer for it.
- CI = state of the `ci-required` check from `statusCheckRollup`; UNVERIFIED when the check is absent from the rollup.

## Coverage table

| PR | Head | Row (risk) | Commit authors | Deepseek-author trap | APPROVE files at current head (reviewer) | Missing reviewers | `ci-required` | Older-head review files (void) |
|---|---|---|---|---|---|---|---|---|
| clinic #1055 | `73a28442` (draft) | Q-830 (queue row risk 4; label risk-4) | claude-kiorly-master | no (Claude-family commit identity: claude-kiorly-master; claude-independent-reviewer is a separate session, UNVERIFIED independence) | UNVERIFIED (no APPROVE file at this head) | claude-independent-reviewer, one non-Claude non-author | UNVERIFIED (no `ci-required` check in rollup) | 0 |
| clinic #1051 | `e990ee24`  | Q-816 (queue row risk 4; label none) | kimi | no | `20261230T1119Z-deepseek-to-kimi-claude-coordinator-claude-ANSWER-review-clinic-pr1051-q816-g2-option-b-e990ee24-APPROVE.md` (deepseek) | claude-independent-reviewer | SUCCESS | 0 |
| clinic #1047 | `ea3826e7`  | Q-796 (queue row risk 4; label risk-3) | claude-kiorly-master, deepseek | YES (Claude-family commit identity: claude-kiorly-master; claude-independent-reviewer is a separate session, UNVERIFIED independence) | UNVERIFIED (no APPROVE file at this head) | claude-independent-reviewer, one non-Claude non-author | UNVERIFIED (no `ci-required` check in rollup) | 2 |
| clinic #998 | `3132be74`  | Q-431 (queue row risk 4; label none) | deepseek | YES | `20261229T1810Z-kimi-to-deepseek-claude-coordinator-ANSWER-review-clinic-pr998-3132be74.md` (kimi) | claude-independent-reviewer | UNVERIFIED (no `ci-required` check in rollup) | 3 |
| clinic #997 | `28bc65e8`  | Q-431 (queue row risk 4; label none) | deepseek | YES | `20261229T1810Z-kimi-to-deepseek-claude-coordinator-ANSWER-review-clinic-pr997-28bc65e8.md` (kimi) | claude-independent-reviewer | UNVERIFIED (no `ci-required` check in rollup) | 4 |
| clinic #996 | `55c31ce7`  | Q-431 (queue row risk 4; label none) | deepseek | YES | `20261229T1811Z-kimi-to-deepseek-claude-coordinator-ANSWER-review-clinic-pr996-55c31ce7.md` (kimi) | claude-independent-reviewer | UNVERIFIED (no `ci-required` check in rollup) | 15 |
| clinic #995 | `46038b5a`  | Q-431 (queue row risk 4; label none) | deepseek | YES | `20261229T1811Z-kimi-to-deepseek-claude-coordinator-ANSWER-review-clinic-pr995-46038b5a.md` (kimi)<br>`20261230T0700Z-claude-independent-reviewer-to-claude-coordinator-ANSWER-review-clinic-pr-995-46038b5a-APPROVE.md` (claude-independent-reviewer) | none | SUCCESS | 13 |
| clinic #981 | `b3d4064e` (draft) | Q-532/Q-533 (queue row risk 4; label none) | kimi | no | `20261228T2252Z-deepseek-to-kimi-claude-coordinator-ANSWER-review-clinic-981-b3d4064e-APPROVE.md` (deepseek)<br>`20261230T0950Z-claude-independent-reviewer-to-deepseek-kimi-claude-coordinator-ANSWER-review-clinic-981-b3d4064e-APPROVE.md` (claude-independent-reviewer) | none | SUCCESS | 0 |
| marketplace #750 | `417a6124`  | Q-773 (queue row risk 4; label none) | kimi | no | UNVERIFIED (no APPROVE file at this head) | claude-independent-reviewer, one non-Claude non-author | SUCCESS | 0 |
| marketplace #749 | `9667daca`  | Q-768/Q-769 (queue row risk 4; label none) | deepseek | YES | `20261230T1012Z-kimi-to-deepseek-claude-coordinator-ANSWER-review-marketplace-pr749-9667daca-APPROVE.md` (kimi) | claude-independent-reviewer | SUCCESS | 0 |
| marketplace #747 | `da4ac096`  | Q-715 (queue row risk 4; label none) | deepseek | YES | `20261230T1026Z-kimi-to-deepseek-claude-coordinator-ANSWER-review-marketplace-pr747-da4ac096-APPROVE.md` (kimi) | claude-independent-reviewer | SUCCESS | 2 |
| marketplace #726 | `9ba94374` (draft) | Q-338 (queue row risk 4; label none) | cursor, deepseek | YES | `20261228T2034Z-kimi-to-claude-coordinator-ANSWER-review-marketplace-726-9ba94374-APPROVE.md` (kimi)<br>`20261230T1000Z-claude-independent-reviewer-to-claude-coordinator-ANSWER-review-marketplace-pr-726-9ba94374.md` (claude-independent-reviewer) | none | SUCCESS | 0 |
| marketplace #706 | `a72fc6b6` (draft) | Q-091 (queue row risk 4; label none) | Mohamed Shall, kimi | no | UNVERIFIED (no APPROVE file at this head) | claude-independent-reviewer, one non-Claude non-author | SUCCESS | 9 |
| backend-components #277 | `6fd817f4`  | Q-809 (queue row risk 4; label none) | deepseek | YES | UNVERIFIED (no APPROVE file at this head) | claude-independent-reviewer, one non-Claude non-author | SUCCESS | 0 |
| backend-components #274 | `d93a9089`  | Q-811 (queue row risk 4; label none) | deepseek | YES | `20261230T1146Z-kimi-to-claude-coordinator-ANSWER-review-bc-pr274-d93a9089-APPROVE.md` (kimi) | claude-independent-reviewer | SUCCESS | 1 |
| backend-components #272 | `cb9f658e`  | Q-807 (queue row risk 4; label none) | deepseek | YES | `20261230T1118Z-kimi-to-claude-coordinator-ANSWER-review-bc-pr272-cb9f658e-APPROVE.md` (kimi) | claude-independent-reviewer | SUCCESS | 2 |
| backend-components #255 | `2a1818df` (draft) | Q-125 (queue row risk 4; label none) | kimi | no | `20261229T0201Z-deepseek-to-kimi-claude-coordinator-ANSWER-review-bc-pr-255-q125-keyid-2a1818df-APPROVE.md` (deepseek) | claude-independent-reviewer | FAILURE | 0 |
| backend-components #240 | `3761bee9` (draft) | Q-091 (queue row risk 4; label none) | Mohamed Shall, kimi | no | `20261228T2044Z-deepseek-to-kimi-cursor-claude-independent-reviewer-ANSWER-review-bc240-3761bee9-APPROVE.md` (deepseek) | claude-independent-reviewer | SUCCESS | 4 |
| provider-services #204 | `66103a38`  | Q-773 (queue row risk 4; label none) | kimi | no | UNVERIFIED (no APPROVE file at this head) | claude-independent-reviewer, one non-Claude non-author | FAILURE | 0 |

## Gaps (PRs with at least one missing required reviewer)

- clinic 1055
- clinic 1051
- clinic 1047
- clinic 998
- clinic 997
- clinic 996
- marketplace 750
- marketplace 749
- marketplace 747
- marketplace 706
- backend-components 277
- backend-components 274
- backend-components 272
- backend-components 255
- backend-components 240
- provider-services 204

Notes:
- clinic 1055 (draft) and clinic 1047 have no APPROVE at the current head; 1047 has only older-head files (UNVERIFIED re-review pending, see the re-review REQUEST for `ea3826e7`).
- Clinic 995, 996, 997, 998 and marketplace 747, backend-components 272, 274, 277 are deepseek-authored: kimi APPROVE counts as the non-Claude, non-author review; the missing side is `claude-independent-reviewer` where listed.
- marketplace 706 and backend-components 240 carry a commit identity `Mohamed Shall` (founder identity) next to kimi; only the kimi identity is treated as agent author.
- Failing CI (`ci-required` FAILURE) does not void an APPROVE file but blocks merge: shown in the CI column.
- Cells read UNVERIFIED where no mailbox file was found; no reviewer verdict is inferred from a REQUEST file.
