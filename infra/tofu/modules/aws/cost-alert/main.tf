# Cost alert: CloudWatch billing alarm on AWS/Billing EstimatedCharges (about 0.10 USD per month, ESTIMATE).
# The Billing metric exists only in us-east-1 and only after "Receive Billing Alerts" is enabled in the account
# billing preferences (an account-level setting, founder/operator step). Instantiate this module with an aws
# provider configured for us-east-1. Complements, does not replace, existing AWS Budgets.
data "aws_caller_identity" "current" {}

locals {
  tags = merge(var.tags, { Purpose = "kiorly-cost-alert" })
}

resource "aws_sns_topic" "cost" {
  name              = "${var.name}-cost-alerts"
  kms_master_key_id = var.sns_kms_key_id
  tags              = local.tags
}

data "aws_iam_policy_document" "cost" {
  statement {
    sid       = "AllowCloudWatchPublish"
    actions   = ["sns:Publish"]
    resources = [aws_sns_topic.cost.arn]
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

resource "aws_sns_topic_policy" "cost" {
  arn    = aws_sns_topic.cost.arn
  policy = data.aws_iam_policy_document.cost.json
}

resource "aws_sns_topic_subscription" "email" {
  for_each  = toset(var.alarm_emails)
  topic_arn = aws_sns_topic.cost.arn
  protocol  = "email"
  endpoint  = each.value
}

resource "aws_cloudwatch_metric_alarm" "estimated_charges" {
  alarm_name          = "${var.name}-cost-estimated-charges"
  alarm_description   = "Estimated month-to-date charges passed ${var.monthly_limit_usd} USD. Runbook: _docs/ops/ALERT_POLICY.md#cost. Severity: ticket (page above 2x)."
  namespace           = "AWS/Billing"
  metric_name         = "EstimatedCharges"
  dimensions          = { Currency = "USD" }
  statistic           = "Maximum"
  period              = 21600
  evaluation_periods  = 1
  threshold           = var.monthly_limit_usd
  comparison_operator = "GreaterThanThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = [aws_sns_topic.cost.arn]
  ok_actions          = [aws_sns_topic.cost.arn]
  tags                = local.tags
}
