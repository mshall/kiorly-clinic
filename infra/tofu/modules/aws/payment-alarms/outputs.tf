output "topic_arn" {
  description = "Payment alerts SNS topic ARN (pass to alert-heartbeat as a monitored topic)."
  value       = aws_sns_topic.pay.arn
}

output "topic_name" {
  description = "Payment alerts SNS topic name."
  value       = aws_sns_topic.pay.name
}

output "alarm_names" {
  description = "Payment alarm names (runbook and drill checklist)."
  value = concat(
    [
      aws_cloudwatch_metric_alarm.failure_rate.alarm_name,
      aws_cloudwatch_metric_alarm.webhook_backlog.alarm_name,
      aws_cloudwatch_metric_alarm.unknown_attempts.alarm_name,
      aws_cloudwatch_metric_alarm.feed_heartbeat.alarm_name,
    ],
    [for a in aws_cloudwatch_metric_alarm.dlq : a.alarm_name],
  )
}

output "has_subscribers" {
  description = "False when no email or webhook is configured: alarms then reach nobody (documented default)."
  value       = length(var.alarm_emails) + length(var.alarm_webhook_urls) > 0
}
