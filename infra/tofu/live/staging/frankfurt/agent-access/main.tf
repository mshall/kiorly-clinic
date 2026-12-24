# live/staging/frankfurt/agent-access: per-agent, short-lived, least-privilege identities in the TEST account (founder decision D-K, 25 Dec 2026).
# Instantiates modules/aws/agent-access (Clinic #481, merged, NOT applied). Plan/validate only here: apply is a human-approved privileged change.
# No IAM users, no access keys, no production access. Cursor (family cursor) gets agent-cursor-ro only; no test_scoped_statements, so no write role.
# This stack replaces the legacy cursor-admin long-lived key as the way Cursor reaches AWS once its subscription renews.

provider "aws" {
  region              = "eu-central-1"
  allowed_account_ids = [var.aws_account_id]

  default_tags {
    tags = local.tags
  }
}

locals {
  tags = {
    Product    = "kiorly-agent-access"
    Env        = "test"
    Owner      = "platform-team"
    CostCenter = "kiorly-platform"
    ManagedBy  = "opentofu"
  }

  # The GitHub OIDC provider already exists in the TEST account (bootstrap); this stack never creates it.
  oidc_provider_arn = "arn:aws:iam::${var.aws_account_id}:oidc-provider/token.actions.githubusercontent.com"
}

module "agent_access" {
  source = "../../../../modules/aws/agent-access"

  expected_account_id          = var.aws_account_id
  oidc_provider_arn            = local.oidc_provider_arn
  human_assumer_principal_arns = var.human_assumer_principal_arns
  state_bucket_object_arns     = var.state_bucket_object_arns
  tags                         = local.tags

  agents = {
    cursor = {
      family          = "cursor"
      description     = "Cursor development agent (resumes after subscription renewal; read-only by default)"
      github_subjects = ["repo:mshall/kiorly-clinic:ref:refs/heads/cursor/*"]
    }
    claude = {
      family          = "claude"
      description     = "Claude development agents (read-only by default)"
      github_subjects = ["repo:mshall/kiorly-clinic:ref:refs/heads/claude/*"]
    }
    deepseek = {
      family          = "deepseek"
      description     = "DeepSeek development agent (read-only by default)"
      github_subjects = ["repo:mshall/kiorly-clinic:ref:refs/heads/deepseek/*"]
    }
  }
}
