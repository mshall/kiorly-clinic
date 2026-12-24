# Permissions boundary: the ceiling for every agent role. Allow-all intersected with the effective policy, minus the explicit denies below.
# Explicit denies cannot be overridden by any role policy.

data "aws_iam_policy_document" "boundary" {
  statement {
    sid       = "CeilingAllow"
    effect    = "Allow"
    actions   = ["*"]
    resources = ["*"]
  }

  statement {
    sid    = "NoIdentityAdministration"
    effect = "Deny"
    actions = [
      "iam:Create*", "iam:Update*", "iam:Delete*", "iam:Put*", "iam:Attach*", "iam:Detach*", "iam:Add*", "iam:Remove*",
      "iam:Set*", "iam:Tag*", "iam:Untag*", "iam:Upload*", "iam:Enable*", "iam:Deactivate*", "iam:Resync*", "iam:PassRole",
      "organizations:*", "account:*", "sso:*", "sso-directory:*", "identitystore:*", "sts:AssumeRole", "sts:AssumeRoleWithSAML",
      "sts:AssumeRoleWithWebIdentity", "sts:GetFederationToken", "sts:GetSessionToken",
    ]
    resources = ["*"]
  }

  statement {
    sid       = "NoBillingOrPurchases"
    effect    = "Deny"
    actions   = ["aws-portal:*", "billing:*", "payments:*", "budgets:Modify*", "budgets:Create*", "budgets:Delete*", "ce:Create*", "ce:Update*", "ce:Delete*", "savingsplans:Create*", "ec2:Purchase*", "ec2:ModifyReservedInstances", "aws-marketplace:*"]
    resources = ["*"]
  }

  statement {
    sid    = "NoAuditTampering"
    effect = "Deny"
    actions = [
      "cloudtrail:StopLogging", "cloudtrail:DeleteTrail", "cloudtrail:UpdateTrail", "cloudtrail:PutEventSelectors", "cloudtrail:PutInsightSelectors",
      "cloudtrail:DeleteEventDataStore", "cloudtrail:StopEventDataStoreIngestion", "cloudtrail:UpdateEventDataStore",
      "config:Delete*", "config:Stop*", "guardduty:Delete*", "guardduty:Disable*", "guardduty:Update*", "securityhub:Disable*", "securityhub:Delete*",
      "access-analyzer:Delete*", "logs:DeleteLogGroup", "logs:DeleteLogStream", "logs:PutRetentionPolicy", "logs:DeleteRetentionPolicy",
    ]
    resources = ["*"]
  }

  statement {
    sid       = "NoKeyPolicyOrKeyDeletion"
    effect    = "Deny"
    actions   = ["kms:PutKeyPolicy", "kms:ScheduleKeyDeletion", "kms:DisableKey*", "kms:CreateGrant", "kms:Delete*", "kms:EnableKey*"]
    resources = ["*"]
  }

  dynamic "statement" {
    for_each = var.deny_secret_value_read ? [1] : []
    content {
      sid       = "NoSecretValues"
      effect    = "Deny"
      actions   = ["secretsmanager:GetSecretValue", "secretsmanager:BatchGetSecretValue", "ssm:GetParameter*", "kms:Decrypt", "kms:GenerateDataKey*"]
      resources = ["*"]
    }
  }

  dynamic "statement" {
    for_each = var.deny_data_plane_read ? [1] : []
    content {
      sid           = "NoDataPlaneReadExceptState"
      effect        = "Deny"
      actions       = ["s3:GetObject", "s3:GetObjectVersion", "dynamodb:GetItem", "dynamodb:BatchGetItem", "dynamodb:Query", "dynamodb:Scan", "rds-data:*"]
      not_resources = length(var.state_bucket_object_arns) > 0 ? var.state_bucket_object_arns : ["arn:aws:s3:::no-state-bucket-configured/*"]
    }
  }

  dynamic "statement" {
    for_each = var.deny_destructive ? [1] : []
    content {
      sid       = "NoDataStoreDeletion"
      effect    = "Deny"
      actions   = ["rds:DeleteDBInstance", "rds:DeleteDBCluster", "rds:DeleteDBSnapshot", "rds:DeleteDBClusterSnapshot", "s3:DeleteBucket", "dynamodb:DeleteTable", "backup:Delete*", "ec2:DeleteSnapshot"]
      resources = ["*"]
    }
  }

  statement {
    sid       = "NoProductionTaggedResources"
    effect    = "Deny"
    actions   = ["*"]
    resources = ["*"]
    condition {
      test     = "StringEqualsIgnoreCase"
      variable = "aws:ResourceTag/environment"
      values   = ["prod", "production", "live"]
    }
  }

  statement {
    sid       = "NoProductionTaggedCreates"
    effect    = "Deny"
    actions   = ["*"]
    resources = ["*"]
    condition {
      test     = "StringEqualsIgnoreCase"
      variable = "aws:RequestTag/environment"
      values   = ["prod", "production", "live"]
    }
  }

  statement {
    sid         = "OnlyAllowedRegions"
    effect      = "Deny"
    not_actions = local.global_services_notaction
    resources   = ["*"]
    condition {
      test     = "StringNotEquals"
      variable = "aws:RequestedRegion"
      values   = var.allowed_regions
    }
  }
}

resource "aws_iam_policy" "boundary" {
  name        = "agent-access-boundary-${var.environment}"
  description = "Permissions boundary for every development-agent role (${var.environment})."
  policy      = data.aws_iam_policy_document.boundary.json
  tags        = var.tags

  lifecycle {
    precondition {
      condition     = data.aws_caller_identity.current.account_id == var.expected_account_id
      error_message = "agent-access must only be applied in the TEST account named by expected_account_id."
    }
  }
}
