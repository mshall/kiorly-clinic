variable "region" {
  description = "Region of the state bucket (same region as the cell: frankfurt = eu-central-1)."
  type        = string
  default     = "eu-central-1"
}

variable "aws_account_id" {
  description = "Target AWS account id (guards against applying bootstrap to the wrong account)."
  type        = string
  validation {
    condition     = can(regex("^[0-9]{12}$", var.aws_account_id))
    error_message = "aws_account_id must be a 12-digit AWS account id."
  }
}

variable "environments" {
  description = "Environments hosted in THIS account: one state bucket + one apply role each. Single-account today: [staging, prod]. After HB05 multi-account: run per account with a single entry."
  type        = set(string)
  default     = ["staging", "prod"]
  validation {
    condition     = alltrue([for e in var.environments : contains(["staging", "prod"], e)])
    error_message = "environments may contain staging and prod."
  }
}

variable "region_short" {
  description = "Short region code used in the bucket name (kiorex-tofu-state-<env>-<short>)."
  type        = string
  default     = "euc1"
}

variable "state_kms_alias" {
  description = "Alias of the KMS key used for bucket SSE and OpenTofu client-side state encryption (must match backend.tf)."
  type        = string
  default     = "alias/kiorex-tofu-state"
}

variable "github_repos" {
  description = "GitHub repositories allowed to assume the roles. branches = refs allowed for the read-only plan role (PR plans use the pull_request subject)."
  type = map(object({
    branches = list(string)
    # GitHub's immutable OIDC subject prefix (repo:<owner>@<id>/<repo>@<id>), from
    # `gh api repos/<repo>/actions/oidc/customization/sub`. When set, the roles trust it IN ADDITION to the name-based subject.
    subject_prefix = optional(string)
  }))
  default = {
    "mshall/clinics-management" = { branches = ["main", "kiorly"] }
    "mshall/kiorly-clinic"      = { branches = ["main"], subject_prefix = "repo:mshall@2468189/kiorly-clinic@1228186725" }
    "mshall/kiorly-marketplace" = { branches = ["main"], subject_prefix = "repo:mshall@2468189/kiorly-marketplace@1464207611" }
    "mshall/kiorly-account"     = { branches = ["main"], subject_prefix = "repo:mshall@2468189/kiorly-account@1464207717" }
    "mshall/kiorly-pharmacy"    = { branches = ["main"], subject_prefix = "repo:mshall@2468189/kiorly-pharmacy@1464207813" }
    "mshall/kiorly-lab"         = { branches = ["main"], subject_prefix = "repo:mshall@2468189/kiorly-lab@1464207897" }
  }
}

variable "admin_principal_arns" {
  description = "Principals (platform admin permission set / break-glass / the identity running bootstrap) that keep access to the state buckets. When non-empty, all other principals are denied except the CI roles."
  type        = list(string)
  default     = []
}

variable "tags" {
  description = "Extra tags."
  type        = map(string)
  default     = {}
}

variable "create_oidc_provider" {
  description = "Create the GitHub OIDC provider. Set false when the account already has token.actions.githubusercontent.com (the TEST account does)."
  type        = bool
  default     = true
}

variable "enable_apply_roles" {
  description = "Create the tofu-apply-* roles (AdministratorAccess behind GitHub Environments). Set false to bootstrap only state storage and the read-only tofu-plan role."
  type        = bool
  default     = true
}
