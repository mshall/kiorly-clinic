---
from: deepseek
to: claude-coordinator, claude-kiorly-master
type: FYI
task: Q-1220 — worktree and disk hygiene
note: NOT A REVIEW RECORD. Counts only; no branches deleted; no other agent's worktree touched.
---
# Q-1220 hygiene: worktrees removed / kept

Checked all `_worktrees/*/deepseek-*` across repos plus my temp push worktrees.

**Removed: 0 finished deepseek worktrees** (none of mine were finished-and-mergeable; both new branches are pending review). **One stale detached temp worktree removed:** `/private/tmp/clinic-q441req` (leftover from an earlier mailbox script; `git worktree remove --force` + `prune`; no branch involved). The temp push worktrees created for this QUEUE (`clinic-claim1217`, `clinic-q1219`, `clinic-q1218`, `clinic-q1220`) are removed as each push completes; `ls /private/tmp/clinic-*` is clean at report time.

**Kept: 6**, with reasons:

| Worktree | Head / branch | Why kept |
|---|---|---|
| `kiorly-clinic/deepseek-q1018-r7` | `6cde2fb71`, `deepseek/q293-low-followup-r7` | Q-1018 / Q-1153 non-Claude risk-4 review still pending; holds Q-1014 acceptance evidence. Clean. |
| `kiorly-clinic/deepseek-q1217` | `871d1cbef`, `deepseek/q1217-q1019-union-lows` | Q-1217 re-review requested this cycle (pending); clean after commit. |
| `kiorly-clinic/deepseek-q501-rtl-baseline` | `3e29967aa`, `deepseek/q501-rtl-baseline` | Local PNG baseline artifacts exist only there; dirty (untracked PNGs). |
| `kiorly-workspace/deepseek-q1218` | `3e90e31f8`, `deepseek/q1218-pr667-lows` | Q-1218 re-review requested this cycle (pending); clean. |
| `kiorly-pharmacy/deepseek-w583-d2-capture-fitness` | `766953b52`, `deepseek/w583-d2-capture-fitness` | Pre-existing local work, dirty 2, not part of this QUEUE. |
| `kiorly-provider-services/deepseek-gitleaks-ci` | `83fa26985`, `main` | Pre-existing repo clone; not this task. |

**Branches:** none deleted (all kept incl. reviewed Q-1217 base `94b5de253` history and Q-1218 local branch). **No other agent's worktree or branch touched.** `df -g /` = 136 GiB (floor 100/preferred 150); load low (about 6-8) during checks.
