variable "aws_account_id" {
  description = "AWS account id of the TEST account (provider allowed_account_ids guard). TEST only; never the legacy account. Not stored in the repo (public): pass TF_VAR_aws_account_id."
  type        = string
  validation {
    condition     = can(regex("^[0-9]{12}$", var.aws_account_id))
    error_message = "aws_account_id must be a 12-digit AWS account id."
  }
}

variable "principal_arn" {
  description = "The ONE named principal allowed to assume the roles (founder authorisation, short-lived STS sessions only). Passed at plan time, not stored in the repo."
  type        = string
  validation {
    condition     = can(regex("^arn:aws:iam::[0-9]{12}:(user|role)/[A-Za-z0-9+=,.@_/-]+$", var.principal_arn))
    error_message = "principal_arn must be one IAM user or role ARN (no wildcard, no account root)."
  }
}

variable "policy_dir" {
  description = "Absolute path of the PRIVATE folder holding the reviewed policy documents (never committed: security-sensitive detail). Required files are listed in main.tf."
  type        = string
}

variable "review_date" {
  description = "ExpiresReview tag value (YYYY-MM-DD): the roles are temporary and are deleted when the founder says so; review no later than 7 days after creation."
  type        = string
  validation {
    condition     = can(regex("^[0-9]{4}-[0-9]{2}-[0-9]{2}$", var.review_date))
    error_message = "review_date must be YYYY-MM-DD."
  }
}
