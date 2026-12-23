# Branch protection stage 2 plan (W95, 24 Dec 2026)

**Status:** PLAN + READ-ONLY MEASUREMENT. Nothing was applied to any repo by this work; `apply.sh` ran in its default dry-run mode only. Extends `BRANCH_PROTECTION_ROLLOUT.md` (W75). Founder decision 12.
**Labels:** MEASURED = `gh api` / `gh run list` / shallow clone of the repo on 24 Dec 2026. CODE-READ = workflow files read. DOC-READ = GitHub documentation, not exercised. UNVERIFIED = not run live.
**Scope:** all public Kiorly delivery repos except Clinic, provider-services, workspace, marketplace, shall-control-center (excluded for now) and the already protected pilot `kiorly-pay-contract`. Private repos stay unavailable (zero-spend rule).
**Pilot state (MEASURED 24 Dec):** `kiorly-pay-contract` main has required check `ci-required` (Actions app), strict false, enforce_admins false, force push off, deletions off.

## 1. Eligibility (12 candidate repos)
Criteria (all CODE-READ unless noted): A aggregate job named `ci-required`; B `if: always()`; C no `paths`/`paths-ignore` on the workflow that defines it; D docs-only semantic (skipped heavy jobs pass only when the change is docs-only; skipped otherwise fails); E aggregate `needs` lists every other job in the workflow; F check reported by the Actions app on the main head (MEASURED by `apply.sh` preflight); G last 20 runs of the CI workflow on main (MEASURED; deploy/other workflows listed separately); H average duration of successful PR runs (MEASURED, last 20 PR runs of the repo, minutes).

| Repo | A/B/C/E | D docs-only | F | G main CI (last 20 runs) | H avg PR min | PR runs last 20 | Verdict |
|---|---|---|---|---|---|---|---|
| kiorly-patient-identity | ok | yes, narrow `*.md` | yes | 16/16 success | 11.9 | 9 ok, 1 fail, 1 cancel | **ELIGIBLE** |
| kiorly-migration-hub | ok | yes | yes | 12/13 (1 failure) | 5.1 | 18 ok, 1 fail, 1 cancel | **ELIGIBLE** |
| kiorly-contracts | ok | yes | yes | 19/20 (1 failure) | 8.6 | 17 ok, 2 fail, 1 cancel | **ELIGIBLE** (2 PRs open now) |
| kiorly-backend-components | ok | yes, fail-safe (`changes` must succeed) | yes | 20/20 | 43.0 | 18 ok, 2 cancel | ELIGIBLE (slow PR runs) |
| kiorly-business-mobile | ok | yes | yes | 19/20 (1 cancel) | 12.5 | 15 ok, 4 fail, 1 cancel | ELIGIBLE (PR filter `branches: [main]`) |
| kiorly-ui-components | ok (custom script aggregate) | **none**: every PR runs the full suite | yes | 14/14 | 24.3 | 15 ok, 4 fail, 1 cancel | ELIGIBLE (no docs shortcut) |
| kiorly-lab | ok | yes | yes | 5/5 | 18.2 | 11 ok, 7 fail, 2 cancel | ELIGIBLE, WATCH (35% PR failures) |
| kiorly-pharmacy | ok | yes | yes | 4/5 (1 failure) | 16.2 | 15 ok, 5 fail | ELIGIBLE, WATCH |
| kiorly-radiology | ok | yes, very narrow (root README/CHANGELOG/meta only) | yes | 4/4 (2 deploy failures are another workflow) | 28.0 | 20 ok | ELIGIBLE |
| kiorly-dental | ok | yes, very narrow | yes | 4/4 (same note) | 21.1 | 19 ok, 1 fail | ELIGIBLE |
| kiorly-account | ok | yes | yes | 5/5 | 20.1 | 14 ok, 4 fail, 2 cancel | ELIGIBLE, SENSITIVE (identity provider) |
| kiorly-legacy-backend | **none** (only `deploy.yml`, no PR CI, no runs) | n/a | n/a | no runs | n/a | none | **NOT ELIGIBLE** |

Other `kiorly-legacy-*` repos and personal repos: out of scope, not examined.

