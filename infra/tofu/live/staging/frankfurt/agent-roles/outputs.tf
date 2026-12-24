output "role_names" {
  description = "Names of the temporary roles (no account id)."
  value       = { for k, r in aws_iam_role.this : k => r.name }
}

output "role_arns" {
  description = "Role ARNs. Contains the account id: do not paste into public places."
  value       = { for k, r in aws_iam_role.this : k => r.arn }
  sensitive   = true
}
