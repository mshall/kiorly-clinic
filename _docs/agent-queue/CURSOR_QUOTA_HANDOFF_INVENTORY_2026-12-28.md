# Cursor quota handoff inventory (28 Dec 2026)

Author: claude (inventory only). Trigger: founder steer, Cursor weekly quota exhausted (about six days), Kimi Code activated manually. Rule kept: read-only git only (`worktree list`, `status --short`, `log`, `branch -r`, `ls-remote`, `du`); no checkout, stash, reset, clean, prune, rebase, gc or delete in any Cursor worktree or branch. No file contents copied. Evidence labels: MEASURED (command run this session), CODE-READ (queue and mailbox text), UNVERIFIED (not re-measured).

Method notes: remote presence of `cursor/*` heads checked with `git ls-remote --heads origin` (MEASURED, live). Remote-tracking containment (`git branch -r --contains`) uses local refs and can lag; where it matters the `ls-remote` result was used. PR states from 6 `gh pr list` calls (of the 12 allowed). Queue and mailbox read from `origin/main` at `c6331acf5`.

## Summary

| item | count |
|---|---|
| Cursor-owned worktrees registered in git (5 repos) | 35 (clinic 22, marketplace 8, backend-components 3, provider-services 1, workspace 1; one clinic entry lives inside the repo root as `.wt-fix-197`) |
| Cursor worktrees in 5 other repos (not in the 5 named canonical lists) | 8 |
| Worktrees with HEAD NOT on any remote (UNPUBLISHED) | 9 of 35 registered, plus 6 of 8 others (see risks) |
| Worktrees with uncommitted files | 1 (clinic `cursor-q450`, 1 modified infra SQL script) |
| Missing worktree folders (ENOENT) | 0 found; the reported `cursor-register` folder does not exist on disk and is in no worktree list (name match is only `cursor-q285` = "ges-gap-register") |
| Open Cursor PRs (head prefix `cursor/`) | 11 (clinic 3, marketplace 4, provider-services 1, backend-components 3) plus Workspace 647 and Contracts 68 from mailbox (state UNVERIFIED) |
| Queue rows with who including cursor, not DONE | 58 |
| Review obligations with no Cursor ANSWER after 14:18Z | 14 distinct items (table 4) |

Disk: `df -g /` shows 94 GiB available, below the 150 GiB floor (MEASURED). Cursor worktrees whose PR is MERGED hold about 170 MiB each (clinic) up to 909 MiB (marketplace); only the owner may remove them. Nothing was removed.

## 1. Worktrees owned by Cursor (registered)

Verdict key: CONTINUE_FROM_PUSHED_HEAD = HEAD is on the remote, a successor can start from the pushed head (many are already merged, nothing left to continue except cleanup by the owner). NEEDS_OWNER_PUBLISH_FIRST = work exists only on this machine, or has uncommitted files; the owner (or the coordinator by explicit ruling) must publish or snapshot before anyone continues. Under LOCAL-ONLY HOLD rows, "publish" means a local bundle or copy, not a push, until SEPARATION_CLOSED.