### 1.1 Blockers and fixes
| Repo / topic | Exact blocker or risk | Fix proposal | Hard blocker? |
|---|---|---|---|
| kiorly-legacy-backend | No `ci-required`, no PR workflow | Leave unprotected (legacy, no delivery) or archive; do not add CI just for protection | yes (skip) |
| ALL repos: `[skip ci]` on a PR head commit | A commit message containing `[skip ci]` on the PR head suppresses the `pull_request` workflow (DOC-READ), so `ci-required` never reports and the PR is blocked until an admin bypass | Policy: no `[skip ci]` in commits of PR branches in protected repos; docs-only PRs rely on the docs-only classifier (check (a) proved it, about 3 min). `[skip ci]` stays allowed in the squash TITLE of the merge into main (no required check on main push). Proof (e), section 3.4. `visual-update-baselines.yml` (ui-components) commits `[skip ci]` to a PR branch: after protection the PR head would have no check; change its message (drop the token) before stage 2 | yes, until the policy is in the agent rules |
| lab, pharmacy | 35% / 25% PR failure rate; pharmacy had 1 failing main CI run in the last 5 | Not a protection blocker (failing PRs simply do not merge). Pre-condition at apply time: last 3 main CI runs green (`gh run list -R ... --branch main --workflow CI --limit 3`) | no |
| business-mobile, lab, pharmacy | `pull_request: branches: [main]`: a PR targeting a stack branch gets no CI | Stacked PRs stay unprotected (protection is on main only); the final PR into main runs the full check. Keep the rule "merge stack to main only via a PR to main" | no |
| radiology, dental | Aggregate action pinned at another workspace SHA than the other repos; docs-only is very narrow so most docs PRs run the full suite (about 20 to 28 min) | Align the pin at the next CI library bump; widen docs regex later (no gate weakening: classifier test stays). ROLLOUT doc still says "AH-D-E lists N: stale" | no |
| ui-components | No docs-only shortcut (24 min for a typo); `visual.yml` has a `paths` filter | `visual.yml` is not required: never add it as a required check. Optional: add the shared `changes` job. | no |
| account | Sensitive (identity provider, deploys to kx-test) | CODEOWNERS exists; stage last; keep `require_code_owner_reviews` false in stage 2 | no |
| backend-components | PR runs 43 min | Auto-merge waits longer; accept, or shard (W47) | no |
| `ci-aggregate-selftest.yml` (radiology, dental), `infra-plan.yml` (account, lab, pharmacy) | `pull_request` with `paths`: they may not report | Not part of `ci-required`; must never be added to the required list (section 4) | no |

## 2. Dry-run of `apply.sh` for the 3 best candidates (read-only)
Ranking: main CI success rate, fail-safe aggregate, PR duration, blast radius (no deploy path, no PHI): 1 patient-identity, 2 migration-hub, 3 contracts. Command: `scripts/branch-protection/apply.sh --repo mshall/<repo>` (default dry-run; the script was read first: only `gh api` GETs and `echo` in this mode; `--apply` is the only write path; no flag was passed). Exit 0 for all three.

Per-repo preflight output (MEASURED 24 Dec):
| Field | patient-identity | migration-hub | contracts |
|---|---|---|---|
| private | false | false | false |
| default_branch | main | main | main |
| admin permission | true | true | true |
| `allow_auto_merge` now | false | false | **true** |
| `delete_branch_on_merge` | true | **false** | true |
| `ci-required` on main head, app id | 15368 | 15368 | 15368 |
| `ci-required` defined in | ci.yml, `if: always()`, no paths | same | same |
| current protection | none (`protected:false`) | none | none |
| extra planned write | `PATCH allow_auto_merge=true` | `PATCH allow_auto_merge=true` | none (already on) |

The PUT payload printed is byte-identical for the three repos (only the URL differs) and identical to the pilot payload:
```json
{
  "required_status_checks": {"strict": false, "checks": [{"context": "ci-required", "app_id": 15368}]},
  "enforce_admins": false,
  "required_pull_request_reviews": {"required_approving_review_count": 0, "dismiss_stale_reviews": true,
                                    "require_code_owner_reviews": false, "require_last_push_approval": false},
  "restrictions": null, "required_linear_history": false, "allow_force_pushes": false, "allow_deletions": false,
  "block_creations": false, "required_conversation_resolution": false, "lock_branch": false, "allow_fork_syncing": true
}
```
Payload diff between repos: none. Differences are only the two preflight lines above (auto-merge now, `delete_branch_on_merge` on migration-hub) and the "planned PATCH" line. Observation: migration-hub has `delete_branch_on_merge` false (stale branches stay after merge); not a protection setting, change only with the owner's OK.

## 3. Proof (c): force push and deletion are blocked (design, not executed)
### 3.1 What W75 proved and what is missing
The pilot test used an empty SHA, so the 4xx may have come from the invalid SHA and not from protection. Also, `enforce_admins` is **false** (emergency path). DOC-READ: GitHub does not apply restrictions to administrators when "include administrators" is off, so an admin token may still be able to force-push or delete a protected branch. The founder's own token is an admin token. So the test must measure both cases: policy as deployed (admin, enforce_admins false), and the rule logic itself (enforce_admins true on a throwaway branch).

