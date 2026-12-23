# live/staging/frankfurt/private-artifacts: private, immutable store for proprietary build artifacts (founder decision D-N, 23 Dec 2026).
# First artifact: @kiorly/erx-core tarballs under erx-core/. TEST account only. Plan/validate only: apply is a founder action.
# Cloud-portable by design: consumers use only GetObject/PutObject on a plain bucket + prefix (S3 API), so Huawei OBS can host the same layout later.

provider "aws" {
  region              = "eu-central-1"
  allowed_account_ids = [var.aws_account_id]

  default_tags {
    tags = local.tags
  }
}

locals {
  tags = {
    Product    = "kiorly-private-artifacts"
    Env        = "test"
    Owner      = "platform-team"
    CostCenter = "kiorly-platform"
    ManagedBy  = "opentofu"
    DataClass  = "proprietary-source"
  }

  bucket_name = "kx-private-artifacts-${var.aws_account_id}-euc1"
  prefix      = "erx-core/"
  object_arn  = "arn:aws:s3:::${local.bucket_name}/${local.prefix}*"

  # Trust: named repositories on main only. No pull_request subject unless the founder flips the variable.
  read_subjects = concat(
    [for r in var.read_repos : "repo:${r}:ref:refs/heads/main"],
    var.read_environment == "" ? [] : [for r in var.read_repos : "repo:${r}:environment:${var.read_environment}"],
    var.allow_same_repo_pull_request ? [for r in var.read_repos : "repo:${r}:pull_request"] : [],
  )
  publish_subjects = ["repo:${var.publish_repo}:environment:${var.publish_environment}"]

  # job_workflow_ref pin for the read role: repo AND workflow file AND ref (main, or a pull request merge ref of the same repo).
  read_workflow_refs = flatten([
    for r in var.read_repos : [
      for f in var.read_workflow_files : concat(
        ["${r}/.github/workflows/${f}@refs/heads/main"],
        var.allow_same_repo_pull_request ? ["${r}/.github/workflows/${f}@refs/pull/*/merge"] : [],
      )
    ]
  ])

  ci_role_arns = [
    "arn:aws:iam::${var.aws_account_id}:role/kx-erx-core-read",
    "arn:aws:iam::${var.aws_account_id}:role/kx-erx-core-publish",
  ]
  allowed_principals = concat(local.ci_role_arns, var.admin_principal_arns)
}

resource "aws_s3_bucket" "this" {
  bucket        = local.bucket_name
  force_destroy = false
}

resource "aws_s3_bucket_public_access_block" "this" {
  bucket                  = aws_s3_bucket.this.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_ownership_controls" "this" {
  bucket = aws_s3_bucket.this.id
  rule {
    object_ownership = "BucketOwnerEnforced"
  }
}

# Immutable versions: versioning keeps every write; the policy below also denies deletes and overwrites.
resource "aws_s3_bucket_versioning" "this" {
  bucket = aws_s3_bucket.this.id
  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_kms_key" "this" {
  description             = "Private artifacts (proprietary build outputs), D-N"
  enable_key_rotation     = true
  deletion_window_in_days = 30
}

resource "aws_kms_alias" "this" {
  name          = "alias/kx-private-artifacts"
  target_key_id = aws_kms_key.this.key_id
}

resource "aws_s3_bucket_server_side_encryption_configuration" "this" {
  bucket = aws_s3_bucket.this.id
  rule {
    bucket_key_enabled = true
    apply_server_side_encryption_by_default {
      sse_algorithm     = "aws:kms"
      kms_master_key_id = aws_kms_key.this.arn
    }
  }
}

