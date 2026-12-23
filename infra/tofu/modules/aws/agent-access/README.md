# agent-access (OpenTofu module, TEST only, not applied by agents)

Separate least-privilege AWS identity for every development agent (`cursor`, `claude`, `deepseek`, others). No IAM users and no access keys: roles are assumed with short-lived credentials from GitHub OIDC (CI) or from a human's SSO session (local work).

| Created | Purpose |
|---|---|
| `agent-<id>-ro` | Read-only (`ReadOnlyAccess` under the boundary). Default for every agent. |
| `agent-<id>-test` | Only if the agent has `test_scoped_statements`: a per-task allow-list on named TEST resources, 1 h max. |
| `agent-access-boundary-test` | Permissions boundary on every role: no IAM/Organizations/account/billing, no audit tampering, no secret values, no data-plane reads except state buckets, no destructive data-store calls, no production-tagged resources, allowed regions only. |

Guards (all covered by `tests/agent_access.tftest.hcl`): `environment` can only be `test`; the plan fails in any account other than `expected_account_id`; repo wildcards, `*` resources and iam/sts/kms/cloudtrail/billing actions are rejected in task allow-lists; a role nobody can assume is rejected.

Attribution: role-session-name `<agent>-<task>` (humans: enforced by the trust policy) and session tag `agent` (required for humans); CloudTrail `userIdentity.arn` then ends with `agent-<id>-ro/<agent>-<task>`. Queries: `_docs/agent-access/CLOUDTRAIL_ATTRIBUTION.md`.

Usage (module call lives in a TEST live stack, added by a human-approved PR; `oidc_provider_arn` comes from the existing `ci-oidc` module output):

```hcl
module "agent_access" {
  source              = "../../modules/aws/agent-access"
  expected_account_id = var.test_account_id
  oidc_provider_arn   = module.ci_oidc.provider_arn
  human_assumer_principal_arns = var.sso_agent_launcher_role_arns
  agents = {
    cursor   = { family = "cursor",   description = "Cursor development agent",   github_subjects = ["repo:mshall/kiorly-clinic:ref:refs/heads/cursor/*"] }
    claude   = { family = "claude",   description = "Claude development agents",  github_subjects = ["repo:mshall/kiorly-clinic:ref:refs/heads/claude/*"] }
    deepseek = { family = "deepseek", description = "DeepSeek development agent", github_subjects = ["repo:mshall/kiorly-clinic:ref:refs/heads/deepseek/*"] }
  }
}
```

Applying it is a privileged-infrastructure change: founder approval (governance section 2, item 2) with exact change, impact, blast radius, validation and rollback (rollback: remove the module call; roles hold no state). Validate locally with `tofu init -backend=false && tofu validate && tofu test`.
