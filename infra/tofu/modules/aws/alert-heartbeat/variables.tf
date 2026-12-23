variable "name" {
  description = "Name prefix (<product>-<env>)."
  type        = string
}

variable "topics" {
  description = "Alert topics to watch, keyed by a static label (for example pay, infra). name = SNS topic name (the TopicName metric dimension); arn = topic ARN. The topic policy must let events.amazonaws.com publish (the payment-alarms module already does)."
  type = map(object({
    name = string
    arn  = string
  }))
  default = {}
}

variable "meta_alarm_emails" {
  description = "Recipients of the separate meta topic that reports delivery failures and missing heartbeats. Use a DIFFERENT endpoint than the watched topics (second role address), otherwise a dead endpoint cannot report itself. Default empty = meta alarms exist but reach nobody (NEEDS_HUMAN)."
  type        = list(string)
  default     = []
}

variable "meta_alarm_webhook_urls" {
  description = "Optional HTTPS endpoints on the meta topic."
  type        = list(string)
  default     = []
}

variable "sns_kms_key_id" {
  description = "KMS key id or ARN for the meta topic. null = unencrypted."
  type        = string
  default     = null
}

variable "heartbeat_enabled" {
  description = "Publish a synthetic heartbeat message to every watched topic on a schedule. The message carries no data. Set false to keep only the delivery-failure alarms."
  type        = bool
  default     = true
}

variable "heartbeat_schedule" {
  description = "EventBridge schedule expression for the heartbeat publish. Daily keeps cost at zero; every recipient receives one short mail per schedule tick, so use a role mailbox with a filter."
  type        = string
  default     = "rate(1 day)"
}

variable "missing_heartbeat_days" {
  description = "Consecutive daily periods with zero delivered notifications before the missing-delivery alarm fires. Match this to heartbeat_schedule (daily: 2 tolerates one lost day)."
  type        = number
  default     = 2
}

variable "tags" {
  description = "Tags merged onto every resource."
  type        = map(string)
  default     = {}
}
