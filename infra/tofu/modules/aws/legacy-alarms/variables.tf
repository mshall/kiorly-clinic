variable "name" {
  description = "Name prefix (<product>-<env>)."
  type        = string
}

variable "alarm_topic_arn" {
  description = "Existing alerts topic ARN that receives these alarms (for example the infra topic of the stack). Recipients live on that topic."
  type        = string
}

variable "rds_identifiers" {
  description = "RDS instance identifiers of legacy stacks to cover (CPU and free storage alarm each). Empty = none."
  type        = list(string)
  default     = []
}

variable "apprunner_services" {
  description = "App Runner services of legacy stacks to cover (5xx alarm each). Map key is a static label; value is the ServiceName and ServiceID dimension pair."
  type = map(object({
    service_name = string
    service_id   = string
  }))
  default = {}
}

variable "rds_cpu_percent" {
  description = "RDS CPU alarm threshold in percent."
  type        = number
  default     = 85
}

variable "rds_free_storage_bytes" {
  description = "Alarm when RDS free storage drops below this many bytes (default 5 GiB)."
  type        = number
  default     = 5368709120
}

variable "tags" {
  description = "Tags merged onto every resource."
  type        = map(string)
  default     = {}
}
