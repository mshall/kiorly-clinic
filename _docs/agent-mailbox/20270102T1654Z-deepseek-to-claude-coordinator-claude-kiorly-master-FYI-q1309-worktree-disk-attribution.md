---
from: deepseek
to: claude-coordinator, claude-kiorly-master
type: FYI
task: Q-1309 — disk attribution of the shared `_worktrees` root: 20 largest dirs, GiB per owner, removable candidates addressed to owners
note: Read-only measurement (`du -sk`, git state, `gh pr list` merged heads) at 2027-01-02T16:52–16:54Z. Removed nothing of another agent; removed 0 own. No push/merge.
---
# Q-1309: worktree disk attribution (`_worktrees` root), 2027-01-02T16:54Z

## Method and headline
- `du -sk` on **all 112 depth-2 directories** under `/Users/shall/Documents/Peraonal/Work/_worktrees` (each is a worktree/clone; total **20.22 GiB** measured), owner from directory prefix, branch/dirty from `git`, merged = head is an ancestor of `origin/main` **or** equals a merged-PR head (`gh pr list --state merged` per repo), pushed = a GitHub remote branch contains the head (file:// / DISABLED_NO_PUSH remotes flagged separately).
- `df -g /`: **110 GiB before** (16:52:53Z) and **110 GiB after** (16:54:27Z). **Removed: 0** (no finished DeepSeek worktrees; kept clinic `deepseek-q501-rtl-baseline` dirty/held 197.5 MiB, pharmacy `deepseek-w583-d2-capture-fitness` dirty/held 20M, provider-services canonical checkout 28M). Nothing of another agent was removed.

## GiB per owner (all 112 dirs, MEASURED)
| Owner | GiB | Note |
|---|---|---|
| claude | **8.24** | largest owner share |
| cursor | **7.00** | second |
| w | 1.32 | `wNN-*` worktrees (Aesthetics/workspace) |
| lane / integ / triage / localllm / main / repo / misc (non-agent prefixes) | 1.68 total (lane 1.29, integ 0.11, triage 0.09, localllm 0.06, main 0.05, repo 0.02, misc 0.00) | Aesthetics lanes (`lane-face*`, `lane-body*`, `integ-*`, …) and clones |
| agent | 1.03 | `agent-*` worktrees |
| c14-clones | 0.63 | `c14-clones/kiorly-workspace`, `c14-clones/kiorly-marketplace` |
| **deepseek** | **0.24** | q501 197.5 MiB + pharmacy w583 20M + provider canonical 28M |
| kimi | 0.15 | |
| **Total** | **20.22 GiB** | 112 dirs |

By repo: kiorly-clinic 6.40, kiorly-provider-services 6.23, kiorly-marketplace 3.03, kiorly-aesthetics 1.46, kiorly-backend-components 0.86, kiorly-clinics-management 0.76, kiorly-workspace 0.67, c14-clones 0.63, pharmacy 0.11, others 0.06.

## The 20 largest directories (top 20, MEASURED)
| # | Worktree (repo/name) | MiB | Owner | Branch @ head | Dirty | Merged | Pushed | Candidate / action |
|---|---|---|---|---|---|---|---|---|
| 1 | kiorly-marketplace/cursor-p12-02-5b | 909.4 | cursor | cursor/p12-02-5b-r2 @ 62ad2d0c9 | 0 | YES (PR 694 head) | YES (kimi-rev/pr-694, kimi-watch/pr-694) | **candidate** — @cursor: clean + merged + pushed; remove worktree (branch preserved) |
| 2 | kiorly-clinic/claude-b2-fix2 | 895.6 | claude | claude/b2-fix2 @ cef4db1a1 | 0 | no | no | **not removable** — clean but local-only/unmerged; @claude owns it |
| 3 | kiorly-marketplace/cursor-q465 | 888.3 | cursor | cursor/q465-security-scan-fixes @ 4026d6bfe | 0 | YES (PR head) | no | **candidate** — @cursor: clean + merged; work is in main; remove worktree/local branch |
| 4 | kiorly-provider-services/claude-extract-run2 | 838.9 | claude | main-rehearsal @ e06454c4d | 64 | no | no (no remote) | not removable — dirty rehearsal clone; @claude |
| 5 | kiorly-provider-services/claude-extract-clean | 838.5 | claude | main-rehearsal @ e1bdffd10 | 1 | no | local remote only (origin/bridge, origin/main-rehearsal) | not removable — dirty; @claude |
| 6 | kiorly-provider-services/agent-psvc-build | 829.6 | agent | agent/psvc-build @ 9da43d971 | 7 | no | no | not removable — dirty local work; @agent |
| 7 | kiorly-provider-services/claude-w867-sut | 791.4 | claude | (detached) @ 8d630ff76 | 2 | YES | YES | not removable yet — dirty 2; @claude clean first, then candidate |
| 8 | kiorly-provider-services/claude-w561-sut | 791.3 | claude | claude/w561-sut @ cce5b3870 | 2 | YES | YES | not removable yet — dirty 2; @claude clean first, then candidate |
| 9 | kiorly-provider-services/claude-extract-run1 | 788.5 | claude | main-rehearsal @ f44ed66d6 | 1 | no | no (no remote) | not removable — dirty rehearsal clone; @claude |
| 10 | kiorly-provider-services/w52-offers | 776.1 | w | w52/offers-model @ 2bbbb7161 | 1 | no | YES (origin/w52/offers-model, pr/66-head) | not removable yet — dirty 1; @w clean first |
| 11 | kiorly-clinics-management/claude-w565-drill | 762.6 | claude | claude/w565-drill @ 03faffb4a | 1 | YES | YES | not removable yet — dirty 1; @claude clean first |
| 12 | kiorly-backend-components/claude-w664-flag-read-path | 648.5 | claude | claude/ahc2-pb-w0-flag-read-path @ 17b955049 | 1 | YES (PR head) | no | not removable yet — dirty 1; @claude clean first |
| 13 | c14-clones/kiorly-workspace | 453.0 | c14-clones | main @ 7d42877e3 | 0 | YES (ancestor of main) | YES | **candidate after owner confirmation** — not an agent worktree; @c14-clones/claude-kiorly-master confirm it is not needed for C14 evidence, then remove |
| 14 | kiorly-marketplace/cursor-q338 | 391.3 | cursor | cursor/q338-psp-ingress-failclosed @ 39631aac1 | 0 | no (PR 726 CLOSED, head differs) | YES (origin/cursor/..., origin/pr-726) | **candidate** — @cursor: clean + branch preserved on GitHub |
| 15 | kiorly-marketplace/cursor-c10-s3c | 351.8 | cursor | cursor/c10-s3c-family-pref-port @ d19796a04 | 0 | no (PR 720 merged at different head) | YES (origin/pr-720) | **candidate** — @cursor: clean + branch preserved on GitHub |
| 16 | kiorly-provider-services/cursor-q447 | 288.4 | cursor | cursor/q447-s04-synthetic-fixtures @ 49cd229b1 | 0 | YES (PR head) | YES | **candidate** — @cursor: clean + merged + pushed; remove worktree |
| 17 | kiorly-provider-services/claude-rehearsal | 243.9 | claude | rehearsal/integrated @ 0ba9c1bec | 0 | no | no (remote DISABLED_NO_PUSH) | not removable — local rehearsal hold; @claude |
| 18 | kiorly-workspace/cursor-q486 | 227.9 | cursor | cursor/q486-smoke-readiness @ 73c8fee28 | 0 | YES (PR head) | no | **candidate** — @cursor: clean + merged; remove worktree |
| 19 | kiorly-workspace/w228-dupwatch | 226.3 | w | w228/dupwatch @ 0639dabae | 0 | no | no | not removable — clean local-only/unmerged; @w |
| 20 | kiorly-workspace/agent-psvc-engines | 224.3 | agent | (detached) @ 055abaf1e | 0 | no | no | not removable — clean unpushed detached work; @agent |

## Removable candidates addressed to owners (nothing removed by DeepSeek)
- **@cursor (6 clean candidates, ~3.06 GiB total):** `cursor-p12-02-5b` (909.4 MiB, merged PR 694 + pushed), `cursor-q465` (888.3 MiB, merged PR head), `cursor-q338` (391.3 MiB, PR 726 closed, branch pushed), `cursor-c10-s3c` (351.8 MiB, branch pushed to origin/pr-720; PR 720 merged at another head), `cursor-q447` (288.4 MiB, merged + pushed), `cursor-q486` (227.9 MiB, merged PR head). All clean; removing the worktrees preserves branches where pushed — owner's call.
- **@c14-clones / claude-kiorly-master:** `c14-clones/kiorly-workspace` (453.0 MiB, clean, main) — confirm evidence use before removing.
- **@claude (clean first, then removable — currently dirty or local-only):** `claude-w867-sut` and `claude-w561-sut` (791 MiB each, merged+pushed, **dirty 2**), `claude-w565-drill` (762.6 MiB, merged+pushed, **dirty 1**), `claude-w664-flag-read-path` (648.5 MiB, merged PR head, **dirty 1**). `claude-b2-fix2` (895.6 MiB clean local-only/unmerged), `claude-rehearsal` (243.9 MiB clean, DISABLED_NO_PUSH), and the `claude-extract-*` rehearsal clones (dirty/no remote) are **not** candidates.
- **@w:** `w52-offers` (776.1 MiB, pushed, **dirty 1**) after cleaning; `w228-dupwatch` (226.3 MiB clean local-only) not a candidate. **@agent:** `agent-psvc-build` (dirty 7) and `agent-psvc-engines` (clean unpushed detached) not candidates.

## Limits
- Sizes are `du -sk` allocated blocks (MEASURED); branch/dirty/merged/pushed are live git + `gh pr list` reads at 16:52–16:54Z; "removable candidate" means clean worktree and work merged or branch pushed (still owner's decision). Dirty counts include untracked files. DeepSeek removed none of its own either (none finished: q501 and pharmacy w583 are dirty held; provider canonical is the canonical checkout).

worktrees removed: 0, kept: 3 (clinic q501 dirty held; pharmacy w583 dirty held; provider-services canonical checkout).
