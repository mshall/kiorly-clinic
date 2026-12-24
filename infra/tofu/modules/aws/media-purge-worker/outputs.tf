output "worker_role_arn" {
  description = "Isolated execution role of the purge worker."
  value       = aws_iam_role.worker.arn
}

output "job_queue_url" {
  description = "URL of the purge job queue."
  value       = aws_sqs_queue.jobs.url
}

output "job_queue_arn" {
  description = "ARN of the purge job queue."
  value       = aws_sqs_queue.jobs.arn
}

output "dead_letter_queue_arn" {
  description = "ARN of the purge dead letter queue."
  value       = aws_sqs_queue.dlq.arn
}

output "job_table_name" {
  description = "Name of the purge job table."
  value       = aws_dynamodb_table.jobs.name
}

output "producer_policy_json" {
  description = "Attach to the product runtime role: it may only enqueue purge jobs. The runtime must hold no CloudFront permission."
  value       = jsonencode(local.producer_policy)
}

output "worker_policy_json" {
  description = "The exact worker policy, for the plan review."
  value       = jsonencode(local.worker_policy)
}

output "required_tenant_tags" {
  description = "Tags every listed distribution tenant must carry, otherwise the IAM condition denies the purge (fail safe)."
  value = {
    (var.purge_tag_key)       = var.purge_tag_value
    (var.environment_tag_key) = var.environment
  }
}
