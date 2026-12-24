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
  env  = "test"
}

run "default_has_alarms_and_no_subscriber" {
  command = plan
  assert {
    condition     = length(output.alarm_names) == 4
    error_message = "Expected failure-rate, webhook, unknown-attempts and heartbeat alarms."
  }
  assert {
    condition     = length(aws_sns_topic_subscription.email) == 0 && output.has_subscribers == false
    error_message = "Default must create no subscription and say so."
  }
  assert {
    condition     = aws_cloudwatch_metric_alarm.feed_heartbeat.treat_missing_data == "breaching"
    error_message = "Heartbeat alarm must treat missing data as breaching."
  }
}

run "emails_and_dlq_add_resources" {
  command = plan
  variables {
    alarm_emails    = ["pay-oncall@example.invalid", "finance@example.invalid"]
    dlq_queue_names = ["fixture-dlq"]
  }
  assert {
    condition     = length(aws_sns_topic_subscription.email) == 2
    error_message = "One subscription per recipient."
  }
  assert {
    condition     = length(output.alarm_names) == 5
    error_message = "A DLQ adds one alarm."
  }
}
