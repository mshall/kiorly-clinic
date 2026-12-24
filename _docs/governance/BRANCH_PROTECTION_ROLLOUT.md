# Branch protection staged rollout (W75, 23 Dec 2026)

**Status:** PLAN + DRY-RUN. Nothing was applied to any repo. The single live apply (pilot) waits for the coordinator. Founder decision 23 Dec 2026 supersedes the 20 Dec "deferred until after launch" note for the pilot only.
**Labels:** MEASURED = `gh api` 23 Dec ~16:30Z. DOC-READ = GitHub documentation, not exercised. UNVERIFIED = not tested live.
**Tool:** `scripts/branch-protection/apply.sh` (dry-run default, prints exact payloads, saves previous protection, `--rollback`).

## 1. Policy (what protection means here)
| Control | Setting | Why |
|---|---|---|
| PR required, 0 approving reviews | `required_approving_review_count: 0` | founder: no blanket human review |
| Required check | `ci-required` from the GitHub Actions app (`app_id 15368`) | stable aggregate; pinning the app stops another app spoofing it |
| Force push / delete | blocked | founder |
| `enforce_admins` | **false** | emergency path: an admin can still merge a red or stuck PR with `gh pr merge --admin`; use only for a documented incident, record it in the mailbox |
| Stale approvals | `dismiss_stale_reviews: true` | moot at 0 reviews, protects the later sensitive-review case |
| Auto-merge | repo `allow_auto_merge=true` | with a required check, auto-merge waits for green (DOC-READ, proven in the pilot test) |
| Sensitive human approval | CODEOWNERS + label `needs-founder`, NOT blanket | security, production, launch paths only (section 7) |
| Merge queue | deferred | org-only (AH-V7) |

**Strict ("up to date before merge") recommendation: `strict: false`.** With strict true every merge makes every other open PR out-of-date, forcing a rebase and a full CI re-run per PR: a CI storm against the 20-job cap and a serial bottleneck without a merge queue. Compensations (all already policy): merger uses `--match-head-commit`, the aggregate runs the full suite on `main` push after each merge (a semantic conflict is caught within one run), and PR-only cancellation drops superseded runs. Revisit strict only after a merge queue exists, or per repo if a semantic-conflict incident is recorded.

## 2. Deadlock proof (required check must always report)
Failure mode: a required check that never reports blocks the PR forever. A repo is eligible only if: (1) the aggregate job is `if: always()`, (2) `pull_request` has no `paths:`/`paths-ignore:` filter on the workflow that defines it, (3) skipped-as-unaffected passes and skipped-as-broken fails (shared `aggregate` action), (4) the job name `ci-required` is unique. `apply.sh` preflight checks (1) to (2) from the workflow file and that the check was reported by app 15368 on the main head; (3) is the shared action contract.
**Pilot proof, check (a), MEASURED:** throwaway PR kiorly-pay-contract#7 (docs-only `.md` file, draft): `changes` success, `verify` **skipped**, `ci-required` **success**, in about 3 minutes. Closed unmerged, branch deleted. So a docs-only PR is not blocked.

## 3. Eligibility matrix (all Kiorly repos, MEASURED)
Current state of every repo: **no branch protection and no rulesets** (404 "not protected", rulesets `[]`). Repo column: pub/priv. Auto = `allow_auto_merge` today. Aggregate = `ci-required` reported by Actions on main head; "path filter" = result of the workflow heuristic.
| Repo | Vis | Auto now | `ci-required` on main | Verdict | Stage |
|---|---|---|---|---|---|
| kiorly-pay-contract | pub | off | yes, `if: always()`, no paths | **ELIGIBLE, pilot** | 0 |
| kiorly-contracts | pub | on | yes | eligible; PRs 26 and 28 open: apply after they merge | 1 |
| kiorly-backend-components | pub | off | defined, not on a docs `[skip ci]` head | eligible after one PR shows it | 1 |
| kiorly-patient-identity | pub | off | yes | eligible | 1 |
| kiorly-migration-hub | pub | off | yes | eligible | 1 |
| kiorly-business-mobile | pub | off | yes | eligible | 1 |
| kiorly-ui-components | pub | off | yes (inline) | eligible; `visual` job not in aggregate: confirm | 2 |
| kiorly-account | pub | on | yes | eligible; identity provider, sensitive: CODEOWNERS first | 2 |
| kiorly-pharmacy, kiorly-lab | pub | on | yes | eligible | 2 |
| kiorly-radiology, kiorly-dental | pub | on | yes now (AH-D-E matrix still lists N: stale) | eligible after reading the `changes` semantics | 2 |
| kiorly-marketplace | pub | on | defined, not on a docs `[skip ci]` head; `two-service` not in aggregate | HOLD: W68 owns, needs aggregate fix | 3 |
| kiorly-provider-services | pub | off | main red 17 of 18 runs (AH-V7) | NOT ELIGIBLE until main is green | 3 |
| kiorly-workspace | pub | on | aggregate used, check not named `ci-required` | HOLD: choose check name first | 3 |
| shall-control-center | pub | off | none | NOT ELIGIBLE (no aggregate; W46) | 3 |
| kiorly-clinic | pub | on | `CI test` aggregate | **EXCLUDED in the pilot**: `main` push deploys live. Later: needs its own decision | later |
| kiorly-erx-core, kiorly-health-twin, kiorly-premium-components, kiorly-identity-ml-eval | **priv** | off | n/a | **NOT AVAILABLE**: API answers "upgrade to Pro or make public"; zero spend and no visibility change forbid it | never |
| kiorly-legacy-* , other personal repos | pub | n/a | none | out of scope (not Kiorly delivery repos) | - |

