variable "name" {
  description = "Resource name prefix, for example kiorly-media-purge-test."
  type        = string
}

variable "environment" {
  description = "Environment label. Also the value the distribution tenants must carry in the kiorly-environment tag for the role condition to match."
  type        = string
  validation {
    condition     = contains(["test", "staging"], var.environment)
    error_message = "Only test or staging in this slice. Production needs a separate founder approval and a separate change."
  }
}

variable "distribution_tenant_ids" {
  description = "CloudFront distribution tenant ids the worker may invalidate. Explicit list: no wildcard, never a distribution id."
  type        = list(string)
  validation {
    condition     = length(var.distribution_tenant_ids) > 0 && alltrue([for t in var.distribution_tenant_ids : can(regex("^[A-Za-z0-9_-]{4,64}$", t))])
    error_message = "distribution_tenant_ids must be a non-empty list of plain tenant ids (no wildcard)."
  }
}

variable "purge_tag_key" {
  description = "Tag key a distribution tenant must carry (value purge_tag_value) before the role can touch it. Only aws:ResourceTag is a supported condition key for these actions."
  type        = string
  default     = "kiorly-media-purge"
}

variable "purge_tag_value" {
  description = "Value of the purge tag a distribution tenant must carry."
  type        = string
  default     = "enabled"
}

variable "environment_tag_key" {
  description = "Tag key holding the environment label on distribution tenants (IAM condition)."
  type        = string
  default     = "kiorly-environment"
}

variable "queue_visibility_timeout_seconds" {
  description = "Visibility timeout of the purge job queue in seconds."
  type        = number
  default     = 120
}

variable "max_receive_count" {
  description = "Receives before a message moves to the dead letter queue."
  type        = number
  default     = 5
}

variable "log_retention_days" {
  description = "CloudWatch log retention for the worker in days."
  type        = number
  default     = 30
}

variable "alarm_topic_arn" {
  description = "Existing SNS topic for alarms. null = alarms are created without an action (visible in the console only)."
  type        = string
  default     = null
}

variable "enable_worker" {
  description = "Create the Lambda worker. Default false: the first plan creates only the role, queues, table, log group and alarms."
  type        = bool
  default     = false
}

variable "worker_package_path" {
  description = "Path to the built worker zip. Required when enable_worker = true."
  type        = string
  default     = null
}

variable "worker_environment" {
  description = "Non-secret worker settings (no credentials)."
  type        = map(string)
  default     = {}
}

variable "tags" {
  description = "Tags applied to every resource."
  type        = map(string)
  default     = {}
}
