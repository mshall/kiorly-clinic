variable "aws_account_id" {
  description = "AWS account id of the TEST account (provider allowed_account_ids guard)."
  type        = string
}

variable "wildcard_zone_name" {
  description = "Existing dedicated TEST zone, for example test.kiorly.com."
  type        = string
  default     = "test.kiorly.com"
}

variable "wildcard_zone_id" {
  description = "Hosted zone id of the TEST zone. NEEDS_HUMAN: confirm the zone exists in the TEST account."
  type        = string
}

variable "origin_domain" {
  description = "Host of the shared site renderer origin (TEST)."
  type        = string
}

variable "origin_edge_secret" {
  description = "Ingress HMAC signing key, same value as the origin's current PROVIDER_SITE_INGRESS_SECRETS entry (from Secrets Manager via TF_VAR_origin_edge_secret)."
  type        = string
  sensitive   = true
}

variable "create_wildcard_dns" {
  description = "Create the wildcard CNAME. Only after a record inventory of the zone (TLS_EDGE_CONTRACT.md section 6)."
  type        = bool
  default     = false
}

variable "custom_tenants" {
  description = "Verified external fixture hostnames (TEST fixtures only)."
  type = map(object({
    domains         = list(string)
    certificate_arn = optional(string)
  }))
  default = {}
}

variable "alarm_topic_arn" {
  description = "Existing TEST alarm topic."
  type        = string
  default     = null
}

variable "create_validation_records" {
  description = "Own the ACM validation CNAME. False in TEST: the same name and value already exist in the zone for the existing wildcard certificate (owned by another stack), so ACM validates against it and this stack must not own or destroy it. The certificate and wildcard tenant are created either way."
  type        = bool
  default     = true
}
