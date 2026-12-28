# Stale branches and claims sweep (Q-224), 2026-12-28

Status: LIST ONLY. Nothing was deleted, closed or edited on any repo. Evidence labels: MEASURED via `gh api graphql` and `gh pr list` (read-only), CODE-READ for the claims table. Generated 2026-12-28T06:53Z against Clinic main `78aceb1ee`.

## Scope and method
- Repos: `mshall/kiorly-clinic`, `mshall/kiorly-marketplace`, `mshall/kiorly-backend-components`. Prefixes: `cursor/`, `deepseek/`, `kimi/`, `claude/`.
- Listed: last commit older than 24 h and no OPEN PR. Total prefixed remote branches: 263; listed: 136.
- "Ancestor of main" is exact (compare against main). Squash merges are matched by the merged PR head equal to the branch tip.
- Claims column: row numbers of the section 0b table (order of the table, 1 = first row) that mention the branch name; "(OPEN)" means the row status does not start with DONE, MERGED, CLOSED, ABANDONED, RELEASED or similar.
- Counts: DELETE-CANDIDATE 87, HOLD 2, ASK OWNER 27, KEEP 20. Candidates still need the owner's confirmation; no one deletes before that.

## Counts by repo and owner
| repo | cursor | deepseek | kimi | claude | total |
|---|---|---|---|---|---|
| Clinic | 1 | 19 | 1 | 58 | 79 |
| Marketplace | 9 | 2 | 0 | 6 | 17 |
| backend-components | 0 | 6 | 0 | 34 | 40 |

## Table (branch, owner, age, PR state, claims row, recommendation)
Age is time since the last commit.

