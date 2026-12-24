variable "aws_account_id" {
  description = "AWS account id of the TEST account (provider allowed_account_ids guard). Pass with -var; not stored in the repository by this stack."
  type        = string
}

variable "distribution_tenant_ids" {
  description = "Distribution tenants of the TEST edge (output of the provider-sites stack). NEEDS_HUMAN: ids come from the applied edge; each must carry the two purge tags."
  type        = list(string)
}

variable "alarm_topic_arn" {
  description = "Existing SNS topic for alarms; null creates alarms without an action."
  type        = string
  default     = null
}

variable "enable_worker" {
  description = "Create the Lambda worker; default false."
  type        = bool
  default     = false
}

variable "worker_package_path" {
  description = "Path to the built worker zip, required when enable_worker is true."
  type        = string
  default     = null
}
