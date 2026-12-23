mock_provider "aws" {
  mock_resource "aws_sns_topic" {
    defaults = { arn = "arn:aws:sns:eu-central-1:123456789012:fixture" }
  }
  mock_data "aws_caller_identity" {
    defaults = { account_id = "123456789012" }
  }
  mock_data "aws_iam_policy_document" {
    defaults = { json = "{\"Version\":\"2012-10-17\",\"Statement\":[]}" }
  }
}

variables {
  name = "fixture-test"
}

run "disabled_by_default_creates_nothing" {
  command = plan
  assert {
    condition     = length(aws_sns_topic.security) == 0 && length(aws_cloudwatch_log_metric_filter.this) == 0 && length(aws_cloudwatch_metric_alarm.this) == 0
    error_message = "enabled=false must create no resource."
  }
}

run "enabled_creates_four_filters_and_alarms" {
  command = plan
  variables {
    enabled                   = true
    cloudtrail_log_group_name = "fixture-trail-logs"
  }
  assert {
    condition     = length(aws_cloudwatch_log_metric_filter.this) == 4 && length(aws_cloudwatch_metric_alarm.this) == 4
    error_message = "Expected root, IAM policy, access key, console-no-MFA."
  }
}

run "enabled_without_log_group_is_rejected" {
  command = plan
  variables {
    enabled = true
  }
  expect_failures = [var.cloudtrail_log_group_name]
}
