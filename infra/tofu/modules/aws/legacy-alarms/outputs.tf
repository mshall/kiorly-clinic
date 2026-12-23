output "alarm_names" {
  description = "Legacy coverage alarm names."
  value = concat(
    [for a in aws_cloudwatch_metric_alarm.rds_cpu : a.alarm_name],
    [for a in aws_cloudwatch_metric_alarm.rds_storage : a.alarm_name],
    [for a in aws_cloudwatch_metric_alarm.apprunner_5xx : a.alarm_name],
  )
}
