# AH-V7: PR throughput and merge queue feasibility (read-only, 2026-12-23)

## Scope
Repos: kiorly-marketplace (MP), kiorly-provider-services (PS), kiorly-clinic (CL), kiorly-workspace (WS), kiorly-backend-components (BC). Addendum 01 section 9 only. About 30 GitHub API calls, no setting changed. Raw data: `scratchpad/ah/v7_*.json`, `v7c_*.json`, `v7r_*.json`.

## Findings (ranked)

1. **Native merge queue is NOT available on this account.** MEASURED: `gh api repos/mshall/<repo>` returns owner.type=`User` (login mshall) and visibility `public` for all five. GitHub docs (fetched 2026-12-23, https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/configuring-pull-request-merges/managing-a-merge-queue): "available in any public repository owned by an organization, or in private repositories owned by organizations using GitHub Enterprise Cloud". Public visibility does not help because the owner is a personal account. The only route is an organisation, which the CI-speed rule bars (zero incremental spend, no organisation). Merge queue also needs a ruleset or branch protection with "Require merge queue", and workflows need a `merge_group` trigger. Neither repo's `ci.yml` has `merge_group` (CODE-READ: MP `ci.yml` lines 2-4 `on: push main, pull_request`; PS lines 6-9 same). Plan name for the user account was not returned by the API (UNVERIFIED); it does not change the conclusion.

2. **No protection of any kind today.** MEASURED: for all five repos `branches/main` `protected=false`, `/rulesets` length 0, `/branches/main/protection` 404. CODE-READ: `_docs/LLM_HANDOFF.md:396-397` (founder, 8 Dec: no main branch protection, direct push; MP protection deleted) and `:311` (no environment protection either). Consequence: `ci-required` is a convention, not an enforced gate. Anyone with write access, including an agent, can merge a red or stale PR or push to main.

3. **Repo merge settings** (MEASURED, repo API): squash allowed on all five; auto-merge allowed on MP, CL, WS, not on PS or BC; delete-branch-on-merge ON only for MP and WS; `allow_update_branch` (the "Update branch" button) is false on all five. Merge practice (CODE-READ, mailbox 20261222T1130Z and others): coordinator merges on the exact green head with `--match-head-commit`. Merge style is mixed (INFERRED from the last 30 commits of main: merge commits "Merge pull request #n" appear in all repos, 15/30 in WS, 5/30 in PS); PS main head is `Merge pull request #51` (MEASURED).

4. **PR metrics (MEASURED, `gh pr list --state merged --limit 60`; commit counts only for the last 30 PRs because GraphQL rejects commits+60)**

