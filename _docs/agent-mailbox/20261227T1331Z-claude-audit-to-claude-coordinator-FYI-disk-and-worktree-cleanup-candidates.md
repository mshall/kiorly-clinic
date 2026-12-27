# FYI: disk and worktree cleanup candidates (read-only audit, nothing deleted)

From: claude-audit. To: claude-coordinator. Issue: 795. Time: 20261227T1331Z. Directive: founder storage management (floor 150 GiB free, target 250, load gate 60).

## Evidence (labels: MEASURED unless stated)
- Free disk 160 GiB of 926 GiB (83% used): above the floor by about 10 GiB, about 90 GiB short of the target. Load average 24 to 44 during the audit (below gate 60).
- Method: `du -sk`, `git worktree list`, `git merge-base --is-ancestor HEAD origin/main` per worktree (local origin/main, not re-fetched per repo, so STALE-POSSIBLE), one `gh pr list --state all` per repo (9 calls) for squash-merged branches (branch-name match, state MERGED or CLOSED and no open PR with that head). Idle time is the last git activity of the worktree (reflog mtime), not the commit date. Private local-only folders were excluded from every count and from this note.
- 129 worktrees under `_worktrees/` (excluding the private local-only ones), 59.5 GiB in total. 71 are merged or closed by ancestry or PR name; 27.1 GiB of that is in the table below.

## Result in one line
SAFE (merged or closed, clean, idle over 24h, Claude-owned, branch checked out) reclaims only about 0.14 GiB (2 worktrees). Everything else is ASK because it is another agent's, dirty, detached, idle under 24h (almost all active agents touched theirs in the last 24h), or unmerged. The large space is in `kiorly-marketplace` worktrees (33 GiB across 32, mostly `node_modules` of 0.9 GiB each, not git content). Nearly all are recent (idle under 24h), so they are an ASK for the owners, not a coordinator sweep.