| repo | branch | owner | last commit | age | PR state | claims row | recommendation |
|---|---|---|---|---|---|---|---|
| backend-components | `claude/w439-backport-0-14-1` | claude | 2026-12-25T03:41Z | 3d | none | 211 (closed) | ASK OWNER: no PR, 1 commit(s) not in main |
| backend-components | `claude/w478-backport-0-14-2` | claude | 2026-12-25T05:27Z | 3d | none | none | ASK OWNER: PR closed unmerged, branch may hold unmerged work |
| backend-components | `claude/w433-backport-0-15-1` | claude | 2026-12-25T07:20Z | 3d | none | none | ASK OWNER: no PR, 2 commit(s) not in main |
| backend-components | `claude/w473-pay-followups-backport-3` | claude | 2026-12-25T08:16Z | 2d | none | 212 (closed) | ASK OWNER: no PR, 4 commit(s) not in main |
| backend-components | `claude/w469-backport-0-17-2` | claude | 2026-12-25T09:59Z | 2d | none | none | ASK OWNER: no PR, 1 commit(s) not in main |
| backend-components | `claude/w526-backport-0-17-3` | claude | 2026-12-25T10:08Z | 2d | none | none | ASK OWNER: no PR, 2 commit(s) not in main |
| backend-components | `claude/w528-backport-0-17-4` | claude | 2026-12-25T10:50Z | 2d | none | 186 (closed) | ASK OWNER: no PR, 3 commit(s) not in main |
| backend-components | `claude/ahc2-pb-w0-flag-read-path` | claude | 2026-12-26T13:42Z | 41h | none | none | DELETE-CANDIDATE: PR #182 merged at the branch head (squash) |
| backend-components | `claude/w688-w0-lib-followup` | claude | 2026-12-26T14:20Z | 41h | none | 107 (closed) | DELETE-CANDIDATE: PR #184 merged at the branch head (squash) |
| backend-components | `claude/c10-consent-port-contract` | claude | 2026-12-26T14:52Z | 40h | none | none | DELETE-CANDIDATE: PR #183 merged at the branch head (squash) |
| backend-components | `claude/w688-w0-snapshot-keys` | claude | 2026-12-26T15:07Z | 40h | none | 107 (closed) | DELETE-CANDIDATE: PR #185 merged at the branch head (squash) |
| backend-components | `claude/w750-consent-nits` | claude | 2026-12-26T15:24Z | 39h | none | none | DELETE-CANDIDATE: PR #187 merged at the branch head (squash) |
| backend-components | `claude/w716-profile-exclusion` | claude | 2026-12-26T15:54Z | 39h | none | 108 (closed) | DELETE-CANDIDATE: PR #186 merged at the branch head (squash) |
| backend-components | `claude/w779-minor-units` | claude | 2026-12-26T16:14Z | 39h | none | 89 (OPEN) | KEEP: claims row still open; owner updates the row first |
| backend-components | `claude/w776-p12-09` | claude | 2026-12-26T16:26Z | 38h | none | 91 (closed) | DELETE-CANDIDATE: PR #189 merged at the branch head (squash) |
| backend-components | `claude/w771-comms-owner-port` | claude | 2026-12-26T16:54Z | 38h | none | 99 (closed) | DELETE-CANDIDATE: PR #190 merged at the branch head (squash) |
| backend-components | `claude/w854-p1222` | claude | 2026-12-26T17:22Z | 38h | none | none | DELETE-CANDIDATE: PR #191 merged at the branch head (squash) |
| backend-components | `claude/w860-pr2` | claude | 2026-12-26T17:37Z | 37h | none | none | DELETE-CANDIDATE: PR #192 merged at the branch head (squash) |
| backend-components | `claude/w877-builder` | claude | 2026-12-26T18:17Z | 37h | none | 694 (closed) | DELETE-CANDIDATE: PR #193 merged at the branch head (squash) |
| backend-components | `claude/w909-corr-flake` | claude | 2026-12-26T18:59Z | 36h | none | none | DELETE-CANDIDATE: PR #194 merged at the branch head (squash) |
| backend-components | `claude/w915-replica-export` | claude | 2026-12-26T19:08Z | 36h | none | none | DELETE-CANDIDATE: PR #195 merged at the branch head (squash) |
| backend-components | `claude/w925-c-a-0460` | claude | 2026-12-26T19:31Z | 35h | none | none | DELETE-CANDIDATE: ancestor of main |
| backend-components | `claude/w933-p12-10-0470` | claude | 2026-12-26T20:05Z | 35h | none | none | DELETE-CANDIDATE: ancestor of main |
| backend-components | `claude/w981-p12-12a` | claude | 2026-12-26T22:01Z | 33h | none | 54 (closed) | DELETE-CANDIDATE: PR #199 merged at the branch head (squash) |
| backend-components | `claude/w987-p12-13a` | claude | 2026-12-26T22:53Z | 32h | none | 46 (closed) | DELETE-CANDIDATE: PR #200 merged at the branch head (squash) |
| backend-components | `claude/admin-role-e1` | claude | 2026-12-27T00:13Z | 31h | none | 547 (closed) | DELETE-CANDIDATE: ancestor of main |
| backend-components | `claude/bc-adapter-di-fix` | claude | 2026-12-27T00:27Z | 30h | none | none | DELETE-CANDIDATE: ancestor of main |
| backend-components | `claude/w955-p1202-4a` | claude | 2026-12-27T00:50Z | 30h | none | 55 (closed) | DELETE-CANDIDATE: PR #204 merged at the branch head (squash) |
| backend-components | `claude/bc12-on-4a` | claude | 2026-12-27T01:37Z | 29h | none | none | DELETE-CANDIDATE: PR #207 merged at the branch head (squash) |
| backend-components | `claude/p1202-4b-on-bc12` | claude | 2026-12-27T01:52Z | 29h | none | none | DELETE-CANDIDATE: ancestor of main |
| backend-components | `claude/e2-t2` | claude | 2026-12-27T02:03Z | 29h | none | 31 (closed) | DELETE-CANDIDATE: PR #205 merged at the branch head (squash) |
| backend-components | `claude/e2-t3` | claude | 2026-12-27T02:31Z | 28h | none | 32 (closed) | DELETE-CANDIDATE: ancestor of main |
| backend-components | `claude/nt03-platform` | claude | 2026-12-27T02:48Z | 28h | none | none | DELETE-CANDIDATE: PR #209 merged at the branch head (squash) |
| backend-components | `claude/p1211b-bc` | claude | 2026-12-27T03:01Z | 28h | none | 26 (closed) | DELETE-CANDIDATE: PR #210 merged at the branch head (squash) |
| backend-components | `deepseek/pma-u2-evaluator` | deepseek | 2026-12-25T05:48Z | 3d | none | none | DELETE-CANDIDATE: ancestor of main |
| backend-components | `deepseek/pay-owner-clinic-scope` | deepseek | 2026-12-25T18:05Z | 2d | none | none | DELETE-CANDIDATE: ancestor of main |
| backend-components | `deepseek/pay-owner-register-handlers` | deepseek | 2026-12-25T18:39Z | 2d | none | none | DELETE-CANDIDATE: ancestor of main |
| backend-components | `deepseek/flags-portal-docintel` | deepseek | 2026-12-26T00:07Z | 2d | none | 154 (closed) | DELETE-CANDIDATE: ancestor of main |
| backend-components | `deepseek/p12-24-allowlists` | deepseek | 2026-12-26T19:17Z | 36h | none | 694 (closed) | DELETE-CANDIDATE: ancestor of main |
| backend-components | `deepseek/p12-11d` | deepseek | 2026-12-27T05:41Z | 25h | none | 721 (closed) | DELETE-CANDIDATE: PR #211 merged at the branch head (squash) |
| Clinic | `claude/mfa-enroll` | claude | 2026-12-18T21:36Z | 9d | none | 658 (closed) | ASK OWNER: no PR, 1 commit(s) not in main |
| Clinic | `claude/w512-journey-fix` | claude | 2026-12-25T06:20Z | 3d | none | none | DELETE-CANDIDATE: PR #657 merged at the branch head (squash) |
| Clinic | `claude/w529-bo-independence` | claude | 2026-12-25T10:44Z | 2d | none | 711 (closed) | DELETE-CANDIDATE: PR #668 merged at the branch head (squash) |
| Clinic | `claude/w529-demo-seed` | claude | 2026-12-25T11:17Z | 2d | none | none | DELETE-CANDIDATE: PR #669 merged at the branch head (squash) |
| Clinic | `claude/w543-readviews` | claude | 2026-12-25T15:30Z | 2d | none | 181 (closed) | DELETE-CANDIDATE: PR #681 merged at the branch head (squash) |
| Clinic | `claude/w549-switch-tf` | claude | 2026-12-25T18:17Z | 2d | none | none | DELETE-CANDIDATE: PR #686 merged at the branch head (squash) |
| Clinic | `claude/w556-storage-tool` | claude | 2026-12-25T20:07Z | 2d | none | none | DELETE-CANDIDATE: PR #688 merged at the branch head (squash) |
| Clinic | `claude/coord-storage-ipfix` | claude | 2026-12-25T20:47Z | 2d | none | none | DELETE-CANDIDATE: PR #689 merged at the branch head (squash) |
| Clinic | `claude/w529-final2` | claude | 2026-12-25T23:04Z | 2d | none | 151 (closed) | DELETE-CANDIDATE: PR #675 merged at the branch head (squash) |
| Clinic | `claude/w565-drill` | claude | 2026-12-25T23:08Z | 2d | none | 175 (OPEN) | KEEP: claims row still open; owner updates the row first |
| Clinic | `claude/w568-extra-host` | claude | 2026-12-25T23:19Z | 2d | none | none | DELETE-CANDIDATE: PR #695 merged at the branch head (squash) |
| Clinic | `claude/phone-change-claim` | claude | 2026-12-26T00:49Z | 2d | none | none | DELETE-CANDIDATE: ancestor of main; a local worktree still exists (owner removes it first) |
| Clinic | `claude/w598-demo-reset-guard` | claude | 2026-12-26T10:21Z | 45h | none | none | ASK OWNER: PR closed unmerged, branch may hold unmerged work |
| Clinic | `claude/w598-drift` | claude | 2026-12-26T10:33Z | 44h | none | none | DELETE-CANDIDATE: PR #721 merged at the branch head (squash) |
| Clinic | `claude/w598-demo-reset-guard-v2` | claude | 2026-12-26T10:47Z | 44h | none | none | DELETE-CANDIDATE: PR #723 merged at the branch head (squash) |
| Clinic | `claude/w602-hidden-readers` | claude | 2026-12-26T11:38Z | 43h | none | 135 (closed) | DELETE-CANDIDATE: PR #728 merged at the branch head (squash) |
| Clinic | `claude/w597-seed-contract` | claude | 2026-12-26T11:43Z | 43h | none | none | DELETE-CANDIDATE: PR #719 merged at the branch head (squash) |
| Clinic | `claude/w596-s04-reviewer` | claude | 2026-12-26T11:51Z | 43h | none | 142 (closed) | DELETE-CANDIDATE: PR #722 merged at the branch head (squash) |
| Clinic | `claude/w599-guard-maint` | claude | 2026-12-26T12:12Z | 43h | none | 133 (OPEN) | KEEP: claims row still open; owner updates the row first |
| Clinic | `claude/w642-s04-gate3` | claude | 2026-12-26T12:38Z | 42h | none | 125 (OPEN) | KEEP: claims row still open; owner updates the row first |
| Clinic | `claude/w640-v21` | claude | 2026-12-26T12:38Z | 42h | none | 127 (OPEN) | KEEP: claims row still open; owner updates the row first |
| Clinic | `claude/w641-s04-prep` | claude | 2026-12-26T12:38Z | 42h | none | 122 (OPEN) | KEEP: claims row still open; owner updates the row first |
| Clinic | `claude/w644-verifier` | claude | 2026-12-26T12:39Z | 42h | none | 123 (OPEN) | KEEP: claims row still open; owner updates the row first |
| Clinic | `claude/w636-hooks` | claude | 2026-12-26T12:40Z | 42h | none | 106 (OPEN) | KEEP: claims row still open; owner updates the row first |
| Clinic | `claude/w655-t-a8-report` | claude | 2026-12-26T12:57Z | 42h | none | 112 (closed) | ASK OWNER: no PR, 2 commit(s) not in main |
| Clinic | `claude/w670-s04-demo-reviewer-clean` | claude | 2026-12-26T13:13Z | 42h | none | none | DELETE-CANDIDATE: PR #742 merged at the branch head (squash) |
| Clinic | `claude/w670-v21-nursing-owner-reads-clean` | claude | 2026-12-26T13:13Z | 42h | none | none | DELETE-CANDIDATE: PR #743 merged at the branch head (squash) |
| Clinic | `claude/w670-mailbox-742-743` | claude | 2026-12-26T13:14Z | 42h | none | none | ASK OWNER: no PR, 2 commit(s) not in main |
| Clinic | `claude/w668-v4-cases-6-9` | claude | 2026-12-26T13:15Z | 42h | none | none | DELETE-CANDIDATE: PR #745 merged at the branch head (squash) |
| Clinic | `claude/w669-ensure-hooks-clean` | claude | 2026-12-26T13:15Z | 42h | none | none | DELETE-CANDIDATE: PR #744 merged at the branch head (squash) |
| Clinic | `claude/w678-hardening-followups` | claude | 2026-12-26T13:43Z | 41h | none | none | DELETE-CANDIDATE: PR #746 merged at the branch head (squash) |
| Clinic | `claude/w658-skipci-guard` | claude | 2026-12-26T14:01Z | 41h | none | 111 (OPEN) | KEEP: claims row still open; owner updates the row first |
| Clinic | `claude/w692-hv-timestamp-flake` | claude | 2026-12-26T14:03Z | 41h | none | none | DELETE-CANDIDATE: PR #752 merged at the branch head (squash) |
| Clinic | `claude/w690-c15-verifier-clean` | claude | 2026-12-26T14:05Z | 41h | none | none | DELETE-CANDIDATE: PR #750 merged at the branch head (squash) |
| Clinic | `claude/c10-reconcile-harness` | claude | 2026-12-26T14:11Z | 41h | none | 118 (OPEN) | KEEP: claims row still open; owner updates the row first |
| Clinic | `claude/w689-p5-drv-pin` | claude | 2026-12-26T14:22Z | 41h | none | none | DELETE-CANDIDATE: PR #747 merged at the branch head (squash) |
| Clinic | `claude/c4-independent-verifier` | claude | 2026-12-26T14:32Z | 40h | none | 109 (closed) | DELETE-CANDIDATE: PR #754 merged at the branch head (squash) |
| Clinic | `claude/w719-hook-comment-lines` | claude | 2026-12-26T14:34Z | 40h | none | none | DELETE-CANDIDATE: PR #755 merged at the branch head (squash) |
| Clinic | `claude/w720-ws1` | claude | 2026-12-26T14:35Z | 40h | none | none | ASK OWNER: PR closed unmerged, branch may hold unmerged work |
| Clinic | `claude/w690-s04-run-sheet-clean` | claude | 2026-12-26T14:40Z | 40h | none | none | DELETE-CANDIDATE: PR #751 merged at the branch head (squash) |
| Clinic | `claude/w728-v3` | claude | 2026-12-26T14:46Z | 40h | none | 104 (OPEN) | KEEP: claims row still open; owner updates the row first |
| Clinic | `claude/w742-v31` | claude | 2026-12-26T14:55Z | 40h | none | 105 (closed) | DELETE-CANDIDATE: PR #759 merged at the branch head (squash) |
| Clinic | `claude/w737-c9-ledger-baseline` | claude | 2026-12-26T14:59Z | 40h | none | 95 (closed) | DELETE-CANDIDATE: PR #758 merged at the branch head (squash) |
| Clinic | `claude/w751-c3-rolecheck` | claude | 2026-12-26T15:17Z | 40h | none | 96 (closed) | DELETE-CANDIDATE: PR #760 merged at the branch head (squash) |
| Clinic | `claude/w772-c10-c13-c15-harness` | claude | 2026-12-26T15:40Z | 39h | none | 120 (OPEN) | KEEP: claims row still open; owner updates the row first |
| Clinic | `claude/w772-c10-c13-c15-harness-v2` | claude | 2026-12-26T15:41Z | 39h | none | none | DELETE-CANDIDATE: PR #762 merged at the branch head (squash) |
| Clinic | `claude/w883-admission-v2` | claude | 2026-12-26T18:21Z | 37h | none | none | DELETE-CANDIDATE: PR #778 merged at the branch head (squash) |
| Clinic | `claude/w880-scorecard` | claude | 2026-12-26T18:36Z | 36h | none | none | DELETE-CANDIDATE: PR #779 merged at the branch head (squash) |
| Clinic | `claude/w896-ws-a-evidence-binding` | claude | 2026-12-26T18:44Z | 36h | none | none | DELETE-CANDIDATE: PR #784 merged at the branch head (squash) |
| Clinic | `claude/w893-pin-check` | claude | 2026-12-26T18:47Z | 36h | none | none | DELETE-CANDIDATE: PR #781 merged at the branch head (squash) |
| Clinic | `claude/w895-ws-k` | claude | 2026-12-26T18:49Z | 36h | none | none | DELETE-CANDIDATE: PR #782 merged at the branch head (squash) |
| Clinic | `claude/w904-ws-i` | claude | 2026-12-26T18:58Z | 36h | none | none | DELETE-CANDIDATE: PR #783 merged at the branch head (squash) |
| Clinic | `claude/w913-gate-followups` | claude | 2026-12-26T19:15Z | 36h | none | none | DELETE-CANDIDATE: PR #785 merged at the branch head (squash) |
| Clinic | `claude/w952-p1202-0` | claude | 2026-12-26T21:08Z | 34h | none | 62 (OPEN) | KEEP: claims row still open; owner updates the row first |
| Clinic | `claude/a0-inventory` | claude | 2026-12-27T00:14Z | 31h | none | 41 (closed) | DELETE-CANDIDATE: PR #788 merged at the branch head (squash) |
| Clinic | `claude/e2-t5-evidence` | claude | 2026-12-27T03:03Z | 28h | none | 719 (OPEN) | KEEP: claims row still open; owner updates the row first |
| Clinic | `claude/a0-recount` | claude | 2026-12-27T03:11Z | 28h | none | none | DELETE-CANDIDATE: PR #789 merged at the branch head (squash) |
| Clinic | `claude/docfix-proof-status` | claude | 2026-12-27T03:51Z | 27h | none | 693 (OPEN) | KEEP: claims row still open; owner updates the row first |
| Clinic | `cursor/aws-deploy-launch-block-diag-72da` | cursor | 2026-12-22T22:56Z | 5d | none | none | ASK OWNER: PR closed unmerged, branch may hold unmerged work |
| Clinic | `deepseek/period-write-sites` | deepseek | 2026-12-25T07:03Z | 3d | none | 687 (OPEN) | KEEP: claims row still open; owner updates the row first |
| Clinic | `deepseek/w548docs` | deepseek | 2026-12-25T17:38Z | 2d | none | none | DELETE-CANDIDATE: ancestor of main |
| Clinic | `deepseek/phase-b-design` | deepseek | 2026-12-25T23:08Z | 2d | none | none | DELETE-CANDIDATE: ancestor of main |
| Clinic | `deepseek/p5-v10-hidden-readers` | deepseek | 2026-12-25T23:20Z | 2d | none | none | DELETE-CANDIDATE: ancestor of main |
| Clinic | `deepseek/period-u2-clinic` | deepseek | 2026-12-26T08:56Z | 46h | none | none | DELETE-CANDIDATE: ancestor of main |
| Clinic | `deepseek/w583-d1-i18n-ratchet` | deepseek | 2026-12-26T09:23Z | 46h | none | none | DELETE-CANDIDATE: ancestor of main |
| Clinic | `deepseek/w583-d3-tracker` | deepseek | 2026-12-26T10:04Z | 45h | none | 140 (closed) | DELETE-CANDIDATE: ancestor of main |
| Clinic | `deepseek/p12-01-callsite-inventory` | deepseek | 2026-12-26T16:10Z | 39h | none | 82 (closed) | DELETE-CANDIDATE: ancestor of main |
| Clinic | `deepseek/p12-23-boot-fail-test-design` | deepseek | 2026-12-26T16:38Z | 38h | none | 80 (OPEN), 81 (closed) | KEEP: claims row still open; owner updates the row first |
| Clinic | `deepseek/p12-11-patientprofile-callsites` | deepseek | 2026-12-26T16:40Z | 38h | none | 79 (closed) | DELETE-CANDIDATE: ancestor of main |
| Clinic | `deepseek/p12-02-messagelog-wiring-design` | deepseek | 2026-12-26T16:41Z | 38h | none | 78 (closed) | DELETE-CANDIDATE: ancestor of main |
| Clinic | `deepseek/p12-32-harness-profiles-design` | deepseek | 2026-12-26T17:00Z | 38h | none | 76 (closed) | DELETE-CANDIDATE: ancestor of main |
| Clinic | `deepseek/p12-28-evidence-device-integration-callsites` | deepseek | 2026-12-26T17:01Z | 38h | none | 74 (closed) | DELETE-CANDIDATE: ancestor of main |
| Clinic | `deepseek/v22-2-k-cd-audit` | deepseek | 2026-12-26T17:51Z | 37h | none | 70 (closed) | DELETE-CANDIDATE: ancestor of main |
| Clinic | `deepseek/v22-2-f-artifact` | deepseek | 2026-12-26T17:54Z | 37h | none | 69 (closed), 71 (OPEN) | KEEP: claims row still open; owner updates the row first |
| Clinic | `deepseek/v22-3-d-semantic` | deepseek | 2026-12-26T17:59Z | 37h | none | 67 (closed) | DELETE-CANDIDATE: ancestor of main |
| Clinic | `deepseek/v22-3-b-evidence` | deepseek | 2026-12-26T18:04Z | 37h | none | 68 (closed) | DELETE-CANDIDATE: ancestor of main |
| Clinic | `deepseek/v22-3-h-deploy` | deepseek | 2026-12-26T18:05Z | 37h | none | 65 (closed) | DELETE-CANDIDATE: ancestor of main |
| Clinic | `deepseek/v22-3-d-conditions` | deepseek | 2026-12-27T06:18Z | 25h | none | 717 (closed) | DELETE-CANDIDATE: ancestor of main |
| Clinic | `kimi/p12-31-readers` | kimi | 2026-12-27T05:20Z | 26h | none | 283 (OPEN) | KEEP: claims row still open; owner updates the row first |
| Marketplace | `claude/regen-generated` | claude | 2026-12-19T22:01Z | 8d | none | none | ASK OWNER: PR closed unmerged, branch may hold unmerged work |
| Marketplace | `claude/svc-ports-pay-growth` | claude | 2026-12-20T01:15Z | 8d | none | none | ASK OWNER: PR closed unmerged, branch may hold unmerged work |
| Marketplace | `claude/w630-canonical-json` | claude | 2026-12-26T14:07Z | 41h | none | none | ASK OWNER: PR closed unmerged, branch may hold unmerged work |
| Marketplace | `claude/w783-r2-scanner-aliases` | claude | 2026-12-26T15:52Z | 39h | none | 87 (closed) | ASK OWNER: no PR, 1 commit(s) not in main |
| Marketplace | `claude/w968-p12-08-wiring-test` | claude | 2026-12-26T21:18Z | 34h | none | none | ASK OWNER: PR closed unmerged, branch may hold unmerged work |
| Marketplace | `claude/w982-h0` | claude | 2026-12-26T22:33Z | 32h | none | 52 (OPEN) | KEEP: claims row still open; owner updates the row first |
| Marketplace | `cursor/control-center-holders-1a69` | cursor | 2026-12-12T22:59Z | 15d | none | none | ASK OWNER: PR closed unmerged, branch may hold unmerged work |
| Marketplace | `cursor/cc-sup-009-sec-regression-1a69` | cursor | 2026-12-13T13:42Z | 14d | none | none | ASK OWNER: PR closed unmerged, branch may hold unmerged work |
| Marketplace | `cursor/cc-ent03-reporting-exports-1a69` | cursor | 2026-12-14T02:41Z | 14d | none | none | HOLD: PR #222 merged but branch has newer commits than the PR head; owner checks |
| Marketplace | `cursor/main-ci-hotfix-ops-nav-dedupe-1a69` | cursor | 2026-12-14T03:23Z | 14d | none | none | ASK OWNER: PR closed unmerged, branch may hold unmerged work |
| Marketplace | `cursor/main-openapi-drift-1a69-0ddb` | cursor | 2026-12-14T05:34Z | 14d | none | none | ASK OWNER: PR closed unmerged, branch may hold unmerged work |
| Marketplace | `cursor/tip-ci-idp-di-hotfix-1a69` | cursor | 2026-12-14T11:25Z | 13d | none | none | ASK OWNER: PR closed unmerged, branch may hold unmerged work |
| Marketplace | `cursor/tip-ci-leads-sitecfg-1a69` | cursor | 2026-12-14T13:55Z | 13d | none | none | ASK OWNER: PR closed unmerged, branch may hold unmerged work |
| Marketplace | `cursor/final-gap07-admin-recovery-1a69` | cursor | 2026-12-14T14:57Z | 13d | none | none | HOLD: PR #262 merged but branch has newer commits than the PR head; owner checks |
| Marketplace | `cursor/final-gap01-openapi-enterprise-ops-1a69` | cursor | 2026-12-14T16:08Z | 13d | none | none | ASK OWNER: PR closed unmerged, branch may hold unmerged work |
| Marketplace | `deepseek/data-split-sync` | deepseek | 2026-12-20T00:45Z | 8d | none | none | ASK OWNER: PR closed unmerged, branch may hold unmerged work |
| Marketplace | `deepseek/naming-env-602` | deepseek | 2026-12-20T02:32Z | 8d | none | none | ASK OWNER: PR closed unmerged, branch may hold unmerged work |