### 3.2 Facts about `apply.sh` that shape the test (CODE-READ)
- `--apply` runs `preflight`, which fails unless the branch equals the repo default branch. So `apply.sh --apply --branch test/bp-...` is **refused**. Do not weaken that check. Use the dry-run payload with a raw `gh api -X PUT` for the throwaway branch only (step 2 below), or add an additive flag later (proposal in 3.5).
- `--verify` and `--rollback` do **not** run preflight, so they work on any branch. The rollback-capable path is: save the marker `{"protected":false}`, and `--rollback <marker> --branch <name>` deletes the protection rule (the branch is then deletable).
- The branch protection REST endpoint takes a concrete branch name, not a wildcard. A wildcard pattern like `test/bp-*` needs a ruleset (different API, not in `apply.sh`). Use one concrete throwaway branch per run, name `test/bp-<utc>`.

### 3.3 Commands (coordinator runs later; pilot repo only; about 25 API calls; no CI minutes: workflows trigger on main only)
```bash
set -uo pipefail
REPO=mshall/kiorly-pay-contract                       # pilot only; refuse anything else
[ "$REPO" = mshall/kiorly-pay-contract ] || { echo "pilot repo only"; exit 2; }
AP=scripts/branch-protection/apply.sh                 # run from a Clinic worktree
B="test/bp-$(date -u +%Y%m%dT%H%M%SZ)"
WORK="$(mktemp -d)"; echo '{"protected":false}' > "$WORK/unprotected.json"
try() { gh api -i "$@" 2>&1 | sed -n '1p;$p'; }       # status line + last line of body
cleanup() {                                           # always runs: rule off, then branch off
  bash "$AP" --repo "$REPO" --branch "$B" --rollback "$WORK/unprotected.json" || true
  gh api -X DELETE "repos/$REPO/git/refs/heads/$B" >/dev/null 2>&1 || true
}
trap cleanup EXIT

# 0. disposable branch with two commits (BASE, then TIP) so a rewind is a real force push
BASE=$(gh api "repos/$REPO/commits/main" --jq .sha)
gh api -X POST "repos/$REPO/git/refs" -f ref="refs/heads/$B" -f sha="$BASE" >/dev/null
gh api -X PUT "repos/$REPO/contents/.bp-test-marker" -f message="test: disposable branch marker" \
  -f content="$(printf bp | base64)" -f branch="$B" >/dev/null
TIP=$(gh api "repos/$REPO/git/ref/heads/$B" --jq .object.sha); echo "BASE=$BASE TIP=$TIP"

# 1. protect the throwaway branch with the EXACT pilot payload (taken from the dry-run output)
PAY=$(bash "$AP" --repo "$REPO" | awk "/<<'JSON'/{f=1;next} /^JSON\$/{f=0} f")
echo "$PAY" | jq -e '.allow_force_pushes==false and .allow_deletions==false' >/dev/null || { echo "bad payload"; exit 3; }
echo "$PAY" | gh api -X PUT "repos/$REPO/branches/$B/protection" --input - >/dev/null
bash "$AP" --repo "$REPO" --branch "$B" --verify       # expect force_push false, deletions false, enforce_admins false

# T1 policy as deployed (admin token, enforce_admins=false): rewind by force, then delete
echo "T1a force-rewind:"; try -X PATCH "repos/$REPO/git/refs/heads/$B" -f sha="$BASE" -F force=true
gh api "repos/$REPO/git/ref/heads/$B" --jq .object.sha        # RESULT: TIP = blocked, BASE = admin bypass
gh api -X PATCH "repos/$REPO/git/refs/heads/$B" -f sha="$TIP" -F force=true >/dev/null 2>&1   # restore if it moved
echo "T1b delete:"; try -X DELETE "repos/$REPO/git/refs/heads/$B"
gh api "repos/$REPO/git/ref/heads/$B" --jq .object.sha 2>&1 | head -1  # RESULT: sha = blocked, "Not Found" = admin bypass
# (if T1b deleted the branch, recreate it: gh api -X POST .../git/refs -f ref=refs/heads/$B -f sha=$TIP, and re-run step 1)

# T2 rule logic (enforce_admins=true on the throwaway only): everything must be rejected
echo "$PAY" | jq '.enforce_admins=true' | gh api -X PUT "repos/$REPO/branches/$B/protection" --input - >/dev/null
echo "T2a force-rewind:"; try -X PATCH "repos/$REPO/git/refs/heads/$B" -f sha="$BASE" -F force=true
gh api "repos/$REPO/git/ref/heads/$B" --jq .object.sha        # must still equal TIP
echo "T2b delete:";       try -X DELETE "repos/$REPO/git/refs/heads/$B"
gh api "repos/$REPO/git/ref/heads/$B" --jq .object.sha        # must still equal TIP
# T3 same through git (what an agent really runs)
git clone -q --depth 5 "https://github.com/$REPO.git" "$WORK/r" && cd "$WORK/r" && git fetch -q origin "$B"
git push --force origin "$BASE:refs/heads/$B" 2>&1 | tail -4     # expect: remote rejected, GH006 protected branch
git push origin ":refs/heads/$B" 2>&1 | tail -4                  # expect: rejected, protected branch
cd - >/dev/null
# cleanup (trap): rule removed via --rollback marker, then branch deleted (expect HTTP 204)
```
`bash -n` was run on this block (syntax only; not executed).

