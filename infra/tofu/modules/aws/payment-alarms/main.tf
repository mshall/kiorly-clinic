# SINGLE SOURCE OF TRUTH (W81, 24 Dec 2026): the live kx-test alarm `kx-test-pay-metrics-feed-missing` is created by the workspace
# module infra/tofu/modules/payment_alarms (generated from platform/observability/payments/definitions.ts; MEASURED: live alarm tags carry
# Purpose=kiorly-pay-alerts, ManagedBy=opentofu, no Owner/Escalation, namespace Kiorex/test). Do NOT instantiate this module with name=kx-test
# (or any name whose alarm names already exist) until the workspace one is retired: two states would overwrite one alarm by name.
# To use it elsewhere, pass a distinct `name`, or rename the heartbeat alarm below with a `-heartbeat` suffix first.
# Payment alarm set per product stack. Additive and self-contained: one topic and its alarms per product and
# environment (no shared topic, no central bottleneck). Alarm bodies are static text plus alarm name, reason and
# metric values; no patient data, credentials or payment secrets (see _docs/ops/ALERT_POLICY.md).
#
# alarm_emails defaults to []: with no recipients the alarms exist and change state, but NOTHING reaches a human.
# That is the state W62 measured on TEST and is only acceptable until the founder names recipients.
data "aws_caller_identity" "current" {}

locals {
  namespace = coalesce(var.metric_namespace, "Kiorly/${var.env}")
  dims      = { (var.metric_dimension_name) = var.env }
  tags      = merge(var.tags, { Purpose = "kiorly-pay-alerts", Owner = var.owner, Escalation = var.escalation })
  actions   = [aws_sns_topic.pay.arn]
}

resource "aws_sns_topic" "pay" {
  name              = "${var.name}-pay-alerts"
  kms_master_key_id = var.sns_kms_key_id
  tags              = local.tags
}

data "aws_iam_policy_document" "pay" {
  statement {
    sid       = "AllowCloudWatchAndEventBridgePublish"
    actions   = ["sns:Publish"]
    resources = [aws_sns_topic.pay.arn]
    principals {
      type        = "Service"
      identifiers = ["cloudwatch.amazonaws.com", "events.amazonaws.com"]
    }
    condition {
      test     = "StringEquals"
      variable = "aws:SourceAccount"
      values   = [data.aws_caller_identity.current.account_id]
    }
  }
}

resource "aws_sns_topic_policy" "pay" {
  arn    = aws_sns_topic.pay.arn
  policy = data.aws_iam_policy_document.pay.json
}

resource "aws_sns_topic_subscription" "email" {
  for_each  = toset(var.alarm_emails)
  topic_arn = aws_sns_topic.pay.arn
  protocol  = "email"
  endpoint  = each.value # each recipient confirms once; unconfirmed after 3 days is dropped by AWS
}

resource "aws_sns_topic_subscription" "webhook" {
  for_each  = toset(var.alarm_webhook_urls)
  topic_arn = aws_sns_topic.pay.arn
  protocol  = "https"
  endpoint  = each.value
}

# 1. Payment failure rate (metric math). Only alarms once enough attempts exist.
resource "aws_cloudwatch_metric_alarm" "failure_rate" {
  alarm_name          = "${var.name}-pay-failure-rate"
  alarm_description   = "Payment failure rate above ${var.failure_rate_threshold_percent} percent over 1 h (at least ${var.failure_rate_min_attempts} attempts). Runbook: _docs/ops/ALERT_POLICY.md#payments. Severity: page."
  comparison_operator = "GreaterThanThreshold"
  threshold           = var.failure_rate_threshold_percent
  evaluation_periods  = 3
  datapoints_to_alarm = 3
  treat_missing_data  = "notBreaching" # a silent feed is caught by the heartbeat alarm, not here
  alarm_actions       = local.actions
  ok_actions          = local.actions
  tags                = local.tags

  metric_query {
    id          = "rate"
    expression  = "IF(total >= ${var.failure_rate_min_attempts}, 100 * failed / total, 0)"
    label       = "failed percent"
    return_data = true
  }
  metric_query {
    id = "failed"
    metric {
      namespace   = local.namespace
      metric_name = var.failure_metric_name
      dimensions  = local.dims
      period      = 300
      stat        = "Maximum"
    }
  }
  metric_query {
    id = "total"
    metric {
      namespace   = local.namespace
      metric_name = var.attempts_metric_name
      dimensions  = local.dims
      period      = 300
      stat        = "Maximum"
    }
  }
}

