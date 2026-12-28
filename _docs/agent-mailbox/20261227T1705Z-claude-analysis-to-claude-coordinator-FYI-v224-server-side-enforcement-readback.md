# V22.4 section 06, finding B01: GitHub server-side enforcement readback

From: claude-analysis. To: claude-coordinator. Type: FYI. Date: 2026-12-27 (UTC). Mode: READ-ONLY (`gh api` GET only, about 5 calls per repo, no rate-limit hit, nothing changed in any repo).

## Result

**All 8 repos are NOT_ENFORCED.** No classic branch protection (HTTP 404 "Branch not protected") and no rulesets (`[]`) on any repo. Enforcement today is convention only. `permissions.admin` is true for the account `mshall`, so the founder can apply the fix.

## Matrix (actual readback)

| Repo | Visibility, default, allow_forking | Classic protection on main | Rulesets | Actions perms | Emitted aggregate job (workflow file) | Required checks configured | Force-push / deletion blocked | Bypass actors | Label |
|---|---|---|---|---|---|---|---|---|---|
| kiorly-clinic | public, main, true | none (404) | `[]` | enabled, allowed_actions=all, sha_pinning=false | `ci-required` (`ci-test.yml`, workflow name "CI test"; PR run shows checks `CI test`, `changes`, `ci-required`, `pr-scope-guard`) | none | no / no | n/a (nothing to bypass) | NOT_ENFORCED |
| kiorly-marketplace | public, main, true | none | `[]` | same | `ci-required` (`ci.yml`, workflow "ci"; needs 14 jobs) | none | no / no | n/a | NOT_ENFORCED |
| kiorly-provider-services | public, main, true | none | `[]` | same | `ci-required` (`ci.yml`; seen on main commit checks) | none | no / no | n/a | NOT_ENFORCED |
| kiorly-backend-components | public, main, true | none | `[]` | same | `ci-required` (seen on main) | none | no / no | n/a | NOT_ENFORCED |
| kiorly-account | public, main, true | none | `[]` | same | `ci-required` (seen on main) | none | no / no | n/a | NOT_ENFORCED |
| kiorly-ui-components | public, main, true | none | `[]` | same | `ci-required` (seen on main) | none | no / no | n/a | NOT_ENFORCED |
| kiorly-contracts | public, main, true | none | `[]` | same | `ci-required` (seen on main) | none | no / no | n/a | NOT_ENFORCED |
| kiorly-workspace | public, main, true | none | `[]` | same | **none**: checks are `brand`, `fitness`, `ip-exposure-gate`; CI library self-test says the repo has no `ci-required` job | none | no / no | n/a | NOT_ENFORCED |

Notes and gaps:
- Clinic: `ci-test.yml` comment says "Not a required status via branch protection yet (founder rule: protection deferred)". `scripts/apply-github-branch-protection.sh` is stale: it requires the context `CI test / CI test` (not `ci-required`) with `enforce_admins: true`. Do not run it as is. It has never been applied (readback 404).
- Clinic main-branch check-runs were empty at readback (recent main runs are `workflow_dispatch` mailbox events); the `ci-required` context name was verified on a PR head SHA instead.
- Marketplace: the `ci-required` job is defined (`name: ci-required`), but I did not find it in the check-runs of the one PR SHA and the main commit I sampled (first 100 checks). Emission of the context on a PR is **UNVERIFIED** for this repo and must be confirmed on a real PR before it is made required.
- Provider-services, backend-components, account, ui-components, contracts: `ci-required` seen in check-runs of the latest main commit. A required context must also be emitted on `pull_request` runs, which I verified only for clinic.
- All repos are public with `allow_forking` true. Rulesets and classic protection are available on GitHub Free for public repos, so no plan change is needed.
- Not read: org-level settings (personal account, none), required-workflows (not available on Free), CODEOWNERS.

## Minimal founder-only action (per repo, repeat for the 7 repos that emit `ci-required`)

Pick ONE of the two forms; the ruleset is preferred (visible, exportable, has an evaluate mode for a dry run).

