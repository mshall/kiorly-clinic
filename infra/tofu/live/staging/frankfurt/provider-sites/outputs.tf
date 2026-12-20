output "wildcard_certificate_arn" {
  description = "ARN of the wildcard ACM certificate used by the provider-site CloudFront distribution."
  value       = module.provider_site_edge.wildcard_certificate_arn
}

output "distribution_id" {
  description = "ID of the provider-site CloudFront distribution."
  value       = module.provider_site_edge.distribution_id
}

output "routing_target" {
  description = "DNS routing target (CloudFront domain) that provider-site hostnames point at."
  value       = module.provider_site_edge.routing_target
}

output "cert_alarm_names" {
  description = "Names of the CloudWatch alarms that watch the wildcard certificate."
  value       = module.provider_site_edge.cert_alarm_names
}