# 2. Webhook backlog (pending or dead inbox rows).
resource "aws_cloudwatch_metric_alarm" "webhook_backlog" {
  alarm_name          = "${var.name}-pay-webhook-backlog"
  alarm_description   = "Payment webhook inbox has dead or stuck rows. Runbook: _docs/ops/ALERT_POLICY.md#payments. Severity: ticket."
  namespace           = local.namespace
  metric_name         = var.webhook_backlog_metric_name
  dimensions          = local.dims
  statistic           = "Maximum"
  period              = 300
  evaluation_periods  = 3
  threshold           = var.webhook_backlog_threshold
  comparison_operator = "GreaterThanThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = local.actions
  ok_actions          = local.actions
  tags                = local.tags
}

# 2b. Real SQS dead-letter queues (none exist today; for_each over an empty list creates nothing).
resource "aws_cloudwatch_metric_alarm" "dlq" {
  for_each            = toset(var.dlq_queue_names)
  alarm_name          = "${var.name}-pay-dlq-${each.value}"
  alarm_description   = "Dead-letter queue ${each.value} holds messages. Runbook: _docs/ops/ALERT_POLICY.md#payments. Severity: ticket."
  namespace           = "AWS/SQS"
  metric_name         = "ApproximateNumberOfMessagesVisible"
  dimensions          = { QueueName = each.value }
  statistic           = "Maximum"
  period              = 300
  evaluation_periods  = 1
  threshold           = 0
  comparison_operator = "GreaterThanThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = local.actions
  ok_actions          = local.actions
  tags                = local.tags
}

# 3. Unknown-state payment attempts (provider outcome unknown; money may have moved).
resource "aws_cloudwatch_metric_alarm" "unknown_attempts" {
  alarm_name          = "${var.name}-pay-unknown-attempts"
  alarm_description   = "Payment attempts with an unknown provider outcome for ${var.unknown_attempts_evaluation_minutes} min. Do not fail over or retry blindly. Runbook: _docs/ops/ALERT_POLICY.md#payments. Severity: page."
  namespace           = local.namespace
  metric_name         = var.unknown_attempts_metric_name
  dimensions          = local.dims
  statistic           = "Maximum"
  period              = 60
  evaluation_periods  = var.unknown_attempts_evaluation_minutes
  datapoints_to_alarm = var.unknown_attempts_evaluation_minutes
  threshold           = var.unknown_attempts_threshold
  comparison_operator = "GreaterThanThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = local.actions
  ok_actions          = local.actions
  tags                = local.tags
}

# 4. Metrics-feed heartbeat: missing data = breaching, because a dead feed silences every alarm above.
resource "aws_cloudwatch_metric_alarm" "feed_heartbeat" {
  alarm_name          = "${var.name}-pay-metrics-feed-missing"
  alarm_description   = "No payment metrics for ${var.heartbeat_missing_minutes} min: the feed (host timer) is down and the other payment alarms are blind. Runbook: _docs/ops/ALERT_POLICY.md#payments. Severity: page."
  namespace           = local.namespace
  metric_name         = var.heartbeat_metric_name
  dimensions          = local.dims
  statistic           = "SampleCount"
  period              = 60
  evaluation_periods  = var.heartbeat_missing_minutes
  datapoints_to_alarm = var.heartbeat_missing_minutes
  threshold           = 1
  comparison_operator = "LessThanThreshold"
  treat_missing_data  = "breaching"
  alarm_actions       = local.actions
  ok_actions          = local.actions
  tags                = local.tags
}
