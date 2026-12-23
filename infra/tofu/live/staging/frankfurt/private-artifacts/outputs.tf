output "bucket" {
  description = "Private artifact bucket (set as KX_PRIVATE_BUCKET in the consumer fetch script)."
  value       = aws_s3_bucket.this.id
}

output "prefix" {
  description = "Key prefix of the erx-core artifacts."
  value       = local.prefix
}

output "read_role_arn" {
  description = "Set as repo variable AWS_ERX_CORE_READ_ROLE_ARN in each consumer repo."
  value       = module.ci_oidc.role_arns["kx-erx-core-read"]
}

output "publish_role_arn" {
  description = "Set as repo variable AWS_ERX_CORE_PUBLISH_ROLE_ARN in the erx-core repo."
  value       = module.ci_oidc.role_arns["kx-erx-core-publish"]
}

output "read_trust_subjects" {
  description = "OIDC sub claims allowed to assume the read role (named repos on main, plus same-repo pull_request when enabled)."
  value       = local.read_subjects
}

output "read_trust_workflow_refs" {
  description = "job_workflow_ref patterns the read role is pinned to (repo, workflow file, ref)."
  value       = local.read_workflow_refs
}
