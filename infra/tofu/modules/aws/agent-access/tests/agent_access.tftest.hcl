mock_provider "aws" {
  mock_data "aws_caller_identity" {
    defaults = { account_id = "123456789012" }
  }
  mock_data "aws_iam_policy_document" {
    defaults = { json = "{\"Version\":\"2012-10-17\",\"Statement\":[{\"Effect\":\"Deny\",\"Action\":\"sts:GetCallerIdentity\",\"Resource\":\"*\"}]}" }
  }
  mock_resource "aws_iam_policy" {
    defaults = { arn = "arn:aws:iam::123456789012:policy/agent-access-boundary-test" }
  }
}

variables {
  expected_account_id          = "123456789012"
  oidc_provider_arn            = "arn:aws:iam::123456789012:oidc-provider/token.actions.githubusercontent.com"
  human_assumer_principal_arns = ["arn:aws:iam::123456789012:role/aws-reserved/sso.amazonaws.com/fixture"]
  agents = {
    cursor = {
      family          = "cursor"
      description     = "Cursor development agent"
      github_subjects = ["repo:mshall/kiorly-clinic:ref:refs/heads/cursor/*"]
    }
    claude = {
      family      = "claude"
      description = "Claude development agent"
      test_scoped_statements = [{
        sid       = "OneLogGroup"
        actions   = ["logs:StartQuery"]
        resources = ["arn:aws:logs:eu-central-1:123456789012:log-group:/fixture/test:*"]
      }]
    }
  }
}

run "readonly_role_per_agent_and_test_role_only_with_allow_list" {
  command = plan
  assert {
    condition     = length(aws_iam_role.agent) == 3
    error_message = "Expected agent-cursor-ro, agent-claude-ro and agent-claude-test."
  }
  assert {
    condition     = contains(keys(aws_iam_role.agent), "agent-claude-test") && !contains(keys(aws_iam_role.agent), "agent-cursor-test")
    error_message = "A -test role must exist only for agents with test_scoped_statements."
  }
}

run "no_long_lived_credentials_are_created" {
  command = plan
  assert {
    condition     = !can(regex("aws_iam_user|aws_iam_access_key", join(",", [for k, v in aws_iam_role.agent : k])))
    error_message = "Module must create roles only."
  }
}

run "every_role_has_boundary_and_agent_tag" {
  command = plan
  assert {
    condition     = alltrue([for k, r in aws_iam_role.agent : r.tags["agent"] != "" && r.permissions_boundary != null])
    error_message = "Every role must carry the agent tag and the boundary."
  }
}

run "production_is_not_an_option" {
  command = plan
  variables { environment = "prod" }
  expect_failures = [var.environment]
}

run "wildcard_resource_in_test_role_is_rejected" {
  command = plan
  variables {
    agents = {
      claude = {
        family                 = "claude"
        description            = "x"
        github_subjects        = ["repo:mshall/kiorly-clinic:ref:refs/heads/claude/*"]
        test_scoped_statements = [{ sid = "Bad", actions = ["logs:StartQuery"], resources = ["*"] }]
      }
    }
  }
  expect_failures = [var.agents]
}

run "iam_action_in_test_role_is_rejected" {
  command = plan
  variables {
    agents = {
      claude = {
        family                 = "claude"
        description            = "x"
        github_subjects        = ["repo:mshall/kiorly-clinic:ref:refs/heads/claude/*"]
        test_scoped_statements = [{ sid = "Bad", actions = ["iam:CreateUser"], resources = ["arn:aws:iam::123456789012:user/x"] }]
      }
    }
  }
  expect_failures = [var.agents]
}

run "repo_wildcard_subject_is_rejected" {
  command = plan
  variables {
    agents = {
      cursor = {
        family          = "cursor"
        description     = "x"
        github_subjects = ["repo:mshall/*:ref:refs/heads/cursor/*"]
      }
    }
  }
  expect_failures = [var.agents]
}

run "wrong_account_is_rejected" {
  command = plan
  variables { expected_account_id = "999999999999" }
  expect_failures = [aws_iam_policy.boundary]
}

run "role_without_any_assumer_is_rejected" {
  command = plan
  variables {
    human_assumer_principal_arns = []
    agents = {
      claude = { family = "claude", description = "x" }
    }
  }
  expect_failures = [aws_iam_role.agent]
}
