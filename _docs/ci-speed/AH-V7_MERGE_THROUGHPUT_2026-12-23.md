# AH-V7 — Merge queue and PR throughput audit and strategy (23 Dec 2026)

**Owner:** claude (W73) · **Reviewer:** deepseek · **Scope:** docs only. No repo setting, branch protection, ruleset, visibility or billing was changed. Labels: MEASURED (gh, 23 Dec ~16:00Z), ESTIMATE (derived), DOC-READ (GitHub documentation, not exercised), UNVERIFIED.

## 1. What the plan really allows

| Capability | Finding | Label |
|---|---|---|
| Account | All 16 audited Kiorly repos are owned by the personal user `mshall` (owner type `User`), all public | MEASURED |
| GitHub merge queue | Offered only on organisation-owned repos. Not available on a personal-account repo, public or private. Moving to an org is an account/billing/visibility-adjacent change: not recommended, needs the founder | DOC-READ |
| Branch protection / rulesets | Reachable on these public repos (`branches/main/protection` answers 404 "not protected", `rulesets` answers `[]`; a plan block would answer 403). Currently NONE on kiorly-clinic. So a red or stale PR can be merged by anyone with write access | MEASURED |
| Auto-merge | `allow_auto_merge=true` on Clinic. It only waits for checks if a protection/ruleset requires them; without one it merges immediately | MEASURED + DOC-READ |
| Update branch | `allow_update_branch=false` (only the "always suggest" UI setting). The update-branch API/button works regardless | DOC-READ |
| Merge methods | squash, merge commit, rebase all allowed; `delete_branch_on_merge=false` | MEASURED |

Founder decision 20 Dec: branch protection deferred until after launch. This audit keeps it deferred (section 6).

## 2. Throughput (MEASURED, PRs merged 16 Dec 16:00Z to 23 Dec 16:00Z, open to merge)

940 PRs merged in 7 days across 16 repos. All repos together: P50 0.28 h, P95 8.4 h.

| Repo | Merged/7d | per day | P50 h | P95 h | under 1 h | Open now | Oldest open h | Open red | Open DIRTY |
|---|--:|--:|--:|--:|--:|--:|--:|--:|--:|
| workspace | 267 | 38.1 | 0.06 | 5.4 | 230 | 6 | 6 | 1 | 0 |
| clinic | 189 | 27 | 0.38 | 2.1 | 166 | **15** | 17 | 2 | 0 |
| marketplace | 165 | 23.6 | **1.92** | **11.9** | 58 | 6 | 12 | 1 | 0 |
| backend-components | 91 | 13 | 0.08 | 1.6 | 86 | **11** | 2 | 0 | 0 |
| provider-services | 58 | 8.3 | 0.34 | 8.7 | 50 | 9 | 56 | **7** | 1 |
| radiology | 29 | 4.1 | 0.24 | 18.5 | 21 | 3 | 69 | 0 | 0 |
| pharmacy | 24 | 3.4 | 0.32 | 4.1 | 16 | 2 | 98 | 1 | 1 |
| account | 24 | 3.4 | 0.80 | 26.6 | 12 | 2 | 2 | 0 | 0 |
| dental | 23 | 3.3 | 0.30 | 21.5 | 14 | 1 | 2 | 1 | 0 |
| lab | 21 | 3 | 0.80 | 7.0 | 12 | 2 | 98 | 1 | 1 |
| ui-components | 13 | 1.9 | 0.93 | 5.2 | 7 | 3 | 68 | 0 | 0 |
| business-mobile, contracts, migration-hub, patient-identity, pay-contract | 36 | 5.6 | 0.03 to 0.75 | 0.9 to 34.5 | 30 | 8 | 95 | 0 | 0 |

"Red" = at least one FAILURE in the rollup on the open PR. 52 open PRs in total; 3 DIRTY (6%).

## 3. Delay reasons and churn (MEASURED unless stated)