data "aws_iam_policy_document" "bucket" {
  statement {
    sid     = "DenyInsecureTransport"
    effect  = "Deny"
    actions = ["s3:*"]
    principals {
      type        = "*"
      identifiers = ["*"]
    }
    resources = [aws_s3_bucket.this.arn, "${aws_s3_bucket.this.arn}/*"]
    condition {
      test     = "Bool"
      variable = "aws:SecureTransport"
      values   = ["false"]
    }
  }

  # No deletes of any object or version, by anyone (retire a bad version by publishing a new one and un-pinning).
  statement {
    sid     = "DenyDelete"
    effect  = "Deny"
    actions = ["s3:DeleteObject", "s3:DeleteObjectVersion", "s3:PutLifecycleConfiguration", "s3:PutBucketVersioning"]
    principals {
      type        = "*"
      identifiers = ["*"]
    }
    resources = [aws_s3_bucket.this.arn, "${aws_s3_bucket.this.arn}/*"]
  }

  # No overwrite: every PutObject must be conditional (If-None-Match: *), so an existing key is never replaced.
  # UNVERIFIED until applied: relies on the S3 conditional-write condition key s3:if-none-match.
  statement {
    sid     = "DenyUnconditionalPut"
    effect  = "Deny"
    actions = ["s3:PutObject"]
    principals {
      type        = "*"
      identifiers = ["*"]
    }
    resources = ["${aws_s3_bucket.this.arn}/*"]
    condition {
      test     = "Null"
      variable = "s3:if-none-match"
      values   = ["true"]
    }
  }

  # Only the two CI roles and named admins may touch objects at all.
  statement {
    sid     = "DenyObjectAccessToOthers"
    effect  = "Deny"
    actions = ["s3:GetObject", "s3:GetObjectVersion", "s3:PutObject"]
    principals {
      type        = "*"
      identifiers = ["*"]
    }
    resources = ["${aws_s3_bucket.this.arn}/*"]
    condition {
      test     = "ArnNotLike"
      variable = "aws:PrincipalArn"
      values   = local.allowed_principals
    }
  }
}

resource "aws_s3_bucket_policy" "this" {
  bucket = aws_s3_bucket.this.id
  policy = data.aws_iam_policy_document.bucket.json

  # The policy denies PutBucketVersioning and deletes for everyone, so every other bucket setting must exist first.
  depends_on = [
    aws_kms_alias.this,
    aws_s3_bucket_public_access_block.this,
    aws_s3_bucket_versioning.this,
    aws_s3_bucket_ownership_controls.this,
    aws_s3_bucket_server_side_encryption_configuration.this,
  ]
}

data "aws_iam_policy_document" "read" {
  statement {
    sid       = "ReadErxCoreArtifacts"
    actions   = ["s3:GetObject"]
    resources = [local.object_arn]
  }
  statement {
    sid       = "DecryptArtifacts"
    actions   = ["kms:Decrypt"]
    resources = [aws_kms_key.this.arn]
  }
}

data "aws_iam_policy_document" "publish" {
  statement {
    sid       = "PublishErxCoreArtifacts"
    actions   = ["s3:PutObject", "s3:GetObject"]
    resources = [local.object_arn]
  }
  statement {
    sid       = "EncryptDecryptArtifacts"
    actions   = ["kms:GenerateDataKey", "kms:Decrypt"]
    resources = [aws_kms_key.this.arn]
  }
}

# The GitHub OIDC provider already exists in this account (bootstrap/), so it is not created here.
module "ci_oidc" {
  source = "../../../../modules/aws/ci-oidc"

  create_oidc_provider = false
  tags                 = local.tags

  roles = {
    "kx-erx-core-read" = {
      description       = "Read-only fetch of erx-core artifacts for named consumer repos on main (D-N)"
      subjects          = local.read_subjects
      job_workflow_refs = local.read_workflow_refs
    }
    "kx-erx-core-publish" = {
      description = "Publish erx-core artifacts from the protected GitHub Environment of the erx-core repo (D-N)"
      subjects    = local.publish_subjects
    }
  }
}

# Policies are attached here (not through the module) because they reference the KMS key arn, which is unknown at plan time and the
# module filters its inline policies with a for_each condition.
resource "aws_iam_role_policy" "read" {
  name       = "read-erx-core"
  role       = "kx-erx-core-read" # role name equals the module key
  depends_on = [module.ci_oidc]
  policy     = data.aws_iam_policy_document.read.json
}

resource "aws_iam_role_policy" "publish" {
  name       = "publish-erx-core"
  role       = "kx-erx-core-publish"
  depends_on = [module.ci_oidc]
  policy     = data.aws_iam_policy_document.publish.json
}
