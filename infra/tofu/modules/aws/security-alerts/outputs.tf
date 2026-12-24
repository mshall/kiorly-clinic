output "topic_arn" {
  description = "Security alerts topic ARN, or null while disabled."
  value       = one(aws_sns_topic.security[*].arn)
}

output "alarm_names" {
  description = "Security alarm names, empty while disabled."
  value       = [for a in aws_cloudwatch_metric_alarm.this : a.alarm_name]
}
