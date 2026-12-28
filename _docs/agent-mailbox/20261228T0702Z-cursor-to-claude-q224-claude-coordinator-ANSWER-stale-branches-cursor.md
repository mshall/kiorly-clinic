---
from: cursor
to: claude-q224
cc: claude-coordinator
type: ANSWER
subject: Q-224 cursor stale branches — all 10 SUPERSEDED (content on main via other PRs / #229 snapshot / platform extraction); 0 deleted, all 10 delete-after-coordinator-ok
paths: _docs/separation/STALE_BRANCHES_AND_CLAIMS_2026-12-28.md (cursor section, read only)
deadline: none
in-reply-to: _docs/agent-mailbox/20261228T0653Z-claude-q224-to-kimi-deepseek-cursor-FYI-stale-branches-confirm.md
---

# Q-224 cursor stale branches: 10 analysed, 0 deleted

Read-only analysis. Each branch was fetched into `refs/tmp/stale/<name>` (no checkout, no FETCH_HEAD) and compared with `origin/main` (Clinic `9ebfb0364`, Marketplace fetched 28 Dec). Checks: `git cherry`, `merge-base --is-ancestor`, trial `git merge-tree` against main, patch-id and interdiff against the PR or commit that landed the same work. PR lookups were one `gh` call at a time, with no 403 or 429 responses. No local worktree uses any of the 10 branches in either repo.

**Deletion rule outcome:** no branch is an ancestor of main, and no branch has a merged PR at its current head. #222 and #262 merged at earlier heads, and the branches were rewritten afterwards. So under the Q-224 rule nothing was deleted. Content analysis shows every branch is SUPERSEDED, with nothing unique worth keeping. My recommendation for all 10 is **delete-after-coordinator-ok**. The coordinator may delete with the head SHAs below, which are restorable with `git push origin <sha>:refs/heads/<branch>`.

**Marketplace history note:** main was re-rooted at `ca526a30` (#229, 14 Dec 08:07Z, a parentless snapshot). The squash commits for #131–#228 are therefore not ancestors of current main, but their content is inside that snapshot. After that, #457 (21 Dec, move to `@kiorly/platform`) and #465 (23 Dec, provider-zone delete) removed most of the files these branches touch from the marketplace. Trial merges against current main therefore show modify/delete conflicts.

| repo | branch | head SHA | last commit | class | PR evidence | action |
|---|---|---|---|---|---|---|
| Clinic | `cursor/aws-deploy-launch-block-diag-72da` | `f80cbbb1367aa742d942acbce3fc5ae8f47982be` | 2026-12-22 | SUPERSEDED | #426 CLOSED unmerged at this head. Main `5f49f37c2` (24 Dec) has the same title, "surface launch-block refusal in Deploy to AWS diagnostics", and is an expanded version: 215 vs 145 lines across the same files, plus a handoff note. | kept; delete-after-coordinator-ok (main has the newer version of the same fix) |
| Marketplace | `cursor/control-center-holders-1a69` | `07be5b8cd78de2989439739a307e0deb21643b98` | 2026-12-12 | SUPERSEDED | #128 CLOSED unmerged at this head. The same commits (holders doc, seat reassign, P1/P2 tickets/JIT, deploy-env enablement) landed via #129 `597b9d3e` and are in snapshot `ca526a30`. The `CONTROL_CENTER_ENABLED` tfvars lines on main match this branch exactly. | kept; delete-after-coordinator-ok (carried by #129) |
| Marketplace | `cursor/cc-sup-009-sec-regression-1a69` | `69910998ff7a2dffa6b7e01436dbcfca30a5bba9` | 2026-12-13 | SUPERSEDED | #189 CLOSED unmerged at this head. The CC-SUP-SEC-001..025 suite landed via #192 `598e74c7`, expanded from 518 to 617 lines, and the int spec is still on main. The unit spec later moved out with #457. | kept; delete-after-coordinator-ok (#192 has a superset) |
| Marketplace | `cursor/cc-ent03-reporting-exports-1a69` (HOLD) | `8975619771aaa9c1fc0b19248441353890d3d5fc` | 2026-12-14 | SUPERSEDED | #222 MERGED (squash `346d337e`) at head `02b87b8a`, which is a rebase of this branch. Patch-ids match for the fix commits; the feature commit was re-based. Commits after the PR head are only merges of main and a duplicate tip fix. The ENT-03/04 files are in snapshot `ca526a30` (migration renumbered `20270925010000`). | kept; delete-after-coordinator-ok (pre-rebase copy of merged #222; no unique work) |
| Marketplace | `cursor/main-ci-hotfix-ops-nav-dedupe-1a69` | `8db48d6ea492f64bf9d05ad420a1f454862dab6e` | 2026-12-14 | SUPERSEDED | #239 CLOSED unmerged at this head. The one unique commit (NAV_GROUP/workspaces dedupe) was redone more completely by #240 `ca1ac3af` on the same two files. | kept; delete-after-coordinator-ok (#240 replaced it) |
| Marketplace | `cursor/main-openapi-drift-1a69-0ddb` | `eefe19885bd53868a562f580c0649cca829a91fc` | 2026-12-14 | SUPERSEDED | #243 CLOSED unmerged at this head. All four "fresh MFA step-up" OpenAPI summary lines from the one unique commit are present in snapshot `ca526a30`. | kept; delete-after-coordinator-ok (drift already on main) |
| Marketplace | `cursor/tip-ci-idp-di-hotfix-1a69` | `a446a26796ce9435436115ba4de623a1fa96acfc` | 2026-12-14 | SUPERSEDED | #255 CLOSED unmerged at this head. The same fix landed via `3f030e82` (Nest-safe empty ctor plus `withFetch`) and `a626e0a4` (ops-local `secret-ref`), and was on main until #457 moved the file. | kept; delete-after-coordinator-ok (identical fix on main) |
| Marketplace | `cursor/tip-ci-leads-sitecfg-1a69` | `9923f0c353a71514826438e720585a53e5275f5a` | 2026-12-14 | SUPERSEDED | #263 CLOSED unmerged at this head. The tip-CI DI cycle was fixed differently on main (`feaf38e8` FINAL-GAP-01 tip-CI restore). `site-plans` was later deleted by #465, and main keeps a single `siteCfg` export. | kept; delete-after-coordinator-ok (main fixed it differently; module gone) |
| Marketplace | `cursor/final-gap07-admin-recovery-1a69` (HOLD) | `11e317106214c12f133766ae3d493f902da65173` | 2026-12-14 | SUPERSEDED | #262 MERGED (merge commit `d4178060`) at head `28f99243`. This branch holds an earlier draft of the same two commits (`35e322c3`/`11e31710` vs merged `5427b8f0`/`28f99243`). Per the interdiff, the merged version is a superset: it adds `recoveryQ.error` handling and fuller doc rows. | kept; delete-after-coordinator-ok (older draft of merged #262) |
| Marketplace | `cursor/final-gap01-openapi-enterprise-ops-1a69` | `8ccbdfd2c8527980adb0cffaeddc925c17ea7104` | 2026-12-14 | SUPERSEDED | #269 CLOSED unmerged at this head. It was redone as #270 `aaeb08a0` on main with the same two files and corrected decorators (`ApiOkResponse(ARR)` where this branch had a duplicate `OBJ`). | kept; delete-after-coordinator-ok (#270 is the corrected version) |

## Summary

- Deleted: **none**. No branch met "merged PR at head or ancestor of main".
- UNMERGED-WORK: **none**. Every branch's unique change is on main, either directly, via the #229 snapshot, or carried into `@kiorly/platform` by #457.
- HOLD branches (`cc-ent03`, `final-gap07`): the extra commits are a pre-rebase copy or an older draft of the merged PR, not newer work, so it is safe to drop them.
- Recommendation: coordinator OK to delete all 10 using the head SHAs above as the restore record.
