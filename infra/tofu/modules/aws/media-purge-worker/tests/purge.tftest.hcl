mock_provider "aws" {
  mock_data "aws_caller_identity" {
    defaults = { account_id = "123456789012" }
  }
  mock_data "aws_region" {
    defaults = { region = "eu-central-1" }
  }
  mock_data "aws_partition" {
    defaults = { partition = "aws" }
  }
  mock_resource "aws_sqs_queue" {
    defaults = { arn = "arn:aws:sqs:eu-central-1:123456789012:fixture" }
  }
  mock_resource "aws_dynamodb_table" {
    defaults = { arn = "arn:aws:dynamodb:eu-central-1:123456789012:table/fixture" }
  }
  mock_resource "aws_cloudwatch_log_group" {
    defaults = { arn = "arn:aws:logs:eu-central-1:123456789012:log-group:/kiorly/media-purge/fixture" }
  }
}

variables {
  name                    = "kiorly-media-purge-test"
  environment             = "test"
  distribution_tenant_ids = ["dt_FIXTURE1", "dt_FIXTURE2"]
}

run "worker_policy_is_least_privilege" {
  command = plan

  assert {
    condition     = length(jsondecode(output.worker_policy_json).Statement[0].Action) == 2
    error_message = "exactly two CloudFront actions"
  }
  assert {
    condition     = alltrue([for a in jsondecode(output.worker_policy_json).Statement[0].Action : contains(["cloudfront:CreateInvalidationForDistributionTenant", "cloudfront:GetInvalidationForDistributionTenant"], a)])
    error_message = "only the two tenant invalidation actions"
  }
  assert {
    condition     = alltrue([for r in jsondecode(output.worker_policy_json).Statement[0].Resource : startswith(r, "arn:aws:cloudfront::123456789012:distribution-tenant/") && !strcontains(r, "*")])
    error_message = "resources are explicit distribution-tenant ARNs, no wildcard"
  }
  assert {
    condition     = jsondecode(output.worker_policy_json).Statement[0].Condition.StringEquals["aws:ResourceTag/kiorly-environment"] == "test"
    error_message = "tag condition present"
  }
  assert {
    condition     = alltrue([for s in jsondecode(output.worker_policy_json).Statement : !anytrue([for a in flatten([s.Action]) : a == "*" || endswith(a, ":*")])])
    error_message = "no wildcard actions anywhere"
  }
}

run "producer_can_only_enqueue" {
  command = plan

  assert {
    condition     = jsondecode(output.producer_policy_json).Statement[0].Action == ["sqs:SendMessage"]
    error_message = "producer policy is SendMessage only"
  }
}

run "no_lambda_by_default" {
  command = plan

  assert {
    condition     = length(aws_lambda_function.worker) == 0
    error_message = "worker is opt-in"
  }
}

run "rejects_wildcard_tenant" {
  command         = plan
  expect_failures = [var.distribution_tenant_ids]
  variables {
    distribution_tenant_ids = ["*"]
  }
}

run "rejects_production" {
  command         = plan
  expect_failures = [var.environment]
  variables {
    environment = "production"
  }
}
