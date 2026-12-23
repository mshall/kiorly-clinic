variable "name" {
  description = "Name prefix (<product>-<env>)."
  type        = string
}

variable "monthly_limit_usd" {
  description = "Estimated-charges level (USD, month to date) that raises the alarm. Set to the approved monthly ceiling for the account."
  type        = number
}

variable "alarm_emails" {
  description = "Cost alert recipients. Pass the founder's verified operational address through a variable or secret reference (for example TF_VAR_alert_emails); never write it in a tracked file. Default empty = alarm exists, nobody is told."
  type        = list(string)
  default     = []
}

variable "sns_kms_key_id" {
  description = "KMS key id or ARN for the topic. null = unencrypted."
  type        = string
  default     = null
}

variable "tags" {
  description = "Tags merged onto every resource."
  type        = map(string)
  default     = {}
}
