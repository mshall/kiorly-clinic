# D-K: retire the legacy AWS account, status 25 Dec 2026 (public, redacted)

Founder decision D-K (25 Dec 2026): strategic retirement of the legacy AWS account is **APPROVED**; preparation is approved; **actual account closure is NOT authorised** and is a future approval gate (see DEFERRED section of `FOUNDER_PENDING_DECISIONS.md`). Account id, user and key names, IPs and emails are in private findings only (`w144-D-K-closure-report-2026-12-25.md`). Owner: W144 (coordinating), inputs W44 (inventory) and W63 (agent access). Labels: VERIFIED, MEASURED, CODE-READ, UNVERIFIED.

## 1. Agent-access infrastructure (Clinic #481 module, #482 docs): deployment status
| Check | Result | Label |
|---|---|---|
| #481 and #482 merged | MERGED 23 Dec | VERIFIED |
| Applied on TEST | **NO.** Zero `agent-*` roles and zero `agent-access` policies in the TEST account | MEASURED 25 Dec (read-only IAM list) |
| Any live stack called the module before this PR | No (module only, no caller, no apply workflow) | CODE-READ |
| Prepared in this PR | TEST stack `infra/tofu/live/staging/frankfurt/agent-access` (roles `agent-cursor-ro`, `agent-claude-ro`, `agent-deepseek-ro`, one boundary policy; GitHub OIDC only, no IAM user, no key, no production) plus a preview-plan step in `infra-plan.yml` | BUILT |
| Plan | 7 to add, 0 to change, 0 to destroy (local run against TEST with scratch state; the PR workflow posts the same preview) | MEASURED, NOT APPLIED |
| Apply | Privileged infrastructure change: founder approval (governance section 2). Not run, not claimed | NOT DONE |
| Local sessions | `human_assumer_principal_arns` is empty until the founder names a launcher role (no SSO roles exist in TEST today); first use is CI via GitHub OIDC from `cursor/*` branches | design |

Cursor continuity: nothing removes Cursor's ability to work. Its first tasks need no AWS credential (CURSOR_REACTIVATION step 10); its AWS path after apply is `agent-cursor-ro` (read-only, 1 h sessions, `cursor-<task>` session name). Write access is added later only as a named `test_scoped_statements` entry per task.

## 2. Legacy long-lived admin key: dependency verification
| Dependency class | Result | Label |
|---|---|---|
| CloudTrail use, last 5 days, three readable regions | Only the investigation sessions of 23 Dec from the founder's agent machine; read-only calls; no write events; no unknown source | MEASURED 25 Dec |
| GitHub Actions secrets and variables (13 repos) | No AWS access-key secret anywhere; only OIDC role ARNs (`AWS_DEPLOY_ROLE_ARN`, `AWS_TOFU_PLAN_ROLE_ARN`). The legacy account has 0 OIDC providers, so no OIDC role can point at it | MEASURED (names only) + W44 23 Dec |
| Repository text (30 Kiorly and control-center repos, default branch, streamed tarball scan; key id, account id, user name, profile name) | Key id: 0 hits in every repo. Remaining account-id references are documentation/tfvars, listed in section 4 | MEASURED 25 Dec |
| Scheduled tasks, cron, shell profiles on the agent machine | No reference to the legacy profile | CODE-READ |
| Local credentials | Exactly one local profile holds the key | CODE-READ (name only, no value printed) |
| GitHub code search | Returns 0 even for known strings: index unavailable, so it is NOT used as evidence | MEASURED, UNVERIFIED as a source |

Conclusion: **no operational dependency found**; the only user of the key is the agent machine's local profile. Deactivation is reversible and approved through the approved process only. No agent holds a route to do it (see section 3), so it is prepared, not executed.

## 3. Reversible deactivation: route and plan (NOT executed)
- Route: the user and key live in the legacy account and are not managed by any OpenTofu stack or workflow; the only principal that can change them is the key itself (agents must not use a key to disable itself) or a human with the management or console role. So the step is a **human action**; exact commands and rollback are in the private report.
- Gate before running: (a) this PR merged, (b) the founder's go (already approved in principle, 25 Dec), (c) a human runs it from a principal that is not the key.
- Rollback: set the key back to Active (instant). Deletion is NOT approved; it needs separate explicit approval after at least 7 quiet days.
- 7-day monitoring (no polling loops): day 0, 1, 3, 7 one read-only check from a management or console principal: key status Inactive, no new `Active` events, and `lookup-events` for the user name in the three readable regions. Whether CloudTrail records failed use of an Inactive key is UNVERIFIED; the safety net is a human-visible break (local `sts get-caller-identity` fails) plus the daily agent-knowledge note. Any use or breakage: reactivate, investigate, record.