- **CI wall time versus time-to-merge (marketplace):** PR CI P50 19.4 min (CI_SPEED_LOG) against merge P50 115 min. About 95 min per PR is not CI wall (ESTIMATE): reruns after red, merge-ins of main, and waiting for a merger.
- **Marketplace PR run outcomes, last 100 runs:** 41 cancelled (superseded pushes), 33 failure, 25 success. Clinic, same sample: 14 cancelled, 11 failure, 74 success.
- **Main merged into PR branches (last 21 Dec to 23 Dec merged PRs, up to 40 per repo):** marketplace 9 of 27 PRs (33%), 19 merge-in commits, average 7.2 commits per PR; provider 4 of 40; clinic 3 of 40; backend-components 1 of 40. Every marketplace push costs a PR run of about 19 min wall and about 149 runner-min (CI_SPEED_LOG); 19 merge-ins is up to roughly 47 runner-hours in 27 PRs (ESTIMATE, upper bound, some runs cancelled early).
- **Conflicts:** 3 of 52 open PRs DIRTY (lab, pharmacy, provider #63); 0 conflict/rebase wording in sampled commit headlines. Conflict frequency is low; stale-base conflicts are not the main cost.
- **Main moving:** commits on main in 7 days: clinic 984, marketplace 399, backend-components 103, provider 91 (includes direct docs pushes). With no "require up to date" rule, main moving does not force re-runs by itself; only agents who merge main in do.
- **Stacked bases:** backend-components has 4 of 11 open PRs on stack bases (`w64/messaging-adapter-contract`: #97, #100; `claude/w65-confirm-concurrency`: #103, #104); 10 of 11 are CLEAN. Marketplace merged 4 PRs into non-main bases in 7 days, ui-components 1. Because `delete_branch_on_merge=false`, a child whose parent was merged stays pointed at the old branch and would merge there, not into main.
- **Auto-merge usage:** 0 of 147 sampled merged PRs used it (no protection to wait on).
- **Reviews:** waiting for human review is not a measured delay: PRs are merged by their owner or the coordinator.

## 4. Ranked bottlenecks

| # | Bottleneck | Evidence | Label |
|--:|---|---|---|
| 1 | provider-services: `main` red 17 of 18 recent runs; 7 of 9 open PRs red on the same checks (`no-copies`, `ci-required`); PR #1 is 56 h old. Root cause not diagnosed here (job log empty at audit time). One shared failure blocks the whole repo, and without protection PRs may merge red anyway | | MEASURED; cause UNVERIFIED |
| 2 | marketplace PR cost and churn: merge P50 1.92 h / P95 11.9 h, 41% of PR runs cancelled, 33% of PRs merge main in, 19 min CI | | MEASURED |
| 3 | Backlog over the 10-open threshold: clinic 15 (10 with mergeability UNKNOWN, i.e. checks still pending), backend-components 11 (10 CLEAN and waiting) | PR backlog rule applies | MEASURED |
| 4 | Stack chains (backend-components #96 to #104; marketplace stack branches): order dependency and base retargeting hazard | | MEASURED |
| 5 | Orphans: lab, pharmacy, migration-hub, pay-contract, radiology, ui-components open PRs 68 to 98 h old, no owner activity | | MEASURED |
| 6 | No merge gate on red or stale head (no protection) and no auto-merge: correctness depends on the merger following the checklist | | MEASURED |
| 7 | Clinic `main` push deploys; docs `[skip ci]` pushes and code merges share one main, so deploy ordering depends on discipline | AGENTS.md rule | DOC-READ |

## 5. Recommended strategy (works inside the plan, no setting changes)

**5.1 Serial merge lane per repo, run by the coordinator (or a named lane owner).** Lanes only where needed: marketplace, clinic, provider-services, backend-components. Everywhere else the PR owner merges as today. One merger per repo at a time; the lane owner records the merge in the mailbox. This also serialises Clinic deploys (one deploy at a time).

**5.2 Queue order by unblock value (highest first):**
1. A fix for a red `main` or a red shared gate (provider `no-copies` first).
2. Stack bases and any PR others depend on (claims table, PR body "Stack:" line).
3. PRs that change generated or shared hand-written files (OpenAPI, inventories, `app.module.ts`, schema, registries): merge early so everyone regenerates once.
4. Code PRs, smaller diff first, oldest first on ties.
5. Docs-only `[skip ci]` PRs last in the window (zero CI; merging them does not disturb others).
Batch: process the whole lane in one pass, re-reading `git fetch` and open PR states at pass start and after each merge.

**5.3 Auto-update-branch policy: default OFF.** Do not merge main into a PR just because main moved. Merge main in only when (a) the PR is DIRTY, (b) its changed paths intersect paths changed on main since its merge base (`git diff --name-only $(git merge-base HEAD origin/main) origin/main` against the PR file list), or (c) a generated file needs regeneration. Limit to one merge-in per PR, done when the PR is otherwise ready. Revisit only if post-merge `main` failures attributable to a stale base reach 5% of merges per repo over 7 days (not measured today, UNVERIFIED). Expected gain: removes most of the 19 marketplace merge-in runs (ESTIMATE up to about half).

**5.4 Stack procedure (no extra runs where avoidable):**
1. Declare the stack in each PR body: `Stack: #A (parent) -> #B -> #C`, base branch names.
2. Merge bottom-up, each on exact-head green, `gh pr merge N --match-head-commit <sha>`. Use `--merge` (merge commit) for a stack parent so the children's commits stay reachable; squash only when the children will be rebased.
3. Cheap-CI repos (backend-components, about 2.7 min): after the parent merges run `gh pr edit <child> --base main`, one `git merge origin/main` into the child (one run), then merge. Never merge a child while its base is a stale branch.
4. Expensive-CI repos (marketplace, 19 min): collapse instead. Merge each child into the top stack branch in order (each already green on its own base), then run CI once on a single PR to main and merge once. N retargeting runs become one.
5. Never force-push; never retarget a child before the parent is merged and verified on main.

**5.5 `merge-readiness` checklist (paste in the PR or run before merging):**
- [ ] Head SHA read just now (`gh pr view N --json headRefOid`), and the required checks are green on exactly that SHA (`ci-required` aggregate; skipped-as-unaffected counts as pass, skipped-as-broken is fail).
- [ ] `mergeStateStatus` CLEAN (not DIRTY, not UNKNOWN); base is `main`, or the declared stack parent merged first.
- [ ] Generated files regenerated after the last merge-in; no hand-merge of shared files; claims and migration prefix respected.
- [ ] PR owner or coordinator is the merger; no other agent's open claim on the same paths.
- [ ] Clinic: code PR squash title carries `[skip ci]` and deploys go through `Deploy to AWS`, one at a time; docs PRs `[skip ci]`.
- [ ] Merge with `gh pr merge N --squash|--merge --match-head-commit <sha>`.
- [ ] After merge: main CI result checked, branch and own worktree removed, claim row and mailbox FYI updated (`mailbox-notify.sh --via-bot`).

**5.6 Backlog rule execution:** at 10 or more open PRs the lane owner runs one pass (5.2 order) before any new PR in that repo is started by agents on the same paths. Orphans older than 48 h with no owner activity get a mailbox REQUEST (4 h default deadline), then are closed or adopted by the lane owner, never silently deleted.

**5.7 Immediate actions (all within current authority):**
1. provider-services: diagnose and fix `no-copies` first; then run the lane over #54, #58, #63, #65 to #68.
2. backend-components: merge #95, #96, #98, #99, #101, #102 (CLEAN, base main) as one pass, then stacks #97 and #100 after the w64 base, #103 and #104 after the w65 base.
3. clinic: one lane pass when the 10 pending checks finish.
4. Orphans (lab, pharmacy, migration-hub, pay-contract, radiology, ui-components): mailbox REQUESTs to the authors.

## 6. Needs founder approval (nothing here was done)

| Item | Why | Rollback |
|---|---|---|
| Branch protection or a ruleset requiring `ci-required` on `main` per repo (free on public repos) | Stops red merges, makes auto-merge safe; conflicts with the 20 Dec "deferred until after launch" decision | Delete the protection via the API or the settings page |
| Turn on `delete_branch_on_merge` | GitHub then retargets child PRs of a merged parent automatically | Switch the setting off |
| Use auto-merge (needs the first item) | Removes merger latency | `gh pr merge --disable-auto` per PR |
| Move repos to an organisation to get a native merge queue | Account, ownership and billing change; the serial lane gets most of the benefit | Not applicable; not recommended now |

## 7. Rollback of this strategy

It is process and documentation only. To roll back: revert this file's commit and the TRACKER row; agents return to the existing rule (owner merges on exact-head green with `--match-head-commit`). Nothing in GitHub settings was touched.

## 8. Re-measure

Re-run the same single pass in 7 days: per repo merged count, P50/P95, open count and age, share of PRs with merge-in commits, cancelled-run share. Target: marketplace merge P50 under 1 h, merge-in share under 15%, no repo with 10 or more open PRs for more than one lane pass, provider `main` green.