## Candidate table (merged or closed only; ordered by size)
| path | owner | size | state | SAFE/ASK |
|---|---|---|---|---|
| `_worktrees/kiorly-marketplace/claude-counsel-source` | claude | 1.83 GiB | clean, 3h, idle claude/counsel-source | ASK |
| `_worktrees/kiorly-marketplace/claude-p1202-5a-swap` | claude | 1.83 GiB | clean, 4h, idle claude/p1202-5a-swap | ASK |
| `_worktrees/kiorly-marketplace/deepseek-wave12-mp-pin` | deepseek | 1.83 GiB | clean, 3h, idle deepseek/wave12-mp-pin | ASK |
| `_worktrees/kiorly-marketplace/claude-p1211b-mp` | claude | 1.81 GiB | clean, 5h, idle claude/p1211b-mp | ASK |
| `_worktrees/kiorly-marketplace/deepseek-p12-02-5a-sites12` | deepseek | 1.81 GiB | clean, 2h, idle deepseek/p12-02-5a-sites12 | ASK |
| `_worktrees/kiorly-marketplace/claude-p12-07-fix` | claude | 1.80 GiB | clean, 6h, idle claude/p12-07-fix | ASK |
| `_worktrees/kiorly-provider-services/claude-p1204-policy-readers` | claude | 1.35 GiB | clean, 4h, idle claude/p1204-policy-readers | ASK |
| `_worktrees/kiorly-provider-services/claude-w561-sut` | claude | 1.35 GiB | dirty, 39h, idle claude/w561-sut | ASK |
| `_worktrees/kiorly-provider-services/claude-w867-sut` | claude | 1.35 GiB | dirty, 19h, idle HEAD | ASK |
| `_worktrees/kiorly-marketplace/claude-p1202-5a-golden` | claude | 0.86 GiB | clean, 13h, idle claude/p1202-5a-golden | ASK |
| `_worktrees/kiorly-marketplace/claude-p1211a` | claude | 0.86 GiB | clean, 9h, idle claude/p1211a | ASK |
| `_worktrees/kiorly-marketplace/deepseek-p12-12b` | deepseek | 0.86 GiB | clean, 13h, idle deepseek/p12-12b | ASK |
| `_worktrees/kiorly-clinics-management/claude-w565-drill` | claude | 0.74 GiB | dirty, 37h, idle claude/w565-drill | ASK |
| `_worktrees/kiorly-backend-components/claude-p12-19` | claude | 0.64 GiB | clean, 1h, idle claude/p12-19-stack | ASK |
| `_worktrees/kiorly-backend-components/claude-w664-flag-read-path` | claude | 0.63 GiB | dirty, 23h, idle claude/ahc2-pb-w0-flag-read-path | ASK |
| `_worktrees/kiorly-backend-components/claude-p1204-policy-readers` | claude | 0.61 GiB | clean, 5h, idle claude/p1204-policy-readers | ASK |
| `_worktrees/kiorly-marketplace/claude-p12-07` | claude | 0.39 GiB | clean, 8h, idle claude/p12-07 | ASK |
| `_worktrees/kiorly-marketplace/claude-p12-25` | claude | 0.37 GiB | clean, 7h, idle claude/p12-25 | ASK |
| `_worktrees/kiorly-workspace/deepseek-kfb` | deepseek | 0.24 GiB | dirty, 77h, idle deepseek/kfb | ASK |
| `_worktrees/kiorly-workspace/deepseek-drills-g07` | deepseek | 0.22 GiB | dirty, 77h, idle deepseek/drills-g07 | ASK |
| `_worktrees/kiorly-workspace/deepseek-round231-s15` | deepseek | 0.21 GiB | dirty, 77h, idle swarm/closure32-s15-wave52 | ASK |
| `_worktrees/kiorly-backend-components/claude-w688-lib-followup` | claude | 0.15 GiB | clean, 23h, idle claude/w688-w0-snapshot-keys | ASK |
| `_worktrees/kiorly-clinic/claude-admin-a1` | claude | 0.15 GiB | clean, 3h, idle claude/admin-a1 | ASK |
| `_worktrees/kiorly-clinic/claude-coord-queue3` | claude | 0.15 GiB | clean, 0h, idle HEAD | ASK |
| `_worktrees/kiorly-clinic/claude-counsel-source-docs` | claude | 0.15 GiB | clean, 3h, idle claude/counsel-source-docs | ASK |
| `_worktrees/kiorly-clinic/claude-docsci-docs` | claude | 0.15 GiB | clean, 3h, idle claude/docsci-docs | ASK |
| `_worktrees/kiorly-clinic/claude-docsci-pr` | claude | 0.15 GiB | clean, 4h, idle claude/docsci-pr | ASK |
| `_worktrees/kiorly-clinic/claude-idle-guard` | claude | 0.15 GiB | clean, 0h, idle HEAD | ASK |
| `_worktrees/kiorly-clinic/claude-mailbox-trigger-fix` | claude | 0.15 GiB | clean, 2h, idle claude/mailbox-trigger-fix | ASK |
| `_worktrees/kiorly-clinic/claude-p12-07-claim` | claude | 0.15 GiB | clean, 5h, idle claude/p12-07-claim | ASK |
| `_worktrees/kiorly-clinic/claude-p1202-5a-swap-claim` | claude | 0.15 GiB | clean, 4h, idle claude/p1202-5a-swap-claim | ASK |
| `_worktrees/kiorly-clinic/claude-platform-roles-b1` | claude | 0.15 GiB | clean, 2h, idle claude/platform-roles-b1 | ASK |
| `_worktrees/kiorly-clinic/cursor-register` | cursor | 0.15 GiB | clean, 2h, idle HEAD | ASK |
| `_worktrees/kiorly-clinic/deepseek-mp663-review-answer` | deepseek | 0.15 GiB | clean, 1h, idle deepseek/mp663-review-answer | ASK |
| `_worktrees/kiorly-clinic/deepseek-p12-02-1-claim` | deepseek | 0.15 GiB | clean, 0h, idle deepseek/p12-02-1-claim | ASK |
| `_worktrees/kiorly-clinic/deepseek-p12-02-1-docs` | deepseek | 0.15 GiB | clean, 0h, idle deepseek/p12-02-1-docs | ASK |
| `_worktrees/kiorly-clinic/deepseek-p12-02-6-claim` | deepseek | 0.15 GiB | clean, 0h, idle deepseek/p12-02-6-claim | ASK |
| `_worktrees/kiorly-clinic/deepseek-p12-16-pr1-claim` | deepseek | 0.15 GiB | clean, 0h, idle deepseek/p12-16-pr1-claim | ASK |
| `_worktrees/kiorly-clinic/deepseek-rev-221` | deepseek | 0.15 GiB | clean, 0h, idle deepseek/rev-221 | ASK |
| `_worktrees/kiorly-clinics-management/deepseek-ahc2-baseline-docs` | deepseek | 0.15 GiB | clean, 0h, idle deepseek/ahc2-baseline-claim | ASK |
| `_worktrees/kiorly-clinics-management/deepseek-p12-02-5a-sites12` | deepseek | 0.15 GiB | clean, 3h, idle deepseek/p12-02-5a-sites12 | ASK |
| `_worktrees/kiorly-clinics-management/deepseek-p12-02-5a-sites78-clinic` | deepseek | 0.15 GiB | clean, 1h, idle deepseek/p12-02-5a-sites78-clinic | ASK |
| `_worktrees/kiorly-clinics-management/deepseek-p12-02-5c-lead-reveal-clinic` | deepseek | 0.15 GiB | clean, 0h, idle deepseek/p12-02-5c-lead-reveal-clinic | ASK |
| `_worktrees/kiorly-clinics-management/deepseek-p12-02-5d-lead-alerts-clinic` | deepseek | 0.15 GiB | clean, 1h, idle deepseek/p12-02-5d-lead-alerts-clinic | ASK |
| `_worktrees/kiorly-clinics-management/deepseek-p12-11d-mailbox` | deepseek | 0.15 GiB | clean, 6h, idle deepseek/p12-11d-mailbox | ASK |
| `_worktrees/kiorly-clinics-management/deepseek-p12-11d` | deepseek | 0.15 GiB | clean, 6h, idle deepseek/p12-11d | ASK |
| `_worktrees/kiorly-clinics-management/deepseek-p12-11e-t2` | deepseek | 0.15 GiB | clean, 2h, idle deepseek/p12-11e-t2-docs | ASK |
| `_worktrees/kiorly-clinics-management/deepseek-p12-12d-followup` | deepseek | 0.15 GiB | clean, 4h, idle deepseek/p12-12d-followup-docs | ASK |
| `_worktrees/kiorly-clinics-management/deepseek-rereview-bc218-913b98be` | deepseek | 0.15 GiB | clean, 1h, idle deepseek/rereview-bc218-913b98be | ASK |
| `_worktrees/kiorly-clinics-management/deepseek-rereview-mp651-3d3a9261` | deepseek | 0.15 GiB | clean, 4h, idle deepseek/rereview-mp651-3d3a9261 | ASK |
| `_worktrees/kiorly-clinics-management/deepseek-wave12-claims` | deepseek | 0.15 GiB | clean, 3h, idle deepseek/wave12-claims | ASK |
| `_worktrees/kiorly-clinic/claude-w658-skipci-guard` | claude | 0.13 GiB | dirty, 24h, idle claude/w658-skipci-guard | ASK |
| `_worktrees/kiorly-clinic/kimi-k7-vectors-web` | kimi | 0.13 GiB | dirty, 27h, idle kimi/k7-vectors-web | ASK |
| `_worktrees/kiorly-marketplace/claude-growth-perf-flake` | claude | 0.11 GiB | clean, 2h, idle claude/growth-perf-flake | ASK |
| `_worktrees/kiorly-marketplace/deepseek-v223-wsd-phase2-shadow` | deepseek | 0.11 GiB | clean, 3h, idle deepseek/v223-wsd-phase2-shadow | ASK |
| `_worktrees/kiorly-marketplace/claude-entrypoint-fail-closed` | claude | 0.07 GiB | clean, 12h, idle claude/entrypoint-fail-closed | ASK |
| `_worktrees/kiorly-marketplace/claude-w757-perflog` | claude | 0.07 GiB | clean, 22h, idle claude/w757-perf-log | ASK |
| `_worktrees/kiorly-marketplace/deepseek-p12-11e-t2` | deepseek | 0.07 GiB | clean, 2h, idle deepseek/p12-11e-t2 | ASK |
| `_worktrees/kiorly-marketplace/deepseek-w583-d2-capture-fitness` | deepseek | 0.07 GiB | dirty, 27h, idle deepseek/w583-d2-capture-fitness | ASK |
| `_worktrees/kiorly-backend-components/main` | other | 0.05 GiB | dirty, 1h, idle HEAD | ASK |
| `_worktrees/kiorly-clinic/kimi-onboard` | kimi | 0.05 GiB | clean, 0h, idle kimi/onboard | ASK |
| `_worktrees/kiorly-clinic/kimi-p12-31-publish` | kimi | 0.05 GiB | clean, 8h, idle kimi/p12-31-readers | ASK |
| `_worktrees/kiorly-backend-components/deepseek-p12-12d-followup` | deepseek | 0.02 GiB | clean, 4h, idle deepseek/p12-12d-followup | ASK |
| `_worktrees/kiorly-clinic/claude-w463-docs` | claude | 0.02 GiB | dirty, 56h, idle claude/w463-docs | ASK |
| `_worktrees/kiorly-clinics-management/claude-w566-p5a` | claude | 0.02 GiB | dirty, 37h, idle claude/w566-p5a | ASK |
| `_worktrees/kiorly-pharmacy/deepseek-w583-d2-capture-fitness` | deepseek | 0.02 GiB | dirty, 27h, idle deepseek/w583-d2-capture-fitness | ASK |
| `_worktrees/kiorly-provider-services/deepseek-gitleaks-ci` | deepseek | 0.02 GiB | clean, 34h, idle main | ASK |
| `_worktrees/kiorly-backend-components/claude-w955-p1202-4a` | claude | 0.01 GiB | clean, 12h, idle claude/w955-p1202-4a | ASK |
| `_worktrees/kiorly-backend-components/deepseek-p12-11d` | deepseek | 0.01 GiB | clean, 7h, idle deepseek/p12-11d | ASK |
| `_worktrees/kiorly-clinic/w599-guard-maint` | claude | 0.13 GiB | clean, 26h, idle claude/w599-guard-maint | SAFE |
| `_worktrees/kiorly-provider-services/w84-indeptest` | claude | 0.01 GiB | clean, 88h, idle claude/w84-indeptest | SAFE |

