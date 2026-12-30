# live/staging/frankfurt/g5-verification: G5 Option Q dedicated TEST verification principal (Q-880; coordinator ruling
# 20261230T2111Z = Option A of _docs/separation/Q880_G5_OPTION_Q_TOFU_ROOT_PROPOSAL_2026-12-31.md).
# Plan/validate only here: the apply is a privileged founder/coordinator saved-plan sitting (PR 1075 step 3). No agent applies.
# Reuses the shared ci-oidc module: creates one role and one inline policy and no OIDC provider (the TEST provider already exists).

provider "aws" {
  region              = "eu-central-1"
  allowed_account_ids = [var.aws_account_id]

  default_tags {
    tags = {
      Project   = "kiorly-g5-verification"
      Env       = "test"
      Owner     = "platform-team"
      ManagedBy = "opentofu"
    }
  }
}

# The inline policy below interpolates the account id in this root scope (the module's own data source is not visible here).
data "aws_caller_identity" "current" {}

module "g5_option_q_verification_principal" {
  source               = "../../../../modules/aws/ci-oidc"
  create_oidc_provider = false

  roles = {
    "kiorly-test-g5-j2-verification" = {
      description          = "TEST-only G5 J2 Option Q verification principal (Q-880); Demo DbSeed invoke/config read and Demo stack DescribeStacks only"
      subjects             = ["repo:mshall@2468189/kiorly-clinic@1228186725:environment:demo-direct-site"]
      job_workflow_refs    = ["mshall/kiorly-clinic/.github/workflows/demo-direct-site.yml@refs/heads/main"]
      max_session_duration = 3600
      managed_policy_arns  = []
      inline_policy_json = jsonencode({
        Version = "2012-10-17"
        Statement = [
          {
            Sid      = "DemoSeedLambdaConfigAndInvoke"
            Effect   = "Allow"
            Action   = ["lambda:InvokeFunction", "lambda:GetFunctionConfiguration"]
            Resource = "arn:aws:lambda:eu-central-1:${data.aws_caller_identity.current.account_id}:function:kiorly-clinics-management-demo-DbSeedFn*"
          },
          {
            Sid      = "DemoStackDescribe"
            Effect   = "Allow"
            Action   = "cloudformation:DescribeStacks"
            Resource = "arn:aws:cloudformation:eu-central-1:${data.aws_caller_identity.current.account_id}:stack/kiorly-clinics-management-demo/*"
          },
        ]
      })
    }
  }

  tags = {
    KiorlyScope = "TEST"
    Task        = "Q-880"
  }
}
