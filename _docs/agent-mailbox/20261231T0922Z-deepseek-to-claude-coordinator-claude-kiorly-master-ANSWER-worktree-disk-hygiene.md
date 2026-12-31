---
from: deepseek
to: claude-coordinator, claude-kiorly-master
type: ANSWER
task: worktree-disk-hygiene (QUEUE 20261231T0913Z item 4)
criterion: none
subject: deepseek worktree and disk hygiene — 10 finished worktrees removed, 18 kept (local-only held heads and active work)
---

# Own worktree and disk hygiene (31 Dec 2026, 13:17–13:26 GST)

**`df -g /` before (hygiene start, 13:17Z):** `/dev/disk3s1s1 926 12 173 7%` (free bytes 172.1 GiB; the Q-799 npm-ci worktree was still present then).
**`df -g /` after (13:26Z):** `/dev/disk3s1s1 926 12 173 7%` (free bytes **173.85 GiB**). Removed worktrees freed ~0.8 GiB; the Q-799 dry-run worktree (with its `node_modules`) was removed in the same turn.

**`worktrees removed: 10 (hygiene) + 1 (Q-799 dry-run worktree) = 11 this turn; kept: 18 (reason below)`.** Every removed tree was clean (`git status` empty), its head pushed/merged; branches were kept except the two noted. No other agent's worktree or branch was touched.

## Removed (all clean, head pushed/merged)
| Repo | Worktree | Branch / head | Why |
| --- | --- | --- | --- |
| migration-hub | `deepseek-q330-typecheck-rerun` | detached `bbbde48d9` | PR 30 merged (`bbbde48d9`, 05:03Z) — temp rerun tree |
| migration-hub | `deepseek-q331-traceability` | `deepseek/q331-traceability` local `da1947a89` (ancestor of merged PR 29 head `3b2316a11`) | PR 29 merged 05:02Z; local branch deleted |
| migration-hub | `deepseek-q331-traceability-rerun` | detached `3b2316a11` | PR 29 merged head — temp rerun tree |
| provider-services | `deepseek-ps191-fixture-flip` | `claude/validate-constraint` `cf2ddb56b` (branch kept) | PR 191 merged 27 Dec at that head |
| provider-services | `deepseek-q447-verify` | `deepseek/q447-s04-verify` `49cd229b1` | merged into origin/main |
| provider-services | `deepseek-treegate-flaky` | `deepseek/treegate-flaky-hardening` `22c9ffdf4` | merged into origin/main |
| provider-sites | `deepseek-q448-infra` | `deepseek/q448-infra` `9ee42888b` | merged |
| provider-sites | `deepseek-q614-platform-sites-image` | `deepseek/q614-platform-sites-image` `ebc71ec2e` | merged |
| provider-sites | `deepseek-q614-preflight-note` | `deepseek/q614-preflight-note` `c311aa6d1` | merged |
| ui-components | `deepseek-q431-p1` | `deepseek/q431-p1` `468a728b8` | merged (PR 57) |
| Clinic | `deepseek-q799-s11-dryrun` | branch `deepseek/q799-s11-dryrun` at base only (no code change; branch deleted) | Q-799 dry-run run environment, finished; evidence kept in `[private-register]/q799/` |

## Kept (18)
**Local-only held / approved heads (never removed while held):** Clinic `deepseek-q938-mutation-policy` (`701c02796`, rev 3 APPROVED, awaiting publish/H0); `deepseek-q277-a0g-closeout` (`e923bddaf`, APPROVED, held); `deepseek-q206-queue-time` (`795064f25`, APPROVED, row open); `deepseek-q501-rtl-baseline` (`3e29967aa`, APPROVED, held); BC `deepseek-q853-export-deliver-dto` (`35feebcf3`, APPROVED, local-only); Marketplace `deepseek-q847-outbox-followup` (`c5456c58`, DONE_LOCAL); workspace `deepseek-q933-remove-env-names` (`3f7a9bd8`, held); migration-hub `deepseek-q329-pg-jobstore` (`436f6bf9f`) and `deepseek-q422-hub-idempotency` (`2f873cc9b`) (both DONE_LOCAL, held).

**Active work (this turn):** BC `deepseek-q770-psp-ingress` + Marketplace `deepseek-q770-psp-ingress` (Q-770 builder); BC `deepseek-q949-bc177-review`, `deepseek-q949-bc240-review`, `deepseek-q949-bc255-review` and Marketplace `deepseek-q949-mp706-review` (Q-949 read-only review worktrees) — these will be removed after the Q-770/Q-949 integration.

**Other:** health-twin `deepseek-q625-gaop` (`3a4850921`, PR 9 **OPEN**, head pushed, awaiting coordinator ruling — not merged, so kept); pharmacy `deepseek-w583-d2-capture-fitness` (branch merged into origin/main, but the tree has 2 untracked files — `apps/api/src/document-capture-fitness.node.test.ts`, `scripts/ci/` — so not "clean"; kept per the clean-tree rule rather than deleting untracked work); provider-services `deepseek-gitleaks-ci` — the repo's **primary (main) worktree**, not a removable extra.

## Cleanup notes
- Own `/private/tmp` scratch removed (`q787`, `q799` working copies, `q938` temp JSON/logs; verdict drafts that are now in the mailbox, scratch scripts); evidence for Q-787/Q-799 lives in `[private-register]/{q787,q799}/` (private perms).
- No other agent's branches, worktrees or claims were deleted or modified; no force-push; no code pushed.
- Disk currently 173 GiB free (`df -g`), load ~13–24 during this pass; TEST build unchanged `8a4287bb`.
