variable "aws_account_id" {
  description = "AWS account id of the TEST account (provider allowed_account_ids guard). TEST only."
  type        = string
  validation {
    condition     = var.aws_account_id == "990597228737"
    error_message = "This stack is limited to the TEST account 990597228737 (founder decision D-N, 23 Dec 2026)."
  }
}

variable "read_repos" {
  description = "Consumer repositories (owner/name) that may read erx-core artifacts. Named repos only, never a wildcard."
  type        = list(string)
  default = [
    "mshall/kiorly-clinic",
    "mshall/kiorly-dental",
    "mshall/kiorly-pharmacy",
    "mshall/kiorly-marketplace",
  ]
  validation {
    condition     = alltrue([for r in var.read_repos : can(regex("^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$", r))])
    error_message = "read_repos entries must be exact owner/name, no wildcards."
  }
}

variable "publish_repo" {
  description = "The only repository that may publish artifacts (via the GitHub Environment below)."
  type        = string
  default     = "mshall/kiorly-erx-core"
}

variable "publish_environment" {
  description = "GitHub Environment (with required reviewers) the publish job must run in."
  type        = string
  default     = "erx-core-publish"
}

variable "read_environment" {
  description = "Optional GitHub Environment name that read jobs may use in addition to refs/heads/main (empty = main branch only)."
  type        = string
  default     = ""
}

variable "allow_same_repo_pull_request" {
  description = "Founder decision D-N: default false, NO pull_request access. Setting true lets same-repository pull_request jobs assume the read role (GitHub issues no OIDC token to fork PRs, but a same-repo PR can change the workflow). Needs a founder decision."
  type        = bool
  default     = false
}

variable "admin_principal_arns" {
  description = "IAM principals (platform admins) that keep read/write access to the bucket in addition to the two CI roles."
  type        = list(string)
  default     = []
}