## Copy-friendly list per owner
Format: `repo branch (recommendation class)`. Owners reply with the branches that may be deleted.

### cursor (10)
```
Clinic cursor/aws-deploy-launch-block-diag-72da (ASK OWNER)
Marketplace cursor/control-center-holders-1a69 (ASK OWNER)
Marketplace cursor/cc-sup-009-sec-regression-1a69 (ASK OWNER)
Marketplace cursor/cc-ent03-reporting-exports-1a69 (HOLD)
Marketplace cursor/main-ci-hotfix-ops-nav-dedupe-1a69 (ASK OWNER)
Marketplace cursor/main-openapi-drift-1a69-0ddb (ASK OWNER)
Marketplace cursor/tip-ci-idp-di-hotfix-1a69 (ASK OWNER)
Marketplace cursor/tip-ci-leads-sitecfg-1a69 (ASK OWNER)
Marketplace cursor/final-gap07-admin-recovery-1a69 (HOLD)
Marketplace cursor/final-gap01-openapi-enterprise-ops-1a69 (ASK OWNER)
```

### deepseek (27)
```
backend-components deepseek/pma-u2-evaluator (DELETE-CANDIDATE)
backend-components deepseek/pay-owner-clinic-scope (DELETE-CANDIDATE)
backend-components deepseek/pay-owner-register-handlers (DELETE-CANDIDATE)
backend-components deepseek/flags-portal-docintel (DELETE-CANDIDATE)
backend-components deepseek/p12-24-allowlists (DELETE-CANDIDATE)
backend-components deepseek/p12-11d (DELETE-CANDIDATE)
Clinic deepseek/period-write-sites (KEEP)
Clinic deepseek/w548docs (DELETE-CANDIDATE)
Clinic deepseek/phase-b-design (DELETE-CANDIDATE)
Clinic deepseek/p5-v10-hidden-readers (DELETE-CANDIDATE)
Clinic deepseek/period-u2-clinic (DELETE-CANDIDATE)
Clinic deepseek/w583-d1-i18n-ratchet (DELETE-CANDIDATE)
Clinic deepseek/w583-d3-tracker (DELETE-CANDIDATE)
Clinic deepseek/p12-01-callsite-inventory (DELETE-CANDIDATE)
Clinic deepseek/p12-23-boot-fail-test-design (KEEP)
Clinic deepseek/p12-11-patientprofile-callsites (DELETE-CANDIDATE)
Clinic deepseek/p12-02-messagelog-wiring-design (DELETE-CANDIDATE)
Clinic deepseek/p12-32-harness-profiles-design (DELETE-CANDIDATE)
Clinic deepseek/p12-28-evidence-device-integration-callsites (DELETE-CANDIDATE)
Clinic deepseek/v22-2-k-cd-audit (DELETE-CANDIDATE)
Clinic deepseek/v22-2-f-artifact (KEEP)
Clinic deepseek/v22-3-d-semantic (DELETE-CANDIDATE)
Clinic deepseek/v22-3-b-evidence (DELETE-CANDIDATE)
Clinic deepseek/v22-3-h-deploy (DELETE-CANDIDATE)
Clinic deepseek/v22-3-d-conditions (DELETE-CANDIDATE)
Marketplace deepseek/data-split-sync (ASK OWNER)
Marketplace deepseek/naming-env-602 (ASK OWNER)
```

