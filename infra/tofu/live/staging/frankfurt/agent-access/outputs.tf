output "agent_role_arns" {
  description = "Agent role ARNs keyed by role name (agent-<id>-ro)."
  value       = module.agent_access.role_arns
}

output "boundary_policy_arn" {
  description = "Permissions boundary attached to every agent role."
  value       = module.agent_access.boundary_policy_arn
}

output "session_name_convention" {
  description = "Required role-session-name pattern."
  value       = module.agent_access.session_name_convention
}
