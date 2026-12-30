variable "aws_account_id" {
  description = "AWS account id of the TEST account (provider allowed_account_ids guard). Not stored in the repo: pass TF_VAR_aws_account_id."
  type        = string
  validation {
    condition     = can(regex("^[0-9]{12}$", var.aws_account_id))
    error_message = "aws_account_id must be a 12-digit AWS account id."
  }
}
