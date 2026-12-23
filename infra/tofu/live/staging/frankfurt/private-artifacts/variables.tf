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
  description = "Founder/coordinator decision D-N, 23 Dec 2026: ON. Lets pull_request jobs of the SAME named repository assume the read role, but only from the workflow files in read_workflow_files (job_workflow_ref pinned) so a PR cannot use an arbitrary new workflow file. GitHub issues no OIDC token to workflows triggered by pull requests from forks (read-only token, no id-token), so fork PRs cannot assume it (GitHub documented behaviour, UNVERIFIED in this account). A same-repo PR author who edits a pinned workflow file still changes what that file runs: trust is limited to people with push access to the repo (single owner today)."
  type        = bool
  default     = true
}

variable "read_workflow_files" {
  description = "Workflow file names (under .github/workflows/) in each consumer repo that may fetch erx-core. The role trust pins job_workflow_ref to these files on main or on a same-repo pull request merge ref."
  type        = list(string)
  default     = ["ci.yml", "ci-test.yml", "ci-test-reusable.yml", "release.yml", "deploy.yml", "deploy-kx-test.yml", "deploy-kx-test-services.yml", "deploy-aws.yml"]
}

variable "admin_principal_arns" {
  description = "IAM principals (platform admins) that keep read/write access to the bucket in addition to the two CI roles."
  type        = list(string)
  default     = []
}
