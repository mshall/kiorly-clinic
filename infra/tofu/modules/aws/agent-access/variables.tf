variable "environment" {
  description = "Environment this module instance serves. Only `test` is accepted: agents never receive production access."
  type        = string
  default     = "test"
  validation {
    condition     = var.environment == "test"
    error_message = "agent-access only supports environment = \"test\". Production access for agents is not a configuration option."
  }
}

variable "expected_account_id" {
  description = "12-digit id of the TEST account this module may be applied to. A precondition fails the plan in any other account (never put the legacy account here)."
  type        = string
  validation {
    condition     = can(regex("^[0-9]{12}$", var.expected_account_id))
    error_message = "expected_account_id must be a 12-digit AWS account id."
  }
}

variable "oidc_provider_arn" {
  description = "ARN of the existing GitHub OIDC provider (output `provider_arn` of the ci-oidc module). This module never creates the provider."
  type        = string
}

variable "human_assumer_principal_arns" {
  description = "Role ARNs (for example IAM Identity Center permission-set roles) of the humans who may start an agent session for local work. Empty = no local sessions, CI only."
  type        = list(string)
  default     = []
}

variable "allowed_regions" {
  description = "Regions agents may call (global services are exempt). The boundary denies everything else."
  type        = list(string)
  default     = ["eu-central-1", "us-east-1"]
}

variable "state_bucket_object_arns" {
  description = "Object ARNs (arn:aws:s3:::bucket/*) of OpenTofu state buckets that read-only roles may read. All other S3 object reads and data-plane table reads are denied unless deny_data_plane_read is false."
  type        = list(string)
  default     = []
}

variable "deny_data_plane_read" {
  description = "Deny object and table data reads (s3:GetObject*, dynamodb reads) except on state_bucket_object_arns."
  type        = bool
  default     = true
}

variable "deny_secret_value_read" {
  description = "Deny reading secret values and decrypting parameters. Keep true: agents must never see secret values."
  type        = bool
  default     = true
}

variable "deny_destructive" {
  description = "Deny deletion of databases, buckets and tables by agent roles (a human does these)."
  type        = bool
  default     = true
}

variable "agents" {
  description = <<-E
    One entry per development agent, keyed by agent id (cursor, claude, deepseek, ...).
    github_subjects: full OIDC `sub` claims allowed to assume the roles from CI (for example repo:mshall/kiorly-clinic:ref:refs/heads/cursor/*).
    test_scoped_statements: optional allow-list for the separate `agent-<id>-test` role; empty = no such role is created.
  E
  type = map(object({
    family          = string
    description     = string
    github_subjects = optional(list(string), [])
    session_seconds = optional(number, 3600)
    test_scoped_statements = optional(list(object({
      sid       = string
      actions   = list(string)
      resources = list(string)
    })), [])
  }))

  validation {
    condition     = alltrue([for k, a in var.agents : can(regex("^[a-z][a-z0-9-]{1,23}$", k))])
    error_message = "Agent ids must be lowercase letters, digits and dashes, 2 to 24 chars, starting with a letter."
  }
  validation {
    condition     = alltrue([for k, a in var.agents : contains(["claude", "deepseek", "cursor", "other"], a.family)])
    error_message = "family must be one of claude, deepseek, cursor, other."
  }
  validation {
    condition = alltrue(flatten([for k, a in var.agents : [
      for s in a.github_subjects : can(regex("^repo:mshall/[A-Za-z0-9._-]+:(ref:refs/heads/[A-Za-z0-9._/*-]+|pull_request|environment:[A-Za-z0-9._-]+)$", s))
    ]]))
    error_message = "github_subjects must name one repo under mshall/ and one ref, pull_request or environment; no repo wildcards."
  }
  validation {
    condition     = alltrue([for k, a in var.agents : a.session_seconds >= 900 && a.session_seconds <= 14400])
    error_message = "session_seconds must be between 900 and 14400."
  }
  validation {
    condition = alltrue(flatten([for k, a in var.agents : [
      for s in a.test_scoped_statements : alltrue([for r in s.resources : r != "*"])
    ]]))
    error_message = "test_scoped_statements must not use Resource \"*\"; name the resources of the task."
  }
  validation {
    condition = alltrue(flatten([for k, a in var.agents : [
      for s in a.test_scoped_statements : alltrue([for act in s.actions : !can(regex("^(\\*|[a-z0-9-]+:\\*|iam:|organizations:|account:|sts:|sso:|kms:|cloudtrail:|billing:|ce:|budgets:)", act))])
    ]]))
    error_message = "test_scoped_statements must not use \"*\" or service-wide wildcards and must not include iam, organizations, account, sts, sso, kms, cloudtrail or billing actions."
  }
}

variable "tags" {
  description = "Tags merged onto every resource."
  type        = map(string)
  default     = {}
}