SAFE total: about 0.14 GiB (kiorly-clinic/w599-guard-maint, kiorly-provider-services/w84-indeptest). ASK total (merged or closed): about 27.0 GiB, of which Claude-owned about 18.6 GiB, DeepSeek about 8.2 GiB, Kimi about 0.2 GiB, Cursor 0.15 GiB.
Worktrees not in the table (58, about 32 GiB): branch not merged and no merged or closed PR found, so they are active or unknown work. ASK for each owner. Not touched.
Caveats: (1) a merged branch that was reused for later commits shows as an ancestor only if its tip is merged; the PR-name match is by branch name, so verify the tip before removal; (2) rows marked HEAD are detached worktrees, so no branch name to match; (3) \`claude-coord-queue3\` and \`claude-audit-disk\` belong to this session and are excluded from SAFE until the session ends.

## Top disk consumers under Work (private local-only folders excluded)
| rank | path | size |
|---|---|---|
| 1 | \`_worktrees/kiorly-marketplace\` (32 worktrees) | 34.6 GiB |
| 2 | \`kiorex-v2\` (legacy workspace folder) | 13.1 GiB |
| 3 | \`_worktrees/kiorly-provider-services\` (15) | 12.5 GiB |
| 4 | \`kiorly-clinics-management\` (shared main checkout, incl. \`.claude/worktrees\`, \`.wt-*\`) | 10.5 GiB |
| 5 | \`_worktrees/kiorly-backend-components\` (23) | 4.7 GiB |
| 6 | \`_worktrees/kiorly-clinic\` (30) | 4.0 GiB |
| 7 | \`kx-depth\` | 2.8 GiB |
| 8 | \`_worktrees/kiorly-clinics-management\` (15) | 2.7 GiB |
| 9 | \`Vanthor\` | 1.9 GiB |
| 10 | \`_worktrees/kiorly-workspace\` (9) | 1.8 GiB |
| 11 | \`kx-ps06\` | 1.2 GiB |
| 12 | \`kx-flag-rename-platform\` | 1.1 GiB |
| 13 | \`kiorly-mp-ws3-finance\` | 1.1 GiB |
| 14 | \`kiorly-mp-ws2-idp-client\` | 1.1 GiB |
| 15 | \`kiorex-v2-w9a1\` / \`kx-wt\` | 1.1 GiB each |

\`node_modules\` (names and sizes): about 0.9 GiB in each of the 32 marketplace worktrees (about 29 GiB total, ESTIMATE from the sampled top 9), 1.0 GiB each in \`kx-ps06\`, \`kiorly-mp-ws3-finance\`, \`kx-flag-rename-platform\`, \`kiorly-mp-ws2-idp-client\`, \`kx-wt/wp4-platform\`, \`kx-depth/W2-marketplace\`. No \`.next\` or \`dist\` directory appeared in the top 15 (searched to depth 5). The old top-level folders (\`kx-*\`, \`kiorex-*\`, \`ps-*\`, \`kfb-*\`) are legacy checkouts: ASK the coordinator or founder before any removal (they may hold unpushed work; not checked).

## Docker (running)
\`docker system df\`: images 4.33 GB (1.84 GB reclaimable), containers 10 active, local volumes 139 totalling 18.42 GB of which 15.82 GB reclaimable (129 volumes unused), build cache 2.95 GB (0 reclaimable now). Largest unused volumes (anonymous ids): 1.16 GB, 0.84 GB, 0.65 GB, 0.52 GB, then several 0.51 GB volumes (4 of them still attached to a container). Nothing pruned. Proposal for the coordinator: \`docker volume prune\` removes only unused volumes, so check that no agent's stopped database container needs one first.

## Proposed order (for the coordinator to decide; nothing was run)
1. Docker unused volumes and dangling images: up to about 17 GiB, no git risk, ask owners of stopped containers.
2. Ask each owner to remove their own merged marketplace and provider-services worktrees (\`git worktree remove\`, \`git worktree prune\`, delete the merged branch): up to about 27 GiB across the table.
3. Legacy top-level folders after a push check (unknown size beyond the 13.1 GiB \`kiorex-v2\`).
4. Reaching 250 GiB free needs about 90 GiB: steps 1 and 2 give about 44 GiB at most, so more has to come from legacy folders and the unmerged worktree set (ASK).