### 3.4 Pass criteria
| Test | Operation | PASS evidence | If it fails |
|---|---|---|---|
| T2a | API force rewind, enforce_admins true | HTTP 4xx (expected 422 or 403, body mentions protected branch / force push) AND ref SHA still TIP | protection rule is not enforced: STOP rollout, report to coordinator |
| T2b | API delete | HTTP 4xx (expected 422 or 403) AND ref still exists | same |
| T3 | `git push --force` and `git push :ref` | `! [remote rejected] ... (protected branch hook declined)`, `GH006` | same |
| T1a/T1b | admin, enforce_admins false | INFORMATIVE. If rejected: protection binds admins too. If HTTP 200 / branch gone: admin tokens bypass force-push and deletion block (DOC-READ expectation). Record in the register; consequence: the block is real for agents and `GITHUB_TOKEN` (non-admin), not for the founder token | not a failure; changes the wording of the policy ("blocked for everyone except an admin using the emergency path") |
| Cleanup | rule removed, branch deleted | `--verify` on the branch returns unprotected, `git/ref` returns 404 | delete by hand; no other repo is touched |
A test is only valid if the message is not about a bad SHA: both SHAs are real commits of the repo (BASE and TIP), and T2 must return the same ref SHA afterwards. Record the exact status line and body in the evidence file. Do not rely on the message text alone; the unchanged ref is the proof.

Proof (e), deadlock via `[skip ci]` on a PR head (optional, pilot only, 5 min): open a draft PR whose only commit message carries the skip token and changes a `.md`; expected `ci-required` never appears and the PR stays `BLOCKED` (DOC-READ). Close without merging, delete the branch. This decides whether the policy in 1.1 is a rule or a recommendation.

### 3.5 Optional additive script change (separate PR, W75 owns the file)
Add `--disposable` to `apply.sh`: accepts `--branch` other than the default only when the name matches `^test/bp-` AND `--repo` is `mshall/kiorly-pay-contract`; skips the default-branch check and the `allow_auto_merge` PATCH. Keeps the default refusal intact. Until then the raw PUT in 3.3 step 1 is the only write, and it carries the same payload.

## 4. Checks that must report for path-filtered workflows
The only required check is `ci-required` from the Actions app (id 15368). It is safe because the workflow that defines it has no path filter on `pull_request` and the job is `if: always()`; heavy jobs inside skip by the `changes` classifier, so the aggregate always reports.
| Workflow with a `paths` filter on `pull_request` | Repos | Required? | Rule |
|---|---|---|---|
| `ci-aggregate-selftest.yml` | radiology, dental | no | Self-test of the gate. If it were required, a PR not touching `ci.yml` would never get it (deadlock). Keep out of branch rules |
| `infra-plan.yml` | account, lab, pharmacy | no | Plan comment only |
| `visual.yml` | ui-components | no | "Not in ci-required until two weeks of stable green" (its own header). If promoted: put it in the `ci-required` needs with a `changes` skip, never as a separate required check |
| `pay-compat.yml`, `checkout-integrity.yml` | radiology, dental | no | Not required today. To make them gates, add them as `needs` of `ci-required` |
Rules for every repo, checked by `apply.sh` preflight plus a manual line:
1. Before each apply: `apply.sh` prints the app id for `ci-required` on the main head; it must be 15368 and non-empty (empty means the head was a `[skip ci]` docs push: check any recent PR with `gh pr checks <n> --repo ...` instead).
2. Never add a second required check without the same `if: always()` and no-paths proof.
3. `changes` failure must fail the gate: all repos list `changes` in `needs`, so a failed or cancelled `changes` fails `ci-required` (fail-closed). Only backend-components also guards the empty-output case; the others use `code != 'true'`, which is safe only because `changes` is in `needs`. Do not remove it.
4. Heavy jobs skipped for a non-docs reason fail the gate (shared `aggregate` action, CODE-READ). ui-components uses its own `ci-required.mjs`: any non-success fails, which is stricter and has no docs shortcut.
5. `GITHUB_TOKEN` pushes to main are rejected after protection. Found: none on main. `visual-update-baselines.yml` (ui-components) pushes to the dispatched branch and is guarded `ref != main`; `release.yml` is tag-triggered.