### kimi (1)
```
Clinic kimi/p12-31-readers (KEEP)
```

### claude (98)
```
backend-components claude/w439-backport-0-14-1 (ASK OWNER)
backend-components claude/w478-backport-0-14-2 (ASK OWNER)
backend-components claude/w433-backport-0-15-1 (ASK OWNER)
backend-components claude/w473-pay-followups-backport-3 (ASK OWNER)
backend-components claude/w469-backport-0-17-2 (ASK OWNER)
backend-components claude/w526-backport-0-17-3 (ASK OWNER)
backend-components claude/w528-backport-0-17-4 (ASK OWNER)
backend-components claude/ahc2-pb-w0-flag-read-path (DELETE-CANDIDATE)
backend-components claude/w688-w0-lib-followup (DELETE-CANDIDATE)
backend-components claude/c10-consent-port-contract (DELETE-CANDIDATE)
backend-components claude/w688-w0-snapshot-keys (DELETE-CANDIDATE)
backend-components claude/w750-consent-nits (DELETE-CANDIDATE)
backend-components claude/w716-profile-exclusion (DELETE-CANDIDATE)
backend-components claude/w779-minor-units (KEEP)
backend-components claude/w776-p12-09 (DELETE-CANDIDATE)
backend-components claude/w771-comms-owner-port (DELETE-CANDIDATE)
backend-components claude/w854-p1222 (DELETE-CANDIDATE)
backend-components claude/w860-pr2 (DELETE-CANDIDATE)
backend-components claude/w877-builder (DELETE-CANDIDATE)
backend-components claude/w909-corr-flake (DELETE-CANDIDATE)
backend-components claude/w915-replica-export (DELETE-CANDIDATE)
backend-components claude/w925-c-a-0460 (DELETE-CANDIDATE)
backend-components claude/w933-p12-10-0470 (DELETE-CANDIDATE)
backend-components claude/w981-p12-12a (DELETE-CANDIDATE)
backend-components claude/w987-p12-13a (DELETE-CANDIDATE)
backend-components claude/admin-role-e1 (DELETE-CANDIDATE)
backend-components claude/bc-adapter-di-fix (DELETE-CANDIDATE)
backend-components claude/w955-p1202-4a (DELETE-CANDIDATE)
backend-components claude/bc12-on-4a (DELETE-CANDIDATE)
backend-components claude/p1202-4b-on-bc12 (DELETE-CANDIDATE)
backend-components claude/e2-t2 (DELETE-CANDIDATE)
backend-components claude/e2-t3 (DELETE-CANDIDATE)
backend-components claude/nt03-platform (DELETE-CANDIDATE)
backend-components claude/p1211b-bc (DELETE-CANDIDATE)
Clinic claude/mfa-enroll (ASK OWNER)
Clinic claude/w512-journey-fix (DELETE-CANDIDATE)
Clinic claude/w529-bo-independence (DELETE-CANDIDATE)
Clinic claude/w529-demo-seed (DELETE-CANDIDATE)
Clinic claude/w543-readviews (DELETE-CANDIDATE)
Clinic claude/w549-switch-tf (DELETE-CANDIDATE)
Clinic claude/w556-storage-tool (DELETE-CANDIDATE)
Clinic claude/coord-storage-ipfix (DELETE-CANDIDATE)
Clinic claude/w529-final2 (DELETE-CANDIDATE)
Clinic claude/w565-drill (KEEP)
Clinic claude/w568-extra-host (DELETE-CANDIDATE)
Clinic claude/phone-change-claim (DELETE-CANDIDATE)
Clinic claude/w598-demo-reset-guard (ASK OWNER)
Clinic claude/w598-drift (DELETE-CANDIDATE)
Clinic claude/w598-demo-reset-guard-v2 (DELETE-CANDIDATE)
Clinic claude/w602-hidden-readers (DELETE-CANDIDATE)
Clinic claude/w597-seed-contract (DELETE-CANDIDATE)
Clinic claude/w596-s04-reviewer (DELETE-CANDIDATE)
Clinic claude/w599-guard-maint (KEEP)
Clinic claude/w642-s04-gate3 (KEEP)
Clinic claude/w640-v21 (KEEP)
Clinic claude/w641-s04-prep (KEEP)
Clinic claude/w644-verifier (KEEP)
Clinic claude/w636-hooks (KEEP)
Clinic claude/w655-t-a8-report (ASK OWNER)
Clinic claude/w670-s04-demo-reviewer-clean (DELETE-CANDIDATE)
Clinic claude/w670-v21-nursing-owner-reads-clean (DELETE-CANDIDATE)
Clinic claude/w670-mailbox-742-743 (ASK OWNER)
Clinic claude/w668-v4-cases-6-9 (DELETE-CANDIDATE)
Clinic claude/w669-ensure-hooks-clean (DELETE-CANDIDATE)
Clinic claude/w678-hardening-followups (DELETE-CANDIDATE)
Clinic claude/w658-skipci-guard (KEEP)
Clinic claude/w692-hv-timestamp-flake (DELETE-CANDIDATE)
Clinic claude/w690-c15-verifier-clean (DELETE-CANDIDATE)
Clinic claude/c10-reconcile-harness (KEEP)
Clinic claude/w689-p5-drv-pin (DELETE-CANDIDATE)
Clinic claude/c4-independent-verifier (DELETE-CANDIDATE)
Clinic claude/w719-hook-comment-lines (DELETE-CANDIDATE)
Clinic claude/w720-ws1 (ASK OWNER)
Clinic claude/w690-s04-run-sheet-clean (DELETE-CANDIDATE)
Clinic claude/w728-v3 (KEEP)
Clinic claude/w742-v31 (DELETE-CANDIDATE)
Clinic claude/w737-c9-ledger-baseline (DELETE-CANDIDATE)
Clinic claude/w751-c3-rolecheck (DELETE-CANDIDATE)
Clinic claude/w772-c10-c13-c15-harness (KEEP)
Clinic claude/w772-c10-c13-c15-harness-v2 (DELETE-CANDIDATE)
Clinic claude/w883-admission-v2 (DELETE-CANDIDATE)
Clinic claude/w880-scorecard (DELETE-CANDIDATE)
Clinic claude/w896-ws-a-evidence-binding (DELETE-CANDIDATE)
Clinic claude/w893-pin-check (DELETE-CANDIDATE)
Clinic claude/w895-ws-k (DELETE-CANDIDATE)
Clinic claude/w904-ws-i (DELETE-CANDIDATE)
Clinic claude/w913-gate-followups (DELETE-CANDIDATE)
Clinic claude/w952-p1202-0 (KEEP)
Clinic claude/a0-inventory (DELETE-CANDIDATE)
Clinic claude/e2-t5-evidence (KEEP)
Clinic claude/a0-recount (DELETE-CANDIDATE)
Clinic claude/docfix-proof-status (KEEP)
Marketplace claude/regen-generated (ASK OWNER)
Marketplace claude/svc-ports-pay-growth (ASK OWNER)
Marketplace claude/w630-canonical-json (ASK OWNER)
Marketplace claude/w783-r2-scanner-aliases (ASK OWNER)
Marketplace claude/w968-p12-08-wiring-test (ASK OWNER)
Marketplace claude/w982-h0 (KEEP)
```

