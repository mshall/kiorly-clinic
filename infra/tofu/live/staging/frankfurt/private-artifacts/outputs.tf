output "bucket" {
  description = "Private artifact bucket (set as KX_PRIVATE_BUCKET in the consumer fetch script)."
  value       = aws_s3_bucket.this.id
}

output "prefix" {
  value = local.prefix
}

output "read_role_arn" {
  description = "Set as repo variable AWS_ERX_CORE_READ_ROLE_ARN in each consumer repo."
  value       = module.ci_oidc.role_arns["kx-erx-core-read"]
}

output "publish_role_arn" {
  description = "Set as repo variable AWS_ERX_CORE_PUBLISH_ROLE_ARN in the erx-core repo."
  value       = module.ci_oidc.role_arns["kx-erx-core-publish"]
}