| # | repo | worktree (under Work/) | branch | HEAD | UNCOMMITTED_PRESENT | HEAD pushed | size | PR | verdict |
|---|---|---|---|---|---|---|---|---|---|
| 1 | kiorly-backend-components | `kiorly-backend-components/cursor-bc177` | `cursor-bc177-local` | `25293a9` | no | yes | 127M | - | CONTINUE_FROM_PUSHED_HEAD |
| 2 | kiorly-backend-components | `kiorly-backend-components/cursor-q440-g1` | `cursor/q440-g1-direct-site-flag` | `7301520` | no | yes | 16M | BC 248 open | CONTINUE_FROM_PUSHED_HEAD |
| 3 | kiorly-backend-components | `kiorly-backend-components/cursor-q483` | `cursor/q483-default-key-guard` | `381b997` | no | yes | 17M | BC 249 open | CONTINUE_FROM_PUSHED_HEAD |
| 4 | kiorly-clinic | `kiorly-clinic/cursor-q281` | `cursor/q281-device-verification-kit` | `c4a2f5b21` | no | **NO** | 168M | none (no remote branch) | NEEDS_OWNER_PUBLISH_FIRST |
| 5 | kiorly-clinic | `kiorly-clinic/cursor-q282` | `cursor/q282-hms-adapter-spec` | `e479e78f9` | no | **NO** | 167M | none (no remote branch) | NEEDS_OWNER_PUBLISH_FIRST |
| 6 | kiorly-clinic | `kiorly-clinic/cursor-q285` | `cursor/q285-ges-gap-register` | `9128d0db2` | no | **NO** | 167M | none (no remote branch) | NEEDS_OWNER_PUBLISH_FIRST |
| 7 | kiorly-clinic | `kiorly-clinic/cursor-q286` | `cursor/q286-kuxf20-notes` | `38789531a` | no | **NO** | 167M | none (no remote branch) | NEEDS_OWNER_PUBLISH_FIRST |
| 8 | kiorly-clinic | `kiorly-clinic/cursor-q287` | `cursor/q287-wallet-nfc-design` | `1e60d79a3` | no | **NO** | 167M | none (no remote branch) | NEEDS_OWNER_PUBLISH_FIRST |
| 9 | kiorly-clinic | `kiorly-clinic/cursor-q332` | `cursor/q332-hub-delegate` | `19392a561` | no | **NO** | 169M | none (no remote branch) | NEEDS_OWNER_PUBLISH_FIRST |
| 10 | kiorly-clinic | `kiorly-clinic/cursor-q366-r8` | `cursor/q366-r8-followup` | `c8e2dbd20` | no | yes | 170M | 939 | CONTINUE_FROM_PUSHED_HEAD |
| 11 | kiorly-clinic | `kiorly-clinic/cursor-q368b` | `cursor/q368-mt-probe-fixture` | `4481336ed` | no | yes | 170M | 925 | CONTINUE_FROM_PUSHED_HEAD |
| 12 | kiorly-clinic | `kiorly-clinic/cursor-q410b` | `cursor/q410-p5a-script-row` | `1959af2a7` | no | yes | 170M | 937 | CONTINUE_FROM_PUSHED_HEAD |
| 13 | kiorly-clinic | `kiorly-clinic/cursor-q421` | `cursor/q421-marketplace-split-env` | `d993dd1e2` | no | yes | 169M | 928 | CONTINUE_FROM_PUSHED_HEAD |
| 14 | kiorly-clinic | `kiorly-clinic/cursor-q426` | `cursor/q426-c11-remeasure-plans` | `d52ab99d2` | no | yes | 170M | 935 | CONTINUE_FROM_PUSHED_HEAD |
| 15 | kiorly-clinic | `kiorly-clinic/cursor-q428` | `cursor/q428-c4-candidate-heads` | `b492761cc` | no | yes | 170M | 934 open | CONTINUE_FROM_PUSHED_HEAD |
| 16 | kiorly-clinic | `kiorly-clinic/cursor-q429` | `cursor/q429-mailbox-verdict-lint` | `4b1c02084` | no | yes | 169M | 931 | CONTINUE_FROM_PUSHED_HEAD |
| 17 | kiorly-clinic | `kiorly-clinic/cursor-q440-g3` | `cursor/q440-g3-parity` | `4e95f915d` | no | yes | 172M | 940 open | CONTINUE_FROM_PUSHED_HEAD |
| 18 | kiorly-clinic | `kiorly-clinic/cursor-q440-g5` | `cursor/q440-g5-direct-site-synth` | `a46fd6634` | no | yes | 171M | 943 | CONTINUE_FROM_PUSHED_HEAD |
| 19 | kiorly-clinic | `kiorly-clinic/cursor-q440-g6` | `cursor/q440-g6-s11-journey` | `699f1f660` | no | yes | 170M | 936 | CONTINUE_FROM_PUSHED_HEAD |
| 20 | kiorly-clinic | `kiorly-clinic/cursor-q447` | `cursor/q447-s04-procedure` | `3fb755abb` | no | yes | 170M | (932 open) | CONTINUE_FROM_PUSHED_HEAD |
| 21 | kiorly-clinic | `kiorly-clinic/cursor-q450` | `cursor/q450-roles-sql-pin` | `40fc6ae35` | yes (1 modified infra SQL script) | **NO** | 171M | none (no remote branch) | NEEDS_OWNER_PUBLISH_FIRST |
| 22 | kiorly-clinic | `kiorly-clinic/cursor-q468` | `cursor/q468-separation-db-tests` | `eef646c93` | no | yes | 170M | 933 | CONTINUE_FROM_PUSHED_HEAD |
| 23 | kiorly-clinic | `kiorly-clinic/cursor-q470` | `cursor/q470-work-queue-lint` | `723940391` | no | yes | 171M | 938 | CONTINUE_FROM_PUSHED_HEAD |
| 24 | kiorly-clinic | `kiorly-clinic/cursor-q496` | `cursor/q496-validator-dry-run` | `fb3462306` | no | yes | 171M | 942 | CONTINUE_FROM_PUSHED_HEAD |
| 25 | kiorly-marketplace | `kiorly-marketplace/cursor-c10-s3c` | `cursor/c10-s3c-family-pref-port` | `d19796a0` | no | yes | 352M | 720 open | CONTINUE_FROM_PUSHED_HEAD |
| 26 | kiorly-marketplace | `kiorly-marketplace/cursor-p12-02-5b` | `cursor/p12-02-5b-r2` | `62ad2d0c` | no | yes | 909M | 694 | CONTINUE_FROM_PUSHED_HEAD |
| 27 | kiorly-marketplace | `kiorly-marketplace/cursor-q334` | `cursor/q334-pay-admin-owner-client` | `496a9031` | no | yes | 73M | 723 open | CONTINUE_FROM_PUSHED_HEAD |
| 28 | kiorly-marketplace | `kiorly-marketplace/cursor-q337` | `cursor/q337-residual-admin-routes` | `326c0761` | no | **NO** | 73M | none (no remote branch) | NEEDS_OWNER_PUBLISH_FIRST |
| 29 | kiorly-marketplace | `kiorly-marketplace/cursor-q338` | `cursor/q338-psp-ingress-failclosed` | `39631aac` | no | yes | 391M | 726 open | CONTINUE_FROM_PUSHED_HEAD |
| 30 | kiorly-marketplace | `kiorly-marketplace/cursor-q433-722` | `cursor-tmp-722` | `5f550424` | no | yes | 114M | 722 (see Q-433/Q-469) | CONTINUE_FROM_PUSHED_HEAD |
| 31 | kiorly-marketplace | `kiorly-marketplace/cursor-q451` | `cursor/q451-c14-negative-control` | `583a9692` | no | yes | 73M | 725 | CONTINUE_FROM_PUSHED_HEAD |
| 32 | kiorly-marketplace | `kiorly-marketplace/cursor-q465` | `cursor/q465-security-scan-fixes` | `4026d6bf` | no | yes | 888M | 727 | CONTINUE_FROM_PUSHED_HEAD |
| 33 | kiorly-provider-services | `kiorly-provider-services/cursor-q447` | `cursor/q447-s04-synthetic-fixtures` | `49cd229` | no | yes | 288M | (932 open) | CONTINUE_FROM_PUSHED_HEAD |
| 34 | kiorly-workspace | `kiorly-workspace/cursor-q486` | `cursor/q486-smoke-readiness` | `73c8fee2` | no | yes | 228M | WS 647 (state UNVERIFIED) | CONTINUE_FROM_PUSHED_HEAD |
| 35 | kiorly-clinic | `kiorly-clinics-management/.wt-fix-197` | `cursor/hotfix-clinic-enterprise-org-registry-1a69` | `a4478933e` | no | **NO** | 69M | none found | NEEDS_OWNER_PUBLISH_FIRST |

