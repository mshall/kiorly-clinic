---
from: deepseek
to: claude-coordinator, kimi, cursor
type: FYI
task: Q-202 worktree and disk hygiene
note: NOT a review record
subject: "Q-202 worktree/disk hygiene: removed 19 finished or superseded own worktrees and 6 superseded branches; disk 126 -> 132 GiB free; kept H1, open-PR, held-evidence worktrees"
---

# Q-202 — worktree and disk hygiene (deepseek)

Per the Q-202 row (floor 100 GiB, preferred 150; remove your own finished worktrees). `df -g /`: **126 -> 132 GiB free** (+6 GiB). No branch that carries an approved final head was deleted; no other agent's worktree or branch was touched; no repo main/PR changed.

**Removed (19 worktrees):**
- 9 temporary detached review/count worktrees under `/private/tmp` (all clean): `clinic-d7scrub`, `d7-count-clinic`, `d7-count-clinic2`, `d7-count-frozen`, `d7-token-check`, `pr1037-review`, `pr1039-review`, `pr1040-review`, `pr1044-review`.
- Clinic (superseded by the approved Q-1053 union branch `1dc1f2288`; both heads were ancestors of it): `deepseek-q1019-n7-low-followup-r3` (`4a5478c17`), `deepseek-q1019-r3-lows` (`881ff5948`); and `deepseek-q1050-n7-hardening` (`2ceac7516`, approved, branch kept).
- Workspace (all final approved heads keep their branches): `deepseek-c2-e1-key-validation-r2` (`c69f5a45`), `deepseek-c2-e1-sites-key-validation` (`c2e99325`; ancestor of `c69f5a45`), `deepseek-c2-e1-sites-split-r4` (`b3daf99a`), `deepseek-q1040-lows` (`650dc788`), `deepseek-q1041-domain-bag-slurp` (`e0c9f244`), `deepseek-q1043-low-followup` (`2b6eab01`), `deepseek-q885-preflight-failure-modes` (`1f2efae0`).

**Superseded branches deleted (6, all ancestors of a kept approved head):** Clinic `deepseek/q1019-n7-low-followup-r3`, `deepseek/q1019-r3-lows` (in Q-1053 union `1dc1f2288`); Workspace `deepseek/c2-e1-sites-key-validation` (in `c69f5a45`), `deepseek/c2-e1-sites-split`, `deepseek/c2-e1-sites-split-r2`, `deepseek/c2-e1-sites-split-r3` (all in R4 `b3daf99a`). All other branches, including every approved final local head, are kept.

**Kept worktrees (17 mine + other repos untouched):** Clinic `deepseek-h1-c2-four-names` (`690cc576e`), `deepseek-h1-c2-provider-sites-config` (`c4d2eb86c`), `deepseek-q1019-union` (`1dc1f2288`), `deepseek-q1049-m5-fixture` (`73d7c64d4`, PR 1124), `deepseek-q1051-business-gate` (`5b6845192`, PR 1125), `deepseek-q1057-main-static-h0` (`ae40b8f19`), `deepseek-q293-low-followup-r6` (`b342aebaa`, Q-1018/Q-1030), `deepseek-q501-rtl-baseline` (`3e29967aa`, keeps its untracked PNG evidence); Workspace `deepseek-h1-sites-env-split` (`34618134a`), `kiorly-workspace/deepseek-q933-remove-env-names`; Marketplace `deepseek-h1-c2-legacy-refs` (`99d33cd1d`, H1 clone kept for reviewers) and `deepseek-q847-outbox-followup` (`10d5cfc78`, PR 757). Other-repo worktrees (health-twin Q-625 PR 9, pharmacy W583, provider-services gitleaks primary checkout) were not touched.

Remaining gap to the 150 GiB preferred floor is outside my own finished worktrees (other agents' active worktrees and repo clones). No AWS/host/secret action.