Staging rule: next stage starts after the previous stage ran 3 working days with no deadlock and no emergency bypass.

## 4. Pilot repo: kiorly-pay-contract
Low blast radius (contract package, no deploy path, no PHI), `ci-required` is the aggregate with `if: always()` and docs-only skip, no path filter, `delete_branch_on_merge` already true, small traffic (2 open PRs: #4 CI, #5 governance pointer), and its docs-only skip is the exact case that deadlocks naive setups, so it is the best test of the risk. kiorly-contracts is the second choice (more consumers, 2 open PRs mid-change).
Side effect of apply: `allow_auto_merge` false to true (repo setting, not billing or visibility).

## 5. Exact pilot payload and rollback
Dry-run: `scripts/branch-protection/apply.sh --repo mshall/kiorly-pay-contract`. Live (coordinator only): add `--apply`.
```
gh api -X PATCH repos/mshall/kiorly-pay-contract -F allow_auto_merge=true
gh api -X PUT repos/mshall/kiorly-pay-contract/branches/main/protection --input - <<'JSON'
{"required_status_checks":{"strict":false,"checks":[{"context":"ci-required","app_id":15368}]},
 "enforce_admins":false,
 "required_pull_request_reviews":{"required_approving_review_count":0,"dismiss_stale_reviews":true,"require_code_owner_reviews":false,"require_last_push_approval":false},
 "restrictions":null,"required_linear_history":false,"allow_force_pushes":false,"allow_deletions":false,
 "block_creations":false,"required_conversation_resolution":false,"lock_branch":false,"allow_fork_syncing":true}
JSON
```
**Rollback:** `--apply` first saves the previous state to `~/.kiorly-branch-protection-backups/mshall_kiorly-pay-contract-<utc>.json` (here `{"protected":false}`). `apply.sh --repo mshall/kiorly-pay-contract --rollback <file>` runs `DELETE .../protection` (or PUTs the saved protection). Auto-merge off: `gh api -X PATCH repos/mshall/kiorly-pay-contract -F allow_auto_merge=false`. Instant, no data loss.

## 6. Verification test (run right after the coordinator's apply)
| # | Check | Command | Expect |
|---|---|---|---|
| a | required check reports on docs-only | throwaway PR with one `.md` file | `verify` skipped, `ci-required` success. **DONE before apply (PR 7), MEASURED** |
| b | auto-merge waits for green | open a PR with a failing change (or a docs PR while `ci-required` is pending), `gh pr merge N --squash --auto --match-head-commit <sha>` | state stays `BLOCKED`/auto-merge pending until `ci-required` is success, then merges; never merges while red |
| c1 | force push blocked | `git push --force origin <sha>:main` is NOT run on real main; use `gh api -X PATCH repos/.../git/refs/heads/main -f sha=<older> -F force=true` against a throwaway **protected test branch** (apply with `--branch w75-test` on a scratch branch) | HTTP 422/403 protected branch |
| c2 | delete blocked | `gh api -X DELETE repos/.../git/refs/heads/w75-test` | HTTP 422/403 |
| d | admin emergency path | `gh pr merge N --squash --admin` on a throwaway PR | allowed (documented, not used in routine merges) |
Then close throwaways, delete branches, remove the scratch protection.

## 7. Human approval for sensitive paths (policy, not blanket)
CODEOWNERS (per repo, rollout stage 2) lists the founder for: auth and security modules, deploy workflows, `.github/workflows/deploy-*`, migrations, flag launch gates, anything under `launch` and `mfa`. `require_code_owner_reviews` stays **false** on routine repos; a PR touching those paths gets label `needs-founder` and the coordinator does not merge it without the founder's yes in chat. Enforcing it by the platform (code-owner review required) is a stage 2 option for security repos only. UNVERIFIED until the first CODEOWNERS PR.

## 8. Agent merge rules after protection
`gh pr merge N --squash --auto --match-head-commit <headSha>` is the default (waits for green). `--admin` only for a recorded incident. Clinic is unaffected in the pilot (still `[skip ci]` rule). Apply order and apply timing are coordinator decisions, one repo at a time, never a batch.

## 9. Open items
1. Coordinator reviews the dry-run and authorises `--apply` for pay-contract only.
2. Decide the check name for workspace; fix aggregate gaps in marketplace (`two-service`), radiology and dental semantics.
3. Provider-services main must be green before it is eligible.
4. Clinic protection needs its own decision (deploy-on-push).
