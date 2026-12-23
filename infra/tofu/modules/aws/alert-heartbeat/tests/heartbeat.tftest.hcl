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
  topics = {
    pay = { name = "fixture-pay-alerts", arn = "arn:aws:sns:eu-central-1:123456789012:fixture-pay-alerts" }
  }
}

run "one_topic_gets_failure_and_heartbeat_alarms" {
  command = plan
  assert {
    condition     = length(output.alarm_names) == 2
    error_message = "Expected delivery-failed and heartbeat-missing alarms per topic."
  }
  assert {
    condition     = aws_cloudwatch_metric_alarm.heartbeat_missing["pay"].treat_missing_data == "breaching"
    error_message = "Missing delivery data must breach."
  }
}

run "heartbeat_can_be_disabled" {
  command = plan
  variables {
    heartbeat_enabled = false
  }
  assert {
    condition     = length(aws_cloudwatch_event_rule.heartbeat) == 0 && length(output.alarm_names) == 1
    error_message = "Disabled heartbeat keeps only the failure alarm."
  }
}
