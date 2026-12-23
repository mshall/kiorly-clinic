# Minimal alarm coverage for legacy stacks that have none (W62). Reads existing resources by identifier; creates
# only alarms: 2 per RDS instance, 1 per App Runner service (each about 0.10 USD per month, ESTIMATE).
locals {
  tags = merge(var.tags, { Purpose = "kiorly-legacy-alarms" })
}

resource "aws_cloudwatch_metric_alarm" "rds_cpu" {
  for_each            = toset(var.rds_identifiers)
  alarm_name          = "${var.name}-${each.value}-rds-cpu"
  alarm_description   = "RDS ${each.value} CPU above ${var.rds_cpu_percent} percent for 15 min. Runbook: _docs/ops/ALERT_POLICY.md#infra. Severity: ticket."
  namespace           = "AWS/RDS"
  metric_name         = "CPUUtilization"
  dimensions          = { DBInstanceIdentifier = each.value }
  statistic           = "Average"
  period              = 300
  evaluation_periods  = 3
  threshold           = var.rds_cpu_percent
  comparison_operator = "GreaterThanThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = [var.alarm_topic_arn]
  ok_actions          = [var.alarm_topic_arn]
  tags                = local.tags
}

resource "aws_cloudwatch_metric_alarm" "rds_storage" {
  for_each            = toset(var.rds_identifiers)
  alarm_name          = "${var.name}-${each.value}-rds-free-storage"
  alarm_description   = "RDS ${each.value} free storage below threshold. Runbook: _docs/ops/ALERT_POLICY.md#infra. Severity: page."
  namespace           = "AWS/RDS"
  metric_name         = "FreeStorageSpace"
  dimensions          = { DBInstanceIdentifier = each.value }
  statistic           = "Minimum"
  period              = 300
  evaluation_periods  = 1
  threshold           = var.rds_free_storage_bytes
  comparison_operator = "LessThanThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = [var.alarm_topic_arn]
  ok_actions          = [var.alarm_topic_arn]
  tags                = local.tags
}

resource "aws_cloudwatch_metric_alarm" "apprunner_5xx" {
  for_each            = var.apprunner_services
  alarm_name          = "${var.name}-${each.key}-apprunner-5xx"
  alarm_description   = "App Runner ${each.key} returned 5xx responses for 10 min. Runbook: _docs/ops/ALERT_POLICY.md#infra. Severity: ticket."
  namespace           = "AWS/AppRunner"
  metric_name         = "5xxStatusResponses"
  dimensions          = { ServiceName = each.value.service_name, ServiceID = each.value.service_id }
  statistic           = "Sum"
  period              = 300
  evaluation_periods  = 2
  threshold           = 5
  comparison_operator = "GreaterThanThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = [var.alarm_topic_arn]
  ok_actions          = [var.alarm_topic_arn]
  tags                = local.tags
}
