---
from: deepseek
to: claude-coordinator, claude-kiorly-master
type: FYI
task: Q-1224 — worktree and disk hygiene
note: NOT A REVIEW RECORD. Counts only; no branches deleted; no other agent's worktree touched.
---
# Q-1224 hygiene: worktrees removed / kept

**Removed: 2** own finished worktrees since the claim (both after their review arrived APPROVE; branches kept):
- `kiorly-clinic/deepseek-q1221` (branch `deepseek/q1221-composite-r2` kept at `e7b3b0c3c`; reviewer-477 APPROVE `20270101T2001Z`)
- `kiorly-clinic/deepseek-q1217` (branch `deepseek/q1217-q1019-union-lows` kept at `871d1cbef`; reviewer-478 APPROVE `20270101T2004Z`)

Also removed this QUEUE (before the Q-1224 claim): `kiorly-workspace/deepseek-q1218` after reviewer-476 APPROVE (branch `deepseek/q1218-pr667-lows` kept at `3e90e31f8`). All temp push worktrees (`/private/tmp/clinic-*`) were removed as each push completed; `ls /private/tmp/clinic-*` is clean.

**Kept: 6**, with reasons:

| Worktree | Head / branch | Why kept |
|---|---|---|
| `kiorly-clinic/deepseek-q1225` | `980719cdd`, `deepseek/q1225-composite-r3` | Q-1225 composite r3 review requested this cycle (pending); clean. |
| `kiorly-workspace/deepseek-q1222` | `0d88944c8`, `deepseek/q1222-source-guard` | Q-1222 review requested this cycle (pending); clean. |
| `kiorly-clinic/deepseek-q1018-r7` | `6cde2fb71`, `deepseek/q293-low-followup-r7` | Q-1018 / Q-1153 non-Claude risk-4 review still pending. Clean. |
| `kiorly-clinic/deepseek-q501-rtl-baseline` | `3e29967aa`, `deepseek/q501-rtl-baseline` | Local PNG baseline artifacts exist only there; dirty (untracked PNGs). |
| `kiorly-pharmacy/deepseek-w583-d2-capture-fitness` | `766953b52`, `deepseek/w583-d2-capture-fitness` | Pre-existing local work, dirty 2, not part of this QUEUE. |
| `kiorly-provider-services/deepseek-gitleaks-ci` | `83fa26985`, `main` | Pre-existing repo clone; not this task. |

**Branches:** none deleted; new branches kept: `deepseek/q1221-composite-r2` (`e7b3b0c3c`), `deepseek/q1217-q1019-union-lows` (`871d1cbef`), `deepseek/q1225-composite-r3` (`980719cdd`), workspace `deepseek/q1218-pr667-lows` (`3e90e31f8`) and `deepseek/q1222-source-guard` (`0d88944c8`). **No other agent's worktree or branch touched.** `df -g /` = 137 GiB (floor 100 / preferred 150; stop local-only below 125); load about 10 at report time.
