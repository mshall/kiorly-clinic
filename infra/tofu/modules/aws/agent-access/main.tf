# Per-agent, least-privilege AWS identities for development agents (cursor, claude, deepseek, others).
# - No IAM users, no access keys. Roles are assumed with short-lived credentials from GitHub OIDC (CI) or from a human SSO session (local).
# - Every session carries the agent id: role-session-name `<agent>-<task>` (enforced for humans) and session tag `agent` (required).
# - Read-only role per agent; a separate scoped `-test` role only when the agent has a task allow-list.
# - One permissions boundary caps every role: no IAM/Organizations/account/billing, no audit tampering, no secret values, no production-tagged resources, only allowed regions.
# Apply is a human step by the owner of privileged access changes (founder approval). This module is not applied by agents.

data "aws_caller_identity" "current" {}

locals {
  oidc_host = "token.actions.githubusercontent.com"

  test_agents = { for k, a in var.agents : k => a if length(a.test_scoped_statements) > 0 }

  roles = merge(
    { for k, a in var.agents : "agent-${k}-ro" => { agent = k, tier = "readonly", agent_cfg = a } },
    { for k, a in local.test_agents : "agent-${k}-test" => { agent = k, tier = "test-scoped", agent_cfg = a } },
  )

  global_services_notaction = [
    "iam:*", "sts:*", "route53:*", "route53domains:*", "cloudfront:*", "waf:*", "wafv2:*", "support:*",
    "organizations:*", "account:*", "ce:*", "budgets:*", "cloudtrail:LookupEvents", "tag:*", "resource-explorer-2:*",
  ]
}

data "aws_iam_policy_document" "trust" {
  for_each = local.roles

  dynamic "statement" {
    for_each = length(each.value.agent_cfg.github_subjects) > 0 ? [1] : []
    content {
      sid     = "GitHubOidc"
      actions = ["sts:AssumeRoleWithWebIdentity", "sts:TagSession"]
      principals {
        type        = "Federated"
        identifiers = [var.oidc_provider_arn]
      }
      condition {
        test     = "StringEquals"
        variable = "${local.oidc_host}:aud"
        values   = ["sts.amazonaws.com"]
      }
      condition {
        test     = "StringLike"
        variable = "${local.oidc_host}:sub"
        values   = each.value.agent_cfg.github_subjects
      }
    }
  }

  dynamic "statement" {
    for_each = length(var.human_assumer_principal_arns) > 0 ? [1] : []
    content {
      sid     = "HumanSessionNamedForAgent"
      actions = ["sts:AssumeRole", "sts:TagSession"]
      principals {
        type        = "AWS"
        identifiers = var.human_assumer_principal_arns
      }
      condition {
        test     = "StringLike"
        variable = "sts:RoleSessionName"
        values   = ["${each.value.agent}-*"]
      }
      condition {
        test     = "StringEquals"
        variable = "aws:RequestTag/agent"
        values   = [each.value.agent]
      }
    }
  }
}

resource "aws_iam_role" "agent" {
  for_each = local.roles

  name                 = each.key
  description          = "${each.value.agent_cfg.description} (${each.value.tier}, ${var.environment})"
  assume_role_policy   = data.aws_iam_policy_document.trust[each.key].json
  max_session_duration = each.value.tier == "readonly" ? each.value.agent_cfg.session_seconds : min(each.value.agent_cfg.session_seconds, 3600)
  permissions_boundary = aws_iam_policy.boundary.arn
  tags = merge(var.tags, {
    agent       = each.value.agent
    family      = each.value.agent_cfg.family
    tier        = each.value.tier
    environment = var.environment
  })

  lifecycle {
    precondition {
      condition     = length(each.value.agent_cfg.github_subjects) > 0 || length(var.human_assumer_principal_arns) > 0
      error_message = "Agent ${each.value.agent} has no way to assume its role: set github_subjects or human_assumer_principal_arns."
    }
  }
}

resource "aws_iam_role_policy_attachment" "readonly" {
  for_each   = { for k, r in local.roles : k => r if r.tier == "readonly" }
  role       = aws_iam_role.agent[each.key].name
  policy_arn = "arn:aws:iam::aws:policy/ReadOnlyAccess"
}

data "aws_iam_policy_document" "test_scoped" {
  for_each = { for k, r in local.roles : k => r if r.tier == "test-scoped" }

  dynamic "statement" {
    for_each = each.value.agent_cfg.test_scoped_statements
    content {
      sid       = statement.value.sid
      effect    = "Allow"
      actions   = statement.value.actions
      resources = statement.value.resources
      condition {
        test     = "StringEquals"
        variable = "aws:RequestedRegion"
        values   = var.allowed_regions
      }
    }
  }
}

resource "aws_iam_role_policy" "test_scoped" {
  for_each = { for k, r in local.roles : k => r if r.tier == "test-scoped" }
  name     = "task-allow-list"
  role     = aws_iam_role.agent[each.key].id
  policy   = data.aws_iam_policy_document.test_scoped[each.key].json
}
