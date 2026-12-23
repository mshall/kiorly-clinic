output "topic_arn" {
  description = "Cost alerts SNS topic ARN."
  value       = aws_sns_topic.cost.arn
}

output "alarm_names" {
  description = "Cost alarm names."
  value       = [aws_cloudwatch_metric_alarm.estimated_charges.alarm_name]
}
