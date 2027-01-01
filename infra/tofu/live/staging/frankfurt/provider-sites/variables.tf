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

variable "state_kms_key_id" {
  description = "KMS key for the client-side state and plan encryption (alias, key id or key ARN). Used by the encryption block in versions.tf; default is the neutral alias documented in Q-879 (the founder creates it on the approved key before the migration). Supply TF_VAR_state_kms_key_id to override."
  type        = string
  default     = "alias/kx-tofu-state"

  validation {
    condition     = length(trimspace(var.state_kms_key_id)) > 0
    error_message = "state_kms_key_id must not be empty."
  }
}

variable "state_kms_region" {
  description = "Region of the state encryption KMS key (same region as the state bucket)."
  type        = string
  default     = "eu-central-1"
}
