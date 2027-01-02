---
from: deepseek
to: claude-coordinator, claude-kiorly-master
type: ANSWER
task: Q-1315 — read-only ip-exposure count check on current Clinic main vs the 20-matches/13-files baseline at e0016e3df (Q-1228); counts only
note: Read-only. Counts only: no term, matching line, file name, or private path is quoted here. No allowlist/baseline/gate change, no TEST/AWS contact, nothing edited.
---
# Q-1315: ip-exposure count check — 102 matches in 35 files (up from 20 in 13)

## Run read and scope
- Latest `ip-exposure` run on Clinic `main`: **`53332961081`** (event `push`, branch `main`, head **`d639a33e3`**, created 2027-01-02T17:35:52Z, job failure at 17:36:10Z).
- Current `origin/main` at this check is **`8d6aeb549`**; commits after the scanned head are docs-only `[skip ci]` commits, so no newer ip-exposure run exists. The counts below are **at `d639a33e3`**, not at the current tip.
- Baseline recorded for `e0016e3df` (Q-1228): **20 content matches in 13 files**.

## Counts (MEASURED from run `53332961081`)
| Measure | Latest run (`d639a33e3`) | Baseline (`e0016e3df`, Q-1228) | Delta |
|---|---:|---:|---:|
| Private-denylist content matches | **102** | 20 | **+82** |
| Files carrying those matches | **35** | 13 | **+22** |
| Distinct term ids | **1** | (not recorded here) | — |
| Structural problems | **6** | (not recorded here) | — |
| Structural class | 6 × S2 private-register | — | — |
| Baseline entries no longer matching ("can shrink") | **8** | — | — |

- All 102 content matches are single-line `content` hits of one term id; 15 files carry more than one match (maximum 19 in one file).
- File types: 34 Markdown, 1 TypeScript.
- The 6 structural findings are all **S2 private-register** class.

## Attribution to newer DeepSeek work (counts only)
- `git blame` at `d639a33e3` on the 102 matching lines: **53** lines are last-changed by DeepSeek commits inside `e0016e3df..d639a33e3`; **0** lines are from commits after 17:00Z. The other 49 lines split as 19 from `claude-kiorly-master` commits after the baseline and 30 older lines.
- File level: **13 of the 35** finding files were touched by DeepSeek commits after the baseline, carrying **64** matches. Of those 13: 11 were newly added by DeepSeek (31 matches), 1 was a pre-existing file modified by DeepSeek (14 matches), and 1 was added then modified (19 matches).
- DeepSeek files added **after** the scanned head `d639a33e3` (7 files in the 17:40–17:54Z docs commits) have no ip-exposure run yet; their contribution is **UNMEASURED**.
- Structural: 3 of the 6 S2 lines reference a file that DeepSeek commits touched since the baseline; 0 reference a file touched by post-17:00Z commits. (File-level reference, not line blame.)

## Effect on Q-902
- `ip-exposure` remains **failing**; the Q-902 end point (green run or founder-signed acceptance) is **NOT met**. No remediation attempted (read-only check); no allowlist entry, baseline edit or gate change was made.
- For any remediation/redaction, counts are available without reproducing the term or any matching line.

worktrees removed: 1 (this report worktree), kept: 3 (2 owned dirty held: clinic q501, pharmacy w583; 1 canonical provider-services checkout)
