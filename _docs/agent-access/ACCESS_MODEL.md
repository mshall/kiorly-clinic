# Agent access model: one short-lived identity per development agent (W63, 23 Dec 2026)

Applies to every development agent (cursor, claude, deepseek, any future one). Binding rules: `_docs/governance/FOUNDER_DECISION_GOVERNANCE.md` (privileged access changes need the founder's approval), `_docs/agent-mailbox/README.md` section 6. Module: `infra/tofu/modules/aws/agent-access/` (PR #481, not applied). Evidence labels: CODE-READ, FIXTURE_TESTED (`tofu test` 9/9, mock provider), UNVERIFIED. Nothing here has been applied to AWS.

## 1. Rules
1. No IAM user and no access key for any agent. No key in a repo, prompt, log, mailbox file, PR, screenshot or environment file.
2. One identity per agent: role `agent-<id>-ro` (read-only). A scoped `agent-<id>-test` exists only while a task allow-list exists (named TEST resources, no `*`, no iam/sts/kms/cloudtrail/billing, max 1 h).
3. Credentials are short-lived: CI uses GitHub OIDC (`sub` limited to one repo and `refs/heads/<agent>/*`, `pull_request` or a named environment; no repo wildcard). Local work uses a session started by a human through SSO/AssumeRole, 1 h default, 4 h maximum for read-only.
4. Every session names its owner: role-session-name `<agent>-<task>` (enforced for human-started sessions) and session tag `agent=<id>`; the claims row names the task and PR.
5. No production for any agent, ever: TEST account only (module validation `environment = test`, plan fails in any other account, boundary denies resources tagged production/live). Production, Huawei and live-clinic access are not configuration options of this module.
6. No root, no root MFA, no MFA seeds or codes in any agent context. No administrator policy attached to an agent role.
7. Read-only by default; a write session is a per-task grant recorded in the claims row and granted by the founder or the coordinator (privileged access change, governance section 2.2).
8. Everything an agent does is attributable in CloudTrail (see `CLOUDTRAIL_ATTRIBUTION.md`). The audit trail itself is protected by the boundary (agents cannot stop, delete or update trails).

## 2. What each role can and cannot do
| Area | `agent-<id>-ro` | `agent-<id>-test` (per task) |
|---|---|---|
| Describe/list/read config and logs in TEST | yes (`ReadOnlyAccess` under the boundary) | yes |
| Write | none | only the actions and resources named in the task allow-list |
| Read S3 objects, table items | denied except OpenTofu state buckets | same |
| Secret values, parameter decrypt, KMS decrypt | denied | denied |
| IAM, Organizations, account, SSO, billing, purchases | denied | denied |
| Stop/alter CloudTrail, Config, GuardDuty, log groups | denied | denied |
| Delete databases, buckets, tables, snapshots | denied | denied |
| Resources tagged `environment` = prod/production/live | denied | denied |
| Regions outside `allowed_regions` (global services exempt) | denied | denied |
| Assume another role (chaining) | denied | denied |

A task that needs more (for example a secret read for a TEST integration) is a founder decision with exact change, impact, blast radius, validation, rollback; the boundary variables `deny_secret_value_read`, `deny_data_plane_read` and `deny_destructive` exist for that, and stay `true` by default.

## 3. Who creates what (human steps)
Agents write and review the module and docs only. A human with privileged access applies it: (1) instantiate the module in the TEST live stack (PR, review), (2) create the SSO permission set that may start agent sessions and pass its role ARN as `human_assumer_principal_arns`, (3) record the approval in `FOUNDER_PENDING_DECISIONS.md`. Agents never run `tofu apply` for this module.

## 4. How a session is started (target state, UNVERIFIED until applied)
Local: the human starts a session for the agent (`aws sts assume-role --role-arn <agent-cursor-ro> --role-session-name cursor-<task> --tags Key=agent,Value=cursor ...` through the SSO-launched profile), exports the temporary credentials only into that shell, and ends it when the task ends. CI: `aws-actions/configure-aws-credentials` with `role-to-assume` and `role-session-name: <agent>-<task>`; no secret is stored in GitHub.

## 5. Verification (after a human applies it; none done yet)
- `aws sts get-caller-identity` inside a session shows `assumed-role/agent-<id>-ro/<agent>-<task>`.
- Negative checks (expected AccessDenied): `iam:ListUsers` write variants, `secretsmanager:GetSecretValue`, `cloudtrail:StopLogging`, a call in a non-allowed region, any call on a production-tagged resource.
- CloudTrail query from `CLOUDTRAIL_ATTRIBUTION.md` returns the test session within 15 minutes.
- Independent review of the applied state by an agent family other than the implementer (governance checklist).

Companion module PR: mshall/kiorly-clinic#481 (not applied).
