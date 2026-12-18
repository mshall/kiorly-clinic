output "wildcard_certificate_arn" {
  description = "ACM wildcard certificate ARN (us-east-1)."
  value       = aws_acm_certificate.wildcard.arn
}

output "distribution_id" {
  description = "Shared multi-tenant distribution id (null when enable_edge = false)."
  value       = try(aws_cloudfront_multitenant_distribution.sites[0].id, null)
}

output "routing_target" {
  description = "Edge routing endpoint that customer CNAMEs and the wildcard record point to."
  value       = try(aws_cloudfront_multitenant_distribution.sites[0].domain_name, null)
}

output "cert_alarm_names" {
  description = "Expiry alarm names."
  value       = [for a in aws_cloudwatch_metric_alarm.cert_expiry : a.alarm_name]
}
