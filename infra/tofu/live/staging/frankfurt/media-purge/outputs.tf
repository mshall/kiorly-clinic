output "worker_role_arn" {
  description = "Isolated execution role of the purge worker."
  value       = module.media_purge_worker.worker_role_arn
}

output "job_queue_url" {
  description = "URL of the purge job queue."
  value       = module.media_purge_worker.job_queue_url
}

output "producer_policy_json" {
  description = "Policy for the product runtime: enqueue purge jobs only."
  value       = module.media_purge_worker.producer_policy_json
}

output "worker_policy_json" {
  description = "Exact worker policy, for the plan review."
  value       = module.media_purge_worker.worker_policy_json
}

output "required_tenant_tags" {
  description = "Tags every listed distribution tenant must carry."
  value       = module.media_purge_worker.required_tenant_tags
}
