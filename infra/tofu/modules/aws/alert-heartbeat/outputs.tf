output "meta_topic_arn" {
  description = "Meta topic that reports delivery failures and missing heartbeats."
  value       = aws_sns_topic.meta.arn
}

output "alarm_names" {
  description = "Delivery-failure and heartbeat alarm names."
  value = concat(
    [for a in aws_cloudwatch_metric_alarm.delivery_failed : a.alarm_name],
    [for a in aws_cloudwatch_metric_alarm.heartbeat_missing : a.alarm_name],
  )
}