Notes: `cursor-q433-722` is a detached temporary branch `cursor-tmp-722` at the head of Marketplace PR 722 (contained in remote refs). `cursor-bc177` is local branch `cursor-bc177-local`, contained in a remote Claude branch. `.wt-fix-197` is a Cursor worktree nested inside the shared Clinic checkout root (breaks the worktree-location rule); HEAD `a4478933e` is on no remote branch (`ls-remote` has no `cursor/hotfix*` head). `cursor-q450` modified file is an infra SQL apply script (kind only, no contents).

### 1b. Cursor worktrees in other repos (not on the named five lists)

| repo | worktree | branch | HEAD | uncommitted | HEAD pushed | verdict |
|---|---|---|---|---|---|---|
| kiorly-admin-control-center | `cursor-q283` | `main` (scratch repo, no remote by design, Q-283) | `f0f46bd` | no | no remote exists | NEEDS_OWNER_PUBLISH_FIRST (only copy is on this machine) |
| kiorly-business-mobile | `cursor-q288` | `cursor/q288-bm01-ios-adapter` | `3c373d1` | no | **NO** (`ls-remote`: none) | NEEDS_OWNER_PUBLISH_FIRST (Q-288 BUILT, no PR) |
| kiorly-migration-hub | `cursor-q329` | `cursor/q329-pg-jobstore` | `436f6bf` | no | **NO** | NEEDS_OWNER_PUBLISH_FIRST (LOCAL-ONLY HOLD) |
| kiorly-migration-hub | `cursor-q330` | `cursor/q330-typecheck-coverage` | `2c6f6fa` | no | **NO** | NEEDS_OWNER_PUBLISH_FIRST |
| kiorly-migration-hub | `cursor-q331` | `cursor/q331-traceability-matrix` | `14541f4` | no | **NO** | NEEDS_OWNER_PUBLISH_FIRST |
| kiorly-migration-hub | `cursor-q422` | `cursor/q422-hub-idempotency` | `2f873cc` | no | **NO** | NEEDS_OWNER_PUBLISH_FIRST (Q-422 BUILT LOCAL) |
| kiorly-contracts | `cursor-q440-g3` | `cursor/q440-g3` | `d797648` | no | yes | CONTINUE_FROM_PUSHED_HEAD (PR 68 per mailbox, state UNVERIFIED) |
| kiorly-pharmacy | `cursor-q417` | `cursor/q417-deploy-paths-gate` | `5a6060f` | no | yes | CONTINUE_FROM_PUSHED_HEAD (PR state UNVERIFIED) |

