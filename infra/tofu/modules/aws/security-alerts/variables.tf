variable "enabled" {
  description = "Master switch. false (default) creates NOTHING: this skeleton has a cost (see README) and needs a CloudTrail trail that delivers to CloudWatch Logs. Do not enable without the founder cost approval."
  type        = bool
  default     = false
}

variable "name" {
  description = "Name prefix (<product>-<env>)."
  type        = string
}

variable "cloudtrail_log_group_name" {
  description = "CloudWatch Logs group that receives CloudTrail events (same region as this module). Required when enabled."
  type        = string
  default     = null
  validation {
    condition     = !var.enabled || var.cloudtrail_log_group_name != null
    error_message = "cloudtrail_log_group_name is required when enabled = true."
  }
}

variable "alarm_emails" {
  description = "Email recipients of the security topic. Default empty = alarms exist but nobody is told (NEEDS_HUMAN: security role address)."
  type        = list(string)
  default     = []
}

variable "alarm_webhook_urls" {
  description = "Optional HTTPS endpoints on the security topic."
  type        = list(string)
  default     = []
}

variable "sns_kms_key_id" {
  description = "KMS key id or ARN for the security topic. null = unencrypted."
  type        = string
  default     = null
}

variable "tags" {
  description = "Tags merged onto every resource."
  type        = map(string)
  default     = {}
}
