output "worker_role_arn" {
  value = module.media_purge_worker.worker_role_arn
}

output "job_queue_url" {
  value = module.media_purge_worker.job_queue_url
}

output "producer_policy_json" {
  value = module.media_purge_worker.producer_policy_json
}

output "worker_policy_json" {
  value = module.media_purge_worker.worker_policy_json
}

output "required_tenant_tags" {
  value = module.media_purge_worker.required_tenant_tags
}