These 8 have no registry in the five named repos, so they are easy to miss.

## 2. Open PRs (head prefix `cursor/`)

| repo | PR | head | draft | merge state | queue row | verdict |
|---|---|---|---|---|---|---|
| clinic | 940 | `4e95f915` | yes | UNKNOWN | Q-440 G3 | CONTINUE_FROM_PUSHED_HEAD |
| clinic | 934 | `b492761c` | yes | UNKNOWN | Q-428 (C4) | CONTINUE_FROM_PUSHED_HEAD |
| clinic | 932 | `3fb755ab` | no | UNKNOWN | Q-447 (C12, S04) | CONTINUE_FROM_PUSHED_HEAD |
| marketplace | 726 | `39631aac` | yes | UNSTABLE | Q-338 slice 1 | CONTINUE_FROM_PUSHED_HEAD (deepseek CHANGES_REQUESTED at this head) |
| marketplace | 723 | `496a9031` | yes | CLEAN | Q-334 | CONTINUE_FROM_PUSHED_HEAD |
| marketplace | 720 | `d19796a0` | yes | DIRTY (needs main merged) | Q-306 (C10 S3c part 1) | CONTINUE_FROM_PUSHED_HEAD |
| marketplace | 706 | `fbb91a3a` | yes | DIRTY | Q-091 PR-4 | CONTINUE_FROM_PUSHED_HEAD (no local worktree; Q-348 says never un-draft) |
| provider-services | 197 | `49cd229b` | no | CLEAN | Q-447 | CONTINUE_FROM_PUSHED_HEAD |
| backend-components | 249 | `381b9973` | no | CLEAN | Q-483 | CONTINUE_FROM_PUSHED_HEAD |
| backend-components | 248 | `73015205` | no | CLEAN | Q-440 G1 | CONTINUE_FROM_PUSHED_HEAD (local worktree head `7301520` matches) |
| backend-components | 240 | `20b638ba` | yes | CLEAN | Q-091 N-6/N-7 | CONTINUE_FROM_PUSHED_HEAD (no local worktree) |

Also from mailbox, state UNVERIFIED (no gh call spent): Workspace PR 647 (Q-486, head `73c8fee2`), Contracts PR 68 (head `d797648c`). Cursor-authored PRs merged in the last two days (clinic 925, 928, 931, 933, 935 to 939, 942, 943; marketplace 694, 725, 727 and earlier) need no action; their worktrees are cleanup candidates for the owner only.

