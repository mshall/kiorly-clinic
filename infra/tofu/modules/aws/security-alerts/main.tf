# Security alert skeleton (CIS-style CloudTrail metric filters). DISABLED by default.
# Needs an existing trail that writes to CloudWatch Logs (W62 measured: no trail in TEST), supplied through
# cloudtrail_log_group_name. Creating the trail, its bucket and role is a separate, cost-approved step.
#
# COST (ESTIMATE, not measured, list prices differ by region; verify before enabling):
#   - 4 standard CloudWatch alarms: about 0.10 USD each per month = about 0.40 USD
#   - CloudTrail log ingestion into CloudWatch Logs: about 0.50 USD per GB; a quiet single account is typically
#     well under 1 GB per month, so under about 1 USD, but volume is account-dependent
#   - first copy of management events in CloudTrail is free; S3 storage for the trail is cents at this scale
#   - SNS email is inside the free tier
# Total ESTIMATE: low single-digit USD per month. Conflicts with the zero-spend rule until the founder approves.
data "aws_caller_identity" "current" {}

locals {
  on        = var.enabled
  namespace = "Kiorly/Security/${var.name}"
  tags      = merge(var.tags, { Purpose = "kiorly-security-alerts" })

  filters = {
    RootLogin = {
      pattern     = "{ $.userIdentity.type = \"Root\" && $.userIdentity.invokedBy NOT EXISTS && $.eventType != \"AwsServiceEvent\" }"
      description = "Root account used."
    }
    IamPolicyChange = {
      pattern     = "{ ($.eventName = DeleteGroupPolicy) || ($.eventName = DeleteRolePolicy) || ($.eventName = DeleteUserPolicy) || ($.eventName = PutGroupPolicy) || ($.eventName = PutRolePolicy) || ($.eventName = PutUserPolicy) || ($.eventName = CreatePolicy) || ($.eventName = DeletePolicy) || ($.eventName = CreatePolicyVersion) || ($.eventName = DeletePolicyVersion) || ($.eventName = AttachRolePolicy) || ($.eventName = DetachRolePolicy) || ($.eventName = AttachUserPolicy) || ($.eventName = DetachUserPolicy) || ($.eventName = AttachGroupPolicy) || ($.eventName = DetachGroupPolicy) }"
      description = "IAM policy created, changed, attached or detached."
    }
    AccessKeyCreated = {
      pattern     = "{ ($.eventSource = iam.amazonaws.com) && ($.eventName = CreateAccessKey) }"
      description = "IAM access key created."
    }
    ConsoleLoginNoMfa = {
      pattern     = "{ ($.eventName = ConsoleLogin) && ($.additionalEventData.MFAUsed != \"Yes\") && ($.responseElements.ConsoleLogin = \"Success\") }"
      description = "Console login succeeded without MFA (federated or SSO logins also report No: review before paging on it)."
    }
  }
}

resource "aws_sns_topic" "security" {
  count             = local.on ? 1 : 0
  name              = "${var.name}-security-alerts"
  kms_master_key_id = var.sns_kms_key_id
  tags              = local.tags
}

data "aws_iam_policy_document" "security" {
  count = local.on ? 1 : 0
  statement {
    sid       = "AllowCloudWatchPublish"
    actions   = ["sns:Publish"]
    resources = [aws_sns_topic.security[0].arn]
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

resource "aws_sns_topic_policy" "security" {
  count  = local.on ? 1 : 0
  arn    = aws_sns_topic.security[0].arn
  policy = data.aws_iam_policy_document.security[0].json
}

resource "aws_sns_topic_subscription" "email" {
  for_each  = local.on ? toset(var.alarm_emails) : toset([])
  topic_arn = aws_sns_topic.security[0].arn
  protocol  = "email"
  endpoint  = each.value
}

resource "aws_sns_topic_subscription" "webhook" {
  for_each  = local.on ? toset(var.alarm_webhook_urls) : toset([])
  topic_arn = aws_sns_topic.security[0].arn
  protocol  = "https"
  endpoint  = each.value
}

resource "aws_cloudwatch_log_metric_filter" "this" {
  for_each       = local.on ? local.filters : {}
  name           = "${var.name}-sec-${lower(each.key)}"
  log_group_name = var.cloudtrail_log_group_name
  pattern        = each.value.pattern

  metric_transformation {
    name      = "Security${each.key}"
    namespace = local.namespace
    value     = "1"
    unit      = "Count"
  }
}

resource "aws_cloudwatch_metric_alarm" "this" {
  for_each            = local.on ? local.filters : {}
  alarm_name          = "${var.name}-sec-${lower(each.key)}"
  alarm_description   = "${each.value.description} Runbook: _docs/ops/ALERT_POLICY.md#security. Severity: page."
  namespace           = local.namespace
  metric_name         = "Security${each.key}"
  statistic           = "Sum"
  period              = 300
  evaluation_periods  = 1
  threshold           = 0
  comparison_operator = "GreaterThanThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = [aws_sns_topic.security[0].arn]
  ok_actions          = [aws_sns_topic.security[0].arn]
  tags                = local.tags
  depends_on          = [aws_cloudwatch_log_metric_filter.this]
}