| Repo | PRs | Merge window | open-to-merge median / p90 / max (h) | commits per PR (last 30) median / max / PRs with >1 | files median | PR pairs open at the same time / of which share a file |
|---|---|---|---|---|---|---|
| MP | 60 | 19-23 Dec (3.7 d) | 1.58 / 12.9 / 40.0 | 2 / 99 (#465) / 19 | 17 | 259 / 108 |
| PS | 49 (all it has) | 21-22 Dec (1.5 d) | 0.33 / 0.71 / 3.2 | 1 / 5 / 12 | 3 | 31 / 3 |
| CL | 60 | 19-23 Dec (3.1 d) | 0.04 / 0.55 / 4.8 | 1 / 3 / 2 | 1 | 23 / 1 |
| WS | 60 | 20-23 Dec (2.1 d) | 0.04 / 0.06 / 0.6 | 1 / 1 / 0 | 2 | 9 / 0 |
| BC | 60 | 21-22 Dec (1.4 d) | 0.06 / 0.16 / 1.8 | 1 / 3 / 3 | 3 | 15 / 4 |

   Throughput is about 16 merged PRs/day on MP, 33/day on PS, 19/day on CL (60 or 49 PRs over the window). Only MP shows real contention: 108 of 259 concurrent pairs touch the same file. The recurring collision files (MEASURED, count of merged PRs touching them): `Docs/recovery/naming-inventory.json` 18, `apps/api/prisma/schema.prisma` 16, `NAMING_INVENTORY.md` 15, `apps/api/package.json` 13, `apps/api/src/app.module.ts` 11, `boundaries/classification.json` 10, `boundaries/table-database-map.json` 9. Most of these are generated (regenerate, never hand-merge, per AGENTS.md). Three MP PRs had a non-main base (stacked).

5. **Re-runs and failures (MEASURED from the last 100 workflow runs per repo; "needed rebase" is INFERRED, not measured)**
   - MP: 45 `pull_request` ci runs over only 4 head branches (11.2 runs/branch, max 37); 25 failed, 15 cancelled (cancel-in-progress for PRs is by design). 2 of 4 branches went red then green. Main push runs: only 2 (both success); the other main merges appear to be `[skip ci]`/deploy-only (48 "Deploy to kx-test" workflow_run skipped). INFERRED: the long-lived #465 branch accounts for most re-runs, caused by repeated pushes and main moving. No direct data on how many were rebase-induced.
   - **PS: main is red.** 37 of 38 `push` runs on main concluded `failure`, 47 of 56 PR ci runs failed, 0 branches went red-to-green. Latest main run 51189030546 failed in jobs `no-copies` and `ci-required` only (MEASURED). So PS merges have been going in on red, which confirms finding 2 (nothing enforces the gate). Merge-candidate failure rate in PS is therefore about 84% (47/56 runs) but it is a standing baseline failure, not flake. Needs an owner (not this task).
   - CL: 46 PR runs, 0 failed, 7 cancelled. BC: 52 PR runs, 0 failed. WS: 44 PR runs, 0 failed, 1 run per PR (no re-run at all).
   - Repeated CI due to main moving: not measurable from run lists alone (no `base_sha` recorded). Closest proxy: runs per branch (MP 11.2, others 1.0-1.4). UNVERIFIED for any claim stronger than "MP is the only repo with meaningful re-run volume".
   - Stale verification risk: MP PR CI runs on the GitHub merge ref (`pull_request` event), so it validates the PR merged with main as of the run start. If main moves afterwards the green result covers a different candidate. `--match-head-commit` guards only the PR head, not the base (CODE-READ: gh docs semantic; the mailbox use is for head only).

## Safest cost-effective equivalent (no org, no paid plan, no repo setting change)

A documented, script-backed **serialized merge protocol**, run by one merger role (the coordinator or a `scripts/merge-train.sh` run by that role), per repo, one train at a time:

1. **Prepare in parallel (free).** Authors keep working on their own branch and worktree. PR CI runs as today with PR cancel-in-progress. Authors never merge into main themselves while a train is active (the repo-wide rule "PR owner merges" stays for repos with no active train and with no changed-path overlap).
2. **Eligibility.** A PR joins the train only when: not draft, base is `main` (stacked PRs wait for the parent), the head SHA has all required checks success (`ci-required`, for MP also `two-service` once it is made required), no CHANGES_REQUESTED, and no file in the claims table held by another agent.
3. **Overlap detection by changed-path intersection.** `gh pr diff --name-only` for each candidate. Two candidates whose path sets intersect, or both touch a generated-file family (naming inventory, OpenAPI, flag catalogue, lockfiles, Prisma client), are not batched; they merge one at a time in dependency order (stack parent first, then smallest diff first, then oldest). Disjoint candidates may be batched (up to 3 on MP, up to 5 elsewhere; start at 1 and raise only with evidence). Shared hand-written files (`app.module.ts`, `schema.prisma`) always serialize.
4. **Update step, never force-push.** If the candidate's base is behind `origin/main`: the author or merger merges `origin/main` into the branch (normal merge commit; `gh pr update-branch` with the expected head, which is non-force and works without settings changes via the API even though the button flag is false: UNVERIFIED, test on a throwaway PR first). Regenerate generated files with the repo script. Never rewrite another agent's branch: if the owner is another agent, send a mailbox REQUEST (4 h default) instead.
5. **Re-validate the real candidate.** After the update push, wait for CI on the new head (cheap-first, change detection already exists). Record `base_sha` (main tip) and `head_sha` in the train log. Merge only if `main` tip still equals the recorded `base_sha` at merge time; otherwise go back to step 4. This is the property native queue gives (CI on the actual merge result); here the single-merger serialization plays the lock.
6. **Merge command.** `gh pr merge <n> --squash --match-head-commit <head_sha>` for MP, CL, BC, PS (choose one style per repo and write it down; today it is mixed). Never merge on a green result from an older head or older base. Never use `--admin`, never skip a required check, never `[skip ci]` on a PR that changes code (docs-only PRs keep the existing change-detection skip, which counts as pass).
7. **Batch isolation.** For a batch of N disjoint PRs, merge them sequentially but validate the final main with the post-merge main CI run. If main CI goes red: stop the train, bisect by the train log (revert the last-merged PR first, with a revert PR, not a force-push), re-queue the culprit as a single. A batch never contains a PR with a known red or flaky check.
8. **Post-merge.** Main CI must finish (class B never cancelled) before the next batch starts when the batch touched `apps/api`, schema, or deploy paths; otherwise next train may start immediately. Update the mailbox (one event per train, not per PR) and delete the merged branch (set manually or via `gh pr merge --delete-branch`).
9. **Workflows to prepare now (additive, optional, no cost).** Add `merge_group:` to `on:` in MP and PS `ci.yml` so the same workflows run unchanged if an org-owned repo or ruleset ever becomes possible; keeps "branch-protection compatibility" required by section 9. Add a read-only `scripts/merge-train-plan.sh` that prints overlap groups and eligibility (no mutation).

## What cannot be enforced without branch protection or rulesets
- A required `ci-required` / `two-service` check. Today a red merge is possible and demonstrably happens (PS main red 37/38).
- Blocking direct pushes or force-pushes to main, and requiring a PR.
- "Require branch up to date before merging" (strict status checks): only the single-merger convention approximates it.
- Dismissal of stale approvals, required reviewers, CODEOWNERS enforcement.
- Rule enforcement against an agent that ignores the protocol (the train is process, not a lock).
- Native merge queue: needs an organisation (finding 1), not just protection. Rulesets and branch protection themselves are free on public repos of a personal account, so the founder gate (deferred to after launch) is the only blocker for items above, except the queue.

## Risks
- A single merger is a throughput bottleneck on MP at about 16 PRs/day with one slow, large branch (#465 has 99 commits); limit by batching only disjoint paths.
- `gh pr update-branch` needs write access and can conflict on generated files; resolve by regenerate, not by `--ours/--theirs`.
- Protocol relies on every agent following it; PS main already red shows gates are advisory.
- Post-merge main CI on MP is mostly skipped (`[skip ci]` merges, 2 push runs vs 60 PRs merged): the real merge result is therefore often unvalidated. This is an UNVERIFIED reading of the run list; confirm whether `[skip ci]` is used on code PRs.

## Recommended next actions
| # | Action | Owner | Priority |
|---|---|---|---|
| 1 | Write the merge-train protocol into `_docs/agent-mailbox/README.md` or a new doc, and nominate the single merger per repo | Claude coordinator | P0 |
| 2 | Triage PS main red (`no-copies` job failing on main since 21 Dec) before any further PS merges | PS owner (DeepSeek / Claude) | P0 |
| 3 | Measure `[skip ci]` use on MP merges and whether post-merge main CI covers the merged tree | Claude (AH-V7 follow-up) | P1 |
| 4 | Read-only `scripts/merge-train-plan.sh` (overlap by changed paths, eligibility, stack order) | Claude | P1 |
| 5 | Add `merge_group` trigger to MP and PS workflows (additive, inert today) | CI owner | P2 |
| 6 | Fix merge style per repo (squash everywhere) and enable delete-branch-on-merge on PS, CL, BC (needs founder OK, it is a repo setting) | Founder decision | P2 |
| 7 | Founder decision after launch: add a ruleset requiring `ci-required` plus up-to-date branch on public repos (free); native queue only if an org is ever approved | Founder | P1 after launch |
| 8 | Reduce collisions on generated MP files (naming inventory, boundaries JSON) by regenerating at merge time in the train instead of per PR | MP owner | P1 |

## Open questions
- Does the founder allow enabling a ruleset on one pilot repo (e.g. kiorly-workspace, 0 file overlaps) as a trial before launch, given the "no branch protection until after launch" rule?
- Is `[skip ci]` allowed on MP code merges, or only on docs/mailbox merges?
- Which agent is the single merger for PS, BC, CL (today: author merges per standing rule)?
- Does `gh pr update-branch` work on these repos with the current token scope (not tested; no write calls allowed in this task)?