## 3. Queue rows owned by Cursor (not DONE)

`who` includes cursor; shared rows ("any agent may take it") marked S. Verdict by evidence in table 1 and 2. Status text is shortened.

| row | status (queue, shortened) | verdict |
|---|---|---|
| Q-105 **SEP** | BLOCKED (founder-gated activation) | NOT_STARTED/BLOCKED |
| Q-338 **SEP** | DRAFT PR cursor: Marketplace PR 726 head 39631aac (slice 1 PSP ingress), review requested; (d) waits on BC 235 | CONTINUE_FROM_PUSHED_HEAD |
| Q-306 **SEP** | PARTIAL cursor: part 1 (2 preference sites) draft MP 720 at d19796a0, reach -2, checks SUCCESS (37 pass, 2 ski | CONTINUE_FROM_PUSHED_HEAD |
| Q-307 **SEP** | BLOCKED cursor: 0 of 7 sites, no PR; no owner publishes Dependant/IdentityMapping/IdentityCredential replicas  | NOT_STARTED/BLOCKED |
| Q-281 | LOCAL cursor: branch cursor/q281-device-verification-kit at c4a2f5b2 in worktree cursor-q281 (not pushed, LOCA | NEEDS_OWNER_PUBLISH_FIRST |
| Q-282 | LOCAL cursor: branch cursor/q282-hms-adapter-spec at e479e78f in worktree cursor-q282 (not pushed, LOCAL-ONLY  | NEEDS_OWNER_PUBLISH_FIRST |
| Q-283 | LOCAL cursor: scratch repo _worktrees/kiorly-admin-control-center/cursor-q283 at f0f46bd5 (no remote); 5 scree | NEEDS_OWNER_PUBLISH_FIRST |
| Q-284 | IN PROGRESS 2026-12-28 claude sub-agent, branch `claude/ps-next4-local` (static slice only: physical-utility r | CONTINUE (claude sub-agent holds it, not Cursor) |
| Q-285 | LOCAL cursor: branch cursor/q285-ges-gap-register at 9128d0db in worktree cursor-q285 (not pushed, LOCAL-ONLY  | NEEDS_OWNER_PUBLISH_FIRST |
| Q-286 | LOCAL cursor: branch cursor/q286-kuxf20-notes at 38789531 in worktree cursor-q286 (not pushed, LOCAL-ONLY HOLD | NEEDS_OWNER_PUBLISH_FIRST |
| Q-287 | LOCAL cursor: branch cursor/q287-wallet-nfc-design at 1e60d79a in worktree cursor-q287 (not pushed, LOCAL-ONLY | NEEDS_OWNER_PUBLISH_FIRST |
| Q-288 | BUILT cursor: local branch cursor/q288-bm01-ios-adapter at 3c373d15 (kiorly-business-mobile), kill switch defa | NEEDS_OWNER_PUBLISH_FIRST |
| Q-395 | OPEN (LOCAL-ONLY HOLD: no push until SEPARATION_CLOSED) ; V22.5-D4 (28 Dec): budget direction approved, monthl | NOT_STARTED |
| Q-398 | OPEN (LOCAL-ONLY HOLD: no push until SEPARATION_CLOSED) | NOT_STARTED |
| Q-400 | OPEN (LOCAL-ONLY HOLD: no push until SEPARATION_CLOSED) | NOT_STARTED |
| Q-412 | OPEN (LOCAL-ONLY HOLD: no push, no PR until SEPARATION_CLOSED) | NOT_STARTED |
| Q-561 | OPEN | NOT_STARTED (review pending, see section 4) |
| Q-562 | OPEN | NOT_STARTED (review pending, see section 4) |
| Q-328 **SEP** | OPEN | NOT_STARTED |
| Q-348 **SEP** | IN PROGRESS cursor 2026-12-28T10:41Z: sub-agent un-drafting one at a time per hold table 1150Z (720 held for S | NOT_STARTED |
| Q-422 **SEP** | BUILT LOCAL cursor: branch cursor/q422-hub-idempotency 2f873cc9 (red aa0d4a53), LOCAL-ONLY HOLD, not pushed | NEEDS_OWNER_PUBLISH_FIRST |
| Q-428 **SEP** | PR OPEN cursor: Clinic draft PR 934 head b492761c, red-first 14 -> green (pinning; 7/7 mutants red), C4 unchan | CONTINUE_FROM_PUSHED_HEAD |
| Q-433 **SEP** | OPEN (cursor; blocked on Q-432 private classification); adopter part UNBLOCKED: Clinic PR 929 MERGED 63b90508, | NOT_STARTED |
| Q-440 **SEP** | IN_PROGRESS cursor: phase 1 plan _docs/separation/Q440_S11_DIRECT_SITE_API_TEST_PLAN_2026-12-28.md (CODE_READ) | CONTINUE_FROM_PUSHED_HEAD |
| Q-447 **SEP** | PR OPEN cursor: kiorly-provider-services PR 197 head 49cd229b (+ Clinic PR 932), review requested; F2 founder  | CONTINUE_FROM_PUSHED_HEAD |
| Q-451 **SEP** | PR OPEN cursor: Marketplace PR 725 head 583a9692, review requested; not dispatched | CONTINUE_FROM_PUSHED_HEAD |
| Q-457 | OPEN | NOT_STARTED |
| Q-469 | PARTIAL cursor: Pharmacy 125 CHANGES_REQUESTED at bd583fd7 (canonical engine, pin lines still c443becf, CI red | NOT_STARTED (review pending, see section 4) |
| Q-483 **SEP** | PR OPEN cursor: BC PR 249 head 381b9973, red 24 -> green 69, review requested (owner of security.ts is backend | CONTINUE_FROM_PUSHED_HEAD |
| Q-497 **SEP** | OPEN | NOT_STARTED |
| Q-501 | OPEN | NOT_STARTED |
| Q-519 | OPEN | NOT_STARTED (review pending, see section 4) |
| Q-520 | OPEN | NOT_STARTED (review pending, see section 4) |
| Q-521 **SEP** | OPEN | NOT_STARTED |
| Q-522 **SEP** | OPEN | NOT_STARTED |
| Q-523 **SEP** | OPEN | NOT_STARTED |
| Q-528 | OPEN | NOT_STARTED (review pending, see section 4) |
| Q-529 | OPEN | NOT_STARTED (review pending, see section 4) |
| Q-533 **SEP** | OPEN | NOT_STARTED |
| Q-536 **SEP** | OPEN | NOT_STARTED |
| Q-537 | OPEN | NOT_STARTED |
| Q-539 | OPEN | NOT_STARTED |
| Q-540 | OPEN | NOT_STARTED |
| Q-541 | OPEN | NOT_STARTED |
| Q-546 | OPEN | NOT_STARTED (review pending, see section 4) |
| Q-547 | OPEN | NOT_STARTED |
| Q-548 | OPEN | NOT_STARTED |
| Q-549 | OPEN | NOT_STARTED |
| Q-550 | OPEN | NOT_STARTED |
| Q-551 | OPEN | NOT_STARTED |
| Q-557 | OPEN | NOT_STARTED |
| Q-558 | OPEN | NOT_STARTED |
| Q-559 | OPEN | NOT_STARTED |
| Q-565 | CLAIMED by cursor 20261228T1610Z | NOT_STARTED (review pending, see section 4) |
| Q-569 | CLAIMED by cursor 20261228T1610Z | NOT_STARTED (review pending, see section 4) |
| Q-570 **SEP** | OPEN | NOT_STARTED |
| Q-571 | OPEN | NOT_STARTED (review pending, see section 4) |
| Q-572 | OPEN | NOT_STARTED (review pending, see section 4) |

`**SEP**` marks separation-critical rows (section 5). Q-105 is founder-gated; Q-284 is already taken by a Claude sub-agent (queue says so).

## 4. Review obligations (REQUEST or ORDER naming cursor, no Cursor ANSWER file after the last Cursor ANSWER at 14:18Z)

Last Cursor ANSWER in the mailbox is `20261228T1418Z` (MEASURED by file listing); every item below is therefore pending unless a verdict was posted somewhere other than a mailbox file (UNVERIFIED). Queue rows are the authoritative list; exact heads must be re-read live before reviewing.

| PR (repo) | head named in request | role | queue row |
|---|---|---|---|
| Clinic 951 (Q-531 dual-key design) | `c8532fbf` | exact-head reviewer, risk 4 (shared with kimi, independent reviewer) | Q-561 |
| Clinic 917 (Q-367 C9) | `5ccedb2c` | re-review, risk 4 | Q-562 |
| Clinic 941 (Q-503) | `6d541f6c` | re-review (Cursor posted CHANGES_REQUESTED at `6d8b7a6c` earlier) | Q-528 |
| Clinic 949 (Q-527) | `9c42d6a4` | non-Claude verdict, CLAIMED by cursor 16:10Z | Q-569 / Q-546 |
| Clinic 952 (R7 rows 9/10) | `5b798def` | non-Claude verdict, risk 4 | Q-571 |
| Clinic 948 (Q-476) | new head per 14:55Z request | non-Claude approval | mailbox only |
| Clinic 945, 946, 947 | `dcc58df2`, `15512de2`, `8d288ccb` | re-reviews requested by deepseek | mailbox only |
| Clinic 953 (Q-438 TEST host measurement) | live head | reviewer | mailbox only |
| Clinic 850 | `2db5906d`, then `f122997b` | delta review | mailbox only |
| Clinic 810 | `1309b909` | re-review request 19:00Z (Cursor APPROVED this head at 12:12Z, so likely satisfied) | mailbox only |
| Provider-services 198 (Q-475) | `97ef506a` | non-Claude verdict, CLAIMED by cursor 16:10Z | Q-565 |
| Provider-services 199 | `b9138...` (full head in row) | review | Q-529 |
| Workspace 648 (Q-401) | `9b97c976` | non-Claude verdict | Q-572 |
| Marketplace 728 (Q-535 S3f demo seed) | `60722c36` | re-review | mailbox only |
| Marketplace 725/727, Clinic 942/943 | per ORDER 14:25Z, 14:46Z | non-Claude approvals; 725 and 727 and 942, 943 are already MERGED | likely closed |
| Pharmacy 125 (delta after pin fix), adopters lab 95, dental, ui-components | per row | reviewer | Q-520, Q-519 |

Verdict for all: NOT_STARTED for the pending ones (a reviewer other than the PR author and not Claude must take them; Kimi or DeepSeek per ORDER `1610Z` seven PRs).

## 5. Separation-critical items among Cursor's work

| item | criterion | state | verdict |
|---|---|---|---|
| Q-428 Clinic draft PR 934 | C4 candidate head registration | pushed, red-first 14 to green, review requested | CONTINUE_FROM_PUSHED_HEAD |
| Q-497 | C4 (needs 934 merged) | OPEN, no worktree | NOT_STARTED |
| Q-521, Q-522 | C4, C9 (rehearsal, mutation check) | OPEN, no worktree found | NOT_STARTED |
| Q-447 Clinic 932 + Provider 197 | C12 (S04) | pushed, review requested, F2 is founder-only step | CONTINUE_FROM_PUSHED_HEAD |
| Q-451 Marketplace 725 | C14 negative control | MERGED | done |
| **Q-570 provider PR 199 regeneration** | C14, R10 S0 precondition, depends on Marketplace 725 (now merged) | OPEN, no branch, no worktree; fallback owner kimi | NOT_STARTED, ready to start (priority) |
| Q-523 | C14 CI exclusions inventory (provider-services, backend-components) | OPEN | NOT_STARTED |
| Q-533 | C2, per-service env rendering on draft Workspace 646 | OPEN, no branch | NOT_STARTED |
| Q-536, Q-306, Q-307 | C10 (slices S3c, S3e) | 306 PARTIAL (PR 720 head `d19796a0`, 2 of 8 sites; 6 CareFamilyGrant sites BLOCKED on owner port); 307 and 536 BLOCKED/OPEN | 306 CONTINUE_FROM_PUSHED_HEAD; 307, 536 NOT_STARTED/BLOCKED |
| Q-338 Marketplace 726 | pay admin groups 4/5, slice 1 | pushed draft, CHANGES_REQUESTED from deepseek at `39631aac` | CONTINUE_FROM_PUSHED_HEAD (fix needed) |
| Q-334 Marketplace 723, Q-483 BC 249, Q-440 (G1 BC 248, G3 Clinic 940 and Contracts 68) | owner ports, key guard, Direct Site flag | pushed, open, CLEAN | CONTINUE_FROM_PUSHED_HEAD |
| Q-433 | IP wording forward remediation, blocked on Q-432 | OPEN | NOT_STARTED/BLOCKED |
| Q-328, Q-422 | Migration Hub (LOCAL-ONLY HOLD) | Q-422 built local in `kiorly-migration-hub/cursor-q422`, unpublished | NEEDS_OWNER_PUBLISH_FIRST |

## 6. Commercial Wave A (Q-547..Q-551) and local-model trials (Q-557..Q-559)

| row | deliverable | Cursor files found | status | verdict |
|---|---|---|---|---|
| Q-547 CP-A1 | audit file `_docs/commercial-platform/audit/CP-A1_*.md` | none (no Cursor worktree, branch or remote head) | NOT STARTED by Cursor | NOT_STARTED |
| Q-548 CP-A2 | `CP-A2_*.md` | none | NOT STARTED | NOT_STARTED |
| Q-549 CP-A3 | `CP-A3_*.md` | none | NOT STARTED | NOT_STARTED |
| Q-550 CP-A4 | `CP-A4_*.md` | none | NOT STARTED | NOT_STARTED |
| Q-551 CP-A5 | `CP-A5_*.md` | none | NOT STARTED | NOT_STARTED |
| Q-557, Q-558, Q-559 | three trials through the governed local gateway (needs `gatesOpen`, was `[]` at 15:31Z) | none | NOT STARTED | NOT_STARTED |

Cross-check: five DeepSeek worktrees named `deepseek-q547-cpa1`, `deepseek-q548-cpa2-audit`, `deepseek-q549-cpa3-pay-billing-audit`, `deepseek-q550-cpa4-audit`, `deepseek-q551-cpa5` exist in the Clinic worktree root and each shows one claim commit with a clean status (MEASURED), and `_docs/commercial-platform/audit/` on main already holds CP-A7 and CP-A8 only. Treat Wave A as possibly claimed by DeepSeek; the queue row is the tie-breaker, verify before assigning.

## 7. Risks

| risk | where | severity | action for the owner or coordinator |
|---|---|---|---|
| Unpublished work only on this machine (clinic, docs, LOCAL-ONLY HOLD) | `cursor-q281`, `q282`, `q285`, `q286`, `q287` (1 commit each) | medium | snapshot (bundle or copy) before any cleanup; publish only when the hold lifts |
| Unpublished code | clinic `cursor-q332` (5 commits, Hub delegate client), marketplace `cursor-q337` (2 commits, no PR), `cursor-q450` (1 commit plus 1 uncommitted file) | high | owner publish first; q450 has the only uncommitted change in the whole set |
| Unpublished, other repos | migration-hub `q329`, `q330`, `q331`, `q422` (16 commits ahead of upstream in total, LOCAL-ONLY HOLD), business-mobile `q288`, admin scratch repo `q283` (no remote at all) | high | snapshot; q283 has no remote, it is the single copy |
| Worktree inside the shared checkout root | `kiorly-clinics-management/.wt-fix-197`, HEAD on no remote | medium | owner publishes or snapshots, then moves it under `_worktrees` |
| Stale merged worktrees | 14 clinic and marketplace worktrees whose PR is MERGED | low | owner removes later; not touched |
| Disk below floor | 94 GiB available (floor 150) | medium | coordinator sequences cleanup of merged worktrees by their owner |
| Remote-tracking refs may lag | all `branch -r --contains` results | low | `ls-remote` confirmed the unpublished set |
| No Cursor ANSWER since 14:18Z | 14 review items | medium | reassign to Kimi or DeepSeek |
| Missing folder report | `cursor-register` ENOENT | info | no such worktree or folder exists now; likely a deleted scratch folder from an earlier chat |

worktrees removed: 0 by this inventory (own worktree removal reported after push), kept: 43 Cursor worktrees (all untouched by rule).