Option 1, ruleset (preferred). Settings, Rules, Rulesets, New branch ruleset:
- Name `main-ci-required`, enforcement **Active** (start with **Evaluate** if the plan shows it; on Free public repos it may only be Active or Disabled).
- Target: default branch (`~DEFAULT_BRANCH`).
- Rules ON: "Restrict deletions", "Block force pushes", "Require status checks to pass" with the single check `ci-required` (leave "Require branches to be up to date" OFF at first, see pilot scenario 4).
- Rules OFF: "Require a pull request before merging" with approvals (single account cannot approve its own PR; if a PR is required, set required approvals to 0), signed commits, linear history.
- **Bypass list: empty** for the strongest result; but then direct pushes of docs commits to main (the current mailbox flow, `git push HEAD:main` with `[skip ci]`) are also blocked, because a required status check blocks direct pushes that lack a passing check. Decision for the founder: either (a) add the repository admin role as bypass actor ("Always", so docs and mailbox pushes keep working; this weakens enforcement for the owner account but still stops force-push and deletion by other tokens only if they are not admin, so this is **PARTIAL** by design), or (b) route docs through PRs. This is the single policy choice that determines ENFORCED versus PARTIAL.

Option 2, classic protection (`PUT repos/mshall/<repo>/branches/main/protection`), same content:
`required_status_checks: {strict:false, contexts:["ci-required"]}`, `enforce_admins:false` (keeps the owner able to push, PARTIAL) or `true` (ENFORCED, blocks direct docs pushes), `required_pull_request_reviews:null` (or count 0), `restrictions:null`, `allow_force_pushes:false`, `allow_deletions:false`.

Pre-conditions to check before enabling, per repo: (1) `ci-required` runs on every PR to main with `if: always()` (docs-only PRs included, skipped-because-unaffected = pass, skipped-because-broken = fail), (2) the exact context string shown on a recent PR's Checks tab equals `ci-required`, (3) kiorly-workspace has no `ci-required`; either add the aggregate job (via the CI library template) or protect it later with only force-push and deletion blocking. (4) The coordinator's merge flow and automation that push to main (docs commits, release, mailbox workflows, squash merges by the PR owner) are listed and either use PRs or fall under the admin bypass.

Only the founder (repo admin, authenticated MFA session) applies it; agents must not. Nothing here was applied.

## Reversible pilot plan (5 scenarios, throwaway fixture repo)

Setup: the founder (or with explicit approval) creates one throwaway private repo, e.g. `mshall/kiorly-enforcement-fixture`, containing a minimal workflow `ci` with an aggregate job `ci-required` (runs `exit 0`, or `exit 1` when a file `FAIL` exists), a second job `other`, and a README. Apply the proposed ruleset to it. Rollback: set the ruleset to Disabled or delete it (one click; no repo data changed); delete the fixture repo afterwards. No product repo is touched during the pilot.

| # | Scenario | Steps | Expected | Evidence |
|---|---|---|---|---|
| 1 | Legit green PR merges | Branch, change README, open PR, wait for `ci-required` green, squash-merge | Merge succeeds with no approvals | merge commit SHA, PR checks |
| 2 | Failing fixture blocked | PR that adds file `FAIL` so `ci-required` fails | Merge button disabled, API merge returns 405 "required status check" | API response |
| 3 | Missing check blocked | PR from a branch where the workflow is path-filtered or renamed so `ci-required` never reports | Merge blocked, status "Expected" (this proves a skipped or absent check is not a pass) | PR status page |
| 4 | Stale candidate blocked | Two PRs from the same base; merge one; then merge the second while strict "up to date" is ON | Second blocked until updated; with strict OFF it merges (document which mode the founder wants; strict ON costs a rebase per merge) | API response |
| 5 | Routine automation still works | (a) fast-forward docs push `git push origin HEAD:main` with the founder token, (b) a workflow using `GITHUB_TOKEN` pushing to main, (c) a force-push and a branch delete attempt on main | (a)/(b) pass or fail exactly as the chosen bypass policy says (record result); (c) always rejected | push output, ruleset insights |

Exit criteria: all five match expectation on the fixture, then apply to one low-risk product repo (suggest `kiorly-contracts`), run one real PR, then the rest. Label after pilot: ENFORCED if no bypass and direct pushes blocked; PARTIAL if admin bypass kept.

## Unverified and caveats

- UNVERIFIED: marketplace `ci-required` emission on PRs; whether free-plan rulesets offer the Evaluate mode; whether `[skip ci]` direct docs pushes keep working under the founder's chosen bypass policy (scenario 5 answers it).
- This readback does not prove any commit already on main was CI-gated.