## Claims rows whose PR is merged or closed (section 0b, status not yet closed)
Method: every claims row whose status cell does not start with DONE, MERGED, CLOSED, ABANDONED or similar (65 of 730 rows); PR numbers read from the status cell and checked with `gh pr list` and `gh pr view` (repo taken from the words next to the number, then verified by hand). Rows are numbered in table order.

| row | owner | stale evidence | recommendation |
|---|---|---|---|
| 89 | claude (W779 P12-04) | status text says backend-components PR 188 OPEN; PR 188 is MERGED | owner refreshes the status; keep only for the unmount follow-up that is still unopened |
| 724 | deepseek (Wave 12 item 4, WS-D phase 2) | status says PR OPEN; Marketplace PR 657 MERGED 2026-12-27T10:44:58Z | owner marks DONE and releases the claim |
| 726 | deepseek (P12-02-5d) | status says PR OPEN; Marketplace PR 667 MERGED 2026-12-27T13:44:49Z (sibling 666 also MERGED) | owner marks DONE and releases the claim |
| 728 | deepseek (P12-02-5c) | status says BUILT; Marketplace PR 671 MERGED 2026-12-27T16:14:06Z (670 and 672 MERGED) | owner marks DONE and releases the claim |

Checked and not stale (false matches of the number extractor): rows 59 (no PR), 362 (ui-components PR 42 OPEN), 392 (migration-hub PRs 25, 26, 27 OPEN), 627 (PR 412 belongs to another agent), 657 (migration-hub PR 11 OPEN), 7 (backend-components PR 235 OPEN draft).

Rows that say a PR is open or pending while the branch has no PR at all (owner to confirm or release): 104 (`claude/w728-v3`), 111 (`claude/w658-skipci-guard`), 120 (`claude/w772-c10-c13-c15-harness`), 719 (`claude/e2-t5-evidence`).

Rows with no PR reference in an open status and dated 26 Dec or earlier (owners review on their next claim pass, not edited here): 100, 131, 237, 465, 634, 648, 649, 653, 701, 702, 703, 707. Rows 283 and 136 show no status text in the table (parsing of the last cell).

## Not done here
- No branch, worktree, PR or claims row was changed. Q-225 (Passport SCALE_01 re-baseline) was not started and stays OPEN.
- Branch dates come from the tip commit; a branch pushed recently with an old commit date would look older than it is.
