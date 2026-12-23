variable "name" {
  description = "Name prefix, for example kiorly-provider-sites-test."
  type        = string
}

variable "wildcard_zone_name" {
  description = "Dedicated TEST zone that owns the single-label wildcard, for example test.kiorly.com. Must already exist (this module never creates or changes a production zone)."
  type        = string

  validation {
    condition     = can(regex("^test\\.", var.wildcard_zone_name)) || can(regex("\\.test\\.", var.wildcard_zone_name))
    error_message = "wildcard_zone_name must be a TEST zone (starts with 'test.' or contains '.test.')."
  }
}

variable "wildcard_zone_id" {
  description = "Route 53 hosted zone id of wildcard_zone_name (existing TEST zone)."
  type        = string
}

variable "origin_domain" {
  description = "Shared site renderer origin host (one multi-tenant renderer; no per-provider origin)."
  type        = string
}

variable "origin_edge_secret" {
  description = "HMAC key the edge signs x-kiorly-edge-* with. Must equal the first entry of the origin's PROVIDER_SITE_INGRESS_SECRETS. Supplied from Secrets Manager by the caller, never committed."
  type        = string
  sensitive   = true

  validation {
    condition     = can(regex("^[^,[:space:]]{32,}$", var.origin_edge_secret))
    error_message = "origin_edge_secret needs at least 32 characters, without commas or whitespace (the origin reads a comma list and trims it)."
  }
}

variable "create_validation_records" {
  description = "Create the ACM DNS validation CNAMEs in the TEST zone."
  type        = bool
  default     = true
}

variable "create_wildcard_dns" {
  description = "Create the *.<zone> CNAME to the edge. Keep false until existing exact records and wildcard behaviour are inventoried (docs/provider-domains/TLS_EDGE_CONTRACT.md section 6)."
  type        = bool
  default     = false
}

variable "enable_edge" {
  description = "Create the shared multi-tenant distribution and wildcard tenant. False = certificate and alarms only."
  type        = bool
  default     = true
}

variable "custom_tenants" {
  description = "External hostnames (fixtures only in TEST). Key = tenant name. Add a key only after DNS control is verified. certificate_arn null = CloudFront-managed certificate (needs routing in place first)."
  type = map(object({
    domains         = list(string)
    certificate_arn = optional(string)
  }))
  default = {}

  validation {
    condition     = alltrue(flatten([for t in values(var.custom_tenants) : [for d in t.domains : !can(regex("^\\*", d))]]))
    error_message = "External tenants never use a wildcard hostname; list exact verified hosts."
  }
}

variable "cert_expiry_thresholds_days" {
  description = "ACM DaysToExpiry alarm thresholds (configurable, default 30/14/7)."
  type        = list(number)
  default     = [30, 14, 7]
}

variable "alarm_topic_arn" {
  description = "Existing SNS topic for alarms (TEST sink). Null creates a topic with no subscribers."
  type        = string
  default     = null
}

variable "web_acl_arn" {
  description = "Optional WAFv2 web ACL (us-east-1, CLOUDFRONT scope)."
  type        = string
  default     = null
}

variable "tags" {
  description = "Tags merged onto every resource."
  type        = map(string)
  default     = {}
}