## 5. Staged schedule (no merge queue; coordinator applies one repo at a time; every apply uses `--match-head-commit` merges afterwards)
Stage gate for every stage: previous stage soaked 24 h with the pass list below. A repo is applied only if its last 3 main CI runs are green and the `[skip ci]` PR-head policy is published to all agents. T0 = coordinator authorises stage 2.
| Stage | When | Repos | Why here | Notes |
|---|---|---|---|---|
| 0 | done 23 Dec | kiorly-pay-contract | pilot | Soak running. Prerequisite for stage 1: proof (c) T2 and T3 PASS (section 3), plus a 24 h soak with no rollback trigger |
| 1 | T0 + 0 h | patient-identity, then migration-hub, then contracts (2 to 4 h apart, check (a) and (b) after each) | green history, fast CI, no deploy path | contracts has open PRs: let them merge or re-run first; enable `allow_auto_merge` on the first two |
| 2 | stage 1 + 24 h | backend-components, business-mobile, ui-components | library repos, slower CI, no PHI | ui-components: remove `[skip ci]` from the baseline-update commit first; backend-components auto-merge waits about 43 min |
| 3 | stage 2 + 24 h | lab, pharmacy | product repos with kx-test deploy, 25 to 35% PR failure rate | watch for PRs stuck on a flaky check; pre-condition 3 green main runs |
| 4 | stage 3 + 24 h | radiology, dental, account | deploy workflows, identity provider, narrow docs-only | account last; CODEOWNERS PR for sensitive paths in the same window |
| Held | not scheduled | marketplace (W68 aggregate gap), provider-services (main red), workspace (check name), control-center (no aggregate), Clinic (deploy on push, own decision), kiorly-legacy-backend (no CI), private repos (not available) | see ROLLOUT section 3 | each needs its own fix first |
After each apply run `apply.sh --repo ... --verify`, then one docs-only PR (check (a)) and one auto-merge PR (check (b)); a throwaway PR is acceptable. Record the result in the mailbox.

### 5.1 Soak pass (24 h)
At least one PR merged through auto-merge, zero PRs blocked more than 30 min by a check that never reported, zero `--admin` merges, no failed `GITHUB_TOKEN` push to main, main CI not red from a semantic conflict.
### 5.2 Rollback criteria (any one, per repo, immediate)
| Trigger | Action |
|---|---|
| A PR blocked over 30 min because `ci-required` never reported (deadlock) | `apply.sh --rollback <saved file>`; fix the workflow; re-apply |
| `ci-required` green while a real job failed (false green) | rollback and open an incident |
| Two emergency `--admin` merges in 24 h | rollback that repo, review why |
| Two main CI reds in 24 h caused by merges of green PRs (semantic conflict) | first try `strict: true` for that repo only; if the CI queue exceeds the 20-job cap, rollback |
| A deploy or release automation fails with GH006 (protected branch) | fix the automation to use a PR, or rollback |
| T2 or T3 of proof (c) fails | stop the programme, no new stage |
Rollback is instant and lossless: `scripts/branch-protection/apply.sh --repo mshall/<repo> --rollback ~/.kiorly-branch-protection-backups/<file>`; auto-merge off: `gh api -X PATCH repos/mshall/<repo> -F allow_auto_merge=false`. Stage 2 does not change the stage 1 repos, a rollback of one repo never touches another.

## 6. Open items for the coordinator
1. Authorise proof (c) on the pilot (section 3.3), then stage 1.
2. Publish the `[skip ci]`-on-PR-head rule to all agents (affects every protected repo).
3. Decide whether the admin bypass for force-push and delete (T1) is acceptable or `enforce_admins` must change (founder decision, material security policy).
4. Owner actions: ui-components baseline commit message; optional `--disposable` flag for `apply.sh`.
