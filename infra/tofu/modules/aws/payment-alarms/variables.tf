variable "name" {
  description = "Name prefix (<product>-<env>), e.g. kiorly-pay-test."
  type        = string
}

variable "env" {
  description = "Environment label used as the value of the metric dimension named by metric_dimension_name."
  type        = string
}

variable "metric_namespace" {
  description = "CloudWatch namespace the payment metrics feed publishes into. The TEST feed (host timer kx-pay-metrics) still uses its legacy namespace; pass it explicitly there. null = Kiorly/<env>."
  type        = string
  default     = null
}

variable "metric_dimension_name" {
  description = "Dimension that carries the environment on every payment metric."
  type        = string
  default     = "Env"
}

variable "alarm_emails" {
  description = "Email recipients of the payment topic. Default empty: the topic and every alarm are created but nothing is delivered to a human until recipients are added (NEEDS_HUMAN: role address, never a personal one). Each recipient must confirm the AWS mail within 3 days, otherwise AWS drops the subscription."
  type        = list(string)
  default     = []
}

variable "alarm_webhook_urls" {
  description = "Optional HTTPS endpoints subscribed to the payment topic (pager bridge, or later the Messaging Hub as an EXTRA subscriber, never the only one)."
  type        = list(string)
  default     = []
}

variable "sns_kms_key_id" {
  description = "KMS key id or ARN for the topic. null = unencrypted (alarm payloads carry only alarm name, reason and metric values)."
  type        = string
  default     = null
}

variable "failure_metric_name" {
  description = "Metric: payment attempts that failed in the last hour (feed publishes a gauge). UNVERIFIED against the live feed: confirm the exact name before the first apply."
  type        = string
  default     = "kiorly_pay_attempts_failed_last_hour"
}

variable "attempts_metric_name" {
  description = "Metric: all payment attempts started in the last hour (denominator of the failure rate)."
  type        = string
  default     = "kiorly_pay_attempts_last_hour"
}

variable "failure_rate_threshold_percent" {
  description = "Alarm when failed / total attempts exceeds this percentage."
  type        = number
  default     = 25
}

variable "failure_rate_min_attempts" {
  description = "Minimum attempts in the window before the failure rate can alarm (avoids paging on 1 of 2)."
  type        = number
  default     = 10
}

variable "webhook_backlog_metric_name" {
  description = "Metric: webhook inbox rows that are pending or dead (webhook / DLQ depth equivalent)."
  type        = string
  default     = "kiorly_pay_webhook_inbox_dead"
}

variable "webhook_backlog_threshold" {
  description = "Alarm when the webhook backlog gauge is above this value."
  type        = number
  default     = 0
}

variable "dlq_queue_names" {
  description = "Names of SQS dead-letter queues to watch (ApproximateNumberOfMessagesVisible > 0). Empty today: there is no SQS queue in the stacks; add the DLQ name when the first queue is created."
  type        = list(string)
  default     = []
}

variable "unknown_attempts_metric_name" {
  description = "Metric: payment attempts whose provider outcome is unknown."
  type        = string
  default     = "kiorly_pay_unknown_attempts"
}

variable "unknown_attempts_threshold" {
  description = "Alarm when unknown-state attempts exceed this count."
  type        = number
  default     = 0
}

variable "unknown_attempts_evaluation_minutes" {
  description = "Unknown outcomes must persist this many consecutive minutes before alarming (an in-flight attempt is briefly unknown)."
  type        = number
  default     = 15
}

variable "heartbeat_metric_name" {
  description = "Metric the feed publishes every run; missing data means the feed is down and the other alarms are blind."
  type        = string
  default     = "kiorly_pay_ledger_imbalance_minor"
}

variable "heartbeat_missing_minutes" {
  description = "Minutes without any datapoint before the metrics-feed heartbeat alarm fires."
  type        = number
  default     = 15
}

variable "owner" {
  description = "Owner role recorded on the topic and alarms (role address or team, never a person)."
  type        = string
  default     = "payments-oncall"
}

variable "escalation" {
  description = "Escalation role recorded on the topic (second role address or team)."
  type        = string
  default     = "finance-owner"
}

variable "tags" {
  description = "Tags merged onto every resource."
  type        = map(string)
  default     = {}
}
