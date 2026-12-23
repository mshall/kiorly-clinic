# Alert delivery detector. Two failure modes, both invisible today (W62: topics with no confirmed subscriber):
#   1. SNS tried to deliver and failed  -> alarm on AWS/SNS NumberOfNotificationsFailed.
#   2. Nothing was delivered at all (no confirmed subscriber, or alarms never fire) -> a daily synthetic publish
#      should yield >= 1 NumberOfNotificationsDelivered per day; zero for N days alarms (missing data = breaching).
# Both alarms notify a SEPARATE meta topic with its own recipients, so the watched endpoint is never the only
# path that reports its own death. Cost: SNS, EventBridge schedule rules and standard alarms; ESTIMATE under 1 USD
# per month per watched topic (2 alarms at about 0.10 USD each, publishes and mail inside free tier). Verify on the bill.
data "aws_caller_identity" "current" {}

locals {
  tags = merge(var.tags, { Purpose = "kiorly-alert-heartbeat" })
}

resource "aws_sns_topic" "meta" {
  name              = "${var.name}-alert-meta"
  kms_master_key_id = var.sns_kms_key_id
  tags              = local.tags
}

data "aws_iam_policy_document" "meta" {
  statement {
    sid       = "AllowCloudWatchPublish"
    actions   = ["sns:Publish"]
    resources = [aws_sns_topic.meta.arn]
    principals {
      type        = "Service"
      identifiers = ["cloudwatch.amazonaws.com"]
    }
    condition {
      test     = "StringEquals"
      variable = "aws:SourceAccount"
      values   = [data.aws_caller_identity.current.account_id]
    }
  }
}

resource "aws_sns_topic_policy" "meta" {
  arn    = aws_sns_topic.meta.arn
  policy = data.aws_iam_policy_document.meta.json
}

resource "aws_sns_topic_subscription" "meta_email" {
  for_each  = toset(var.meta_alarm_emails)
  topic_arn = aws_sns_topic.meta.arn
  protocol  = "email"
  endpoint  = each.value
}

resource "aws_sns_topic_subscription" "meta_webhook" {
  for_each  = toset(var.meta_alarm_webhook_urls)
  topic_arn = aws_sns_topic.meta.arn
  protocol  = "https"
  endpoint  = each.value
}

# 1. Delivery failures.
resource "aws_cloudwatch_metric_alarm" "delivery_failed" {
  for_each            = var.topics
  alarm_name          = "${var.name}-${each.key}-sns-delivery-failed"
  alarm_description   = "SNS failed to deliver a notification from topic ${each.value.name}. Check endpoint confirmation and bounces. Runbook: _docs/ops/ALERT_POLICY.md#delivery-failure. Severity: page."
  namespace           = "AWS/SNS"
  metric_name         = "NumberOfNotificationsFailed"
  dimensions          = { TopicName = each.value.name }
  statistic           = "Sum"
  period              = 300
  evaluation_periods  = 1
  threshold           = 0
  comparison_operator = "GreaterThanThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = [aws_sns_topic.meta.arn]
  ok_actions          = [aws_sns_topic.meta.arn]
  tags                = local.tags
}

# 2. Daily heartbeat publish (static text, no data).
resource "aws_cloudwatch_event_rule" "heartbeat" {
  for_each            = var.heartbeat_enabled ? var.topics : {}
  name                = "${var.name}-${each.key}-alert-heartbeat"
  description         = "Daily synthetic publish proving topic ${each.value.name} still reaches a subscriber."
  schedule_expression = var.heartbeat_schedule
  tags                = local.tags
}

resource "aws_cloudwatch_event_target" "heartbeat" {
  for_each = var.heartbeat_enabled ? var.topics : {}
  rule     = aws_cloudwatch_event_rule.heartbeat[each.key].name
  arn      = each.value.arn
  input    = jsonencode("HEARTBEAT. Scheduled delivery check for ${var.name}-${each.key}. No real event, no data. If you read this, alert delivery works.")
}

resource "aws_cloudwatch_metric_alarm" "heartbeat_missing" {
  for_each            = var.heartbeat_enabled ? var.topics : {}
  alarm_name          = "${var.name}-${each.key}-alert-heartbeat-missing"
  alarm_description   = "Topic ${each.value.name} delivered no notification for ${var.missing_heartbeat_days} day(s): no confirmed subscriber or the heartbeat is not running. Runbook: _docs/ops/ALERT_POLICY.md#delivery-failure. Severity: page."
  namespace           = "AWS/SNS"
  metric_name         = "NumberOfNotificationsDelivered"
  dimensions          = { TopicName = each.value.name }
  statistic           = "Sum"
  period              = 86400
  evaluation_periods  = var.missing_heartbeat_days
  datapoints_to_alarm = var.missing_heartbeat_days
  threshold           = 1
  comparison_operator = "LessThanThreshold"
  treat_missing_data  = "breaching"
  alarm_actions       = [aws_sns_topic.meta.arn]
  ok_actions          = [aws_sns_topic.meta.arn]
  tags                = local.tags
}
