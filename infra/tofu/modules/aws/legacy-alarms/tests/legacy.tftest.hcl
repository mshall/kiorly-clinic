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
  name            = "fixture-test"
  alarm_topic_arn = "arn:aws:sns:eu-central-1:123456789012:fixture"
}

run "default_creates_nothing" {
  command = plan
  assert {
    condition     = length(output.alarm_names) == 0
    error_message = "No targets, no alarms."
  }
}

run "two_rds_one_apprunner" {
  command = plan
  variables {
    rds_identifiers    = ["fixture-db-a", "fixture-db-b"]
    apprunner_services = { a = { service_name = "fixture", service_id = "abc" } }
  }
  assert {
    condition     = length(output.alarm_names) == 5
    error_message = "2 RDS x 2 alarms + 1 App Runner."
  }
}
