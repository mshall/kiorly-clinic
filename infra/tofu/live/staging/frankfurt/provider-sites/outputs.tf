output "wildcard_certificate_arn" {
  value = module.provider_site_edge.wildcard_certificate_arn
}

output "distribution_id" {
  value = module.provider_site_edge.distribution_id
}

output "routing_target" {
  value = module.provider_site_edge.routing_target
}

output "cert_alarm_names" {
  value = module.provider_site_edge.cert_alarm_names
}
