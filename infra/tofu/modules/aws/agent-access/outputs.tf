output "role_arns" {
  description = "Agent role ARNs keyed by role name (agent-<id>-ro, agent-<id>-test)."
  value       = { for k, r in aws_iam_role.agent : k => r.arn }
}

output "boundary_policy_arn" {
  description = "Permissions boundary attached to every agent role."
  value       = aws_iam_policy.boundary.arn
}

output "session_name_convention" {
  description = "Required role-session-name pattern; CloudTrail userIdentity.arn ends with it."
  value       = "<agent>-<task>, for example cursor-docs-pr12"
}