## 4. Remaining references to the legacy account (public repos; ids not repeated here)
| Repo | Files | Owner and state |
|---|---|---|
| kiorly-workspace | `CLAUDE.md`, `_docs/LAUNCH_PREPARATION_GUIDE.md`, `_docs/v6-acceptance/BE06_...md`, `scripts/seed-staging.sh` | #525 MERGED (2dad647d) fixed the guide and the script; the other files remain (historic notes) |
| kiorly-account | `Docs/CONTROL_CENTER_HOLDERS.md`, `infra/tofu/README.md`, `.../kiorex-account/terraform.tfvars`, `Docs/NEEDS_HUMAN.md` | #126 OPEN, CLEAN, all checks green (blocker: nobody has merged; owner W44) |
| kiorly-marketplace | README, `scripts/setup-partner-lead-secret.sh` (profile name), naming inventory | #488 MERGED; the three remaining files are historic or a legacy-profile default |
| kiorly-lab, kiorly-pharmacy | `infra/tofu/README.md`, `live/staging/frankfurt/<repo>/terraform.tfvars` | not covered by any PR before today; need a repoint PR each |
| kiorly-clinic | `Docs/OPENTOFU_MIGRATION.md`, `infra/tofu/README.md`, test fixture (this PR cleans these three); `infra/tofu/bootstrap/terraform.tfvars` remains | bootstrap file needs a human decision (below) |

`infra/tofu/bootstrap/terraform.tfvars` names the legacy account and admin user in `admin_principal_arns`. It is not edited here because an empty list would remove the state-bucket deny (weakening) and the right TEST admin principal is a founder decision (SSO permission-set role). It is not applied against the legacy account (guard).

## 5. Retirement checklist (refreshed)
| # | Item | Status | Evidence / what is needed |
|---|---|---|---|
| 1 | Clinic #469, Marketplace #488 merged | VERIFIED merged | gh |
| 2 | Workspace #525 | VERIFIED merged 2dad647d | gh |
| 3 | Account #126 | OPEN, CLEAN, green: **blocked on its owner (W44) to merge** | mailbox REQUEST sent |
| 4 | No operational references | Partly: section 4 | PRs for lab, pharmacy, account, bootstrap decision |
| 5 | 14 restricted regions | **UNVERIFIED**: all 14 still return an explicit SCP deny for the account's only principal (MEASURED 25 Dec); only eu-north-1 and global services verified empty | needs the management account, a role outside the SCP, or the console Tag Editor view, by a human; no SCP change is made or needed |
| 6 | Remaining resources | eu-north-1 and global empty (W44 23 Dec; IAM re-measured 25 Dec: 1 user, 11 AWS-created roles, 0 OIDC, 0 hosted zones) | fenced regions UNVERIFIED |
| 7 | Registered domains, DNS | 0 hosted zones MEASURED; registrar list UNVERIFIED (API refuses Free plan) | console Billing and Route 53 domains page |
| 8 | CloudTrail and evidence retention | Event history lasts 90 days and disappears with the account; trails UNVERIFIED (describe denied). Evidence of 23 and 25 Dec saved in private findings | export management-side trail before closure |
| 9 | Marketplace subscriptions, RIs, Savings Plans | none seen; UNVERIFIED (not readable) | console Billing |
| 10 | Root email | UNVERIFIED | human decides (cannot be reused as primary email of another AWS account after closure) |
| 11 | Billing, credits, commitments | 0 USD per day for 90 days, Free plan credits forfeited (W44 23 Dec) | final bill is the month after closure, expected 0 |
| 12 | Cross-account trust | none in either direction (W44 23 Dec; not re-run 25 Dec) | VERIFIED |
| 13 | SCP | Not modified, not bypassed | n/a |

Closure itself: **FUTURE APPROVAL GATE**. Request only after a consolidated report; steps and the 90-day reopen window are in the private report.
