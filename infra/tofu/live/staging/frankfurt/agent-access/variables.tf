variable "aws_account_id" {
  description = "AWS account id of the TEST account (provider allowed_account_ids guard and module precondition). TEST only; never the legacy account. Not stored in the repo (public): pass TF_VAR_aws_account_id (CI derives it from the repository variable AWS_TOFU_PLAN_ROLE_ARN, which lives in TEST) or -var."
  type        = string
  validation {
    condition     = can(regex("^[0-9]{12}$", var.aws_account_id))
    error_message = "aws_account_id must be a 12-digit AWS account id."
  }
}

variable "human_assumer_principal_arns" {
  description = "Role ARNs (for example IAM Identity Center permission-set roles) of the humans who may start a local agent session. Empty = CI-only sessions via GitHub OIDC. The founder decides the launcher principal; no IAM user is ever listed here."
  type        = list(string)
  default     = []
}

variable "state_bucket_object_arns" {
  description = "Object ARNs (arn:aws:s3:::bucket/*) of the OpenTofu state buckets the read-only agent roles may read. Set from the bootstrap output before apply."
  type        = list(string)
  default     = []
}
