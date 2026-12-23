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
  name              = "fixture-test"
  monthly_limit_usd = 5
}

run "alarm_exists_without_subscriber" {
  command = plan
  assert {
    condition     = length(output.alarm_names) == 1 && length(aws_sns_topic_subscription.email) == 0
    error_message = "One billing alarm, no subscriber by default."
  }
}
