# agent-roles: TEMPORARY, scoped, short-lived roles for agents in the TEST account (founder authorisation 26 Dec 2026, W395).
#   T-01 kiorly-test-tofu-apply          OpenTofu apply for the reviewed TEST plan (boundary + core + read + guard)
#   T-02 kiorly-test-backup-restore-read read-only TEST dump prefix for restore drills (boundary + perms)
#   T-03 kiorly-test-aesthetics-push     push to ONE image repository, TEST only (boundary + perms)
#   T-05 kiorly-test-analytics-smoke     run ONLY the kiorly-test-analytics-smoke-* SSM documents on the TEST host (analytics.tf), read their output (W467)
#   T-06 kiorly-test-ci-trust            read the TEST CI role `kx-test-ci` and update ITS trust policy only, plus the TEST state key (targeted apply, W496)
#   T-08 kiorly-test-db-split            run ONLY the kiorly-test-db-split-* SSM documents on the TEST host (dbsplit.tf): empty split databases, host list, read-only verify (W536)
#   T-09 kiorly-test-host-triage         run ONLY the kiorly-test-host-triage-* SSM documents on the TEST host (hosttriage.tf), read-only host facts and logs (W539)
#   T-10 kiorly-test-provider-flags      run ONLY the kiorly-test-provider-flags-* SSM documents on the TEST host (providerflags.tf) and create-only, no read, no update, ONE secret bag /kx/test/kiorly_provider (W545)
#   T-11 kiorly-test-provider-split     run ONLY the kiorly-test-provider-split-* SSM documents on the TEST host (providersplit.tf): platform snapshot + timed restore proof, hash-checked provider-migrate / provider-group-sync runs against kiorly_provider, read-only views (W547)
#   T-12 kiorly-test-pay-owner-port      run ONLY the kiorly-test-pay-owner-port-* SSM documents on the TEST host (payowner.tf): value-free probe and the signed MOCK end-to-end proof of the pay-owner port (W550)
#   T-07 kiorly-test-e2e-seed            invoke the ONE TEST db-seed Lambda and read the ONE secret /kx/test/e2e, nothing else (W512)
# T-04 (status credentials) is a GitHub credential, not an AWS role: not part of this stack.
# Rules: one named principal, assume-role only (STS, max session 3600 s), a session-name pattern for audit, a permission boundary set at
# creation, no IAM users, no access keys, no LIVE, no Huawei. Policy documents are private (var.policy_dir); the trust is built here.
# Removal: `tofu destroy` of this stack deletes exactly these roles and policies (see the private runbook). Nothing else is managed here.

provider "aws" {
  region              = "eu-central-1"
  allowed_account_ids = [var.aws_account_id]

  default_tags {
    tags = local.tags
  }
}

locals {
  region = "eu-central-1"
  tags = {
    Project       = "kiorly"
    Owner         = "founder"
    Env           = "test"
    ManagedBy     = "opentofu"
    ExpiresReview = var.review_date
  }

  roles = {
    apply = {
      name        = "kiorly-test-tofu-apply"
      purpose     = "T-01"
      description = "TEST OpenTofu apply for the reviewed plan, temporary, 1h sessions, boundary"
      session     = "kx-test-apply-*"
      boundary    = "d-al-permission-boundary.json"
      policies    = { core = "d-al-permissions-core.json", read = "d-al-permissions-read.json", guard = "d-al-permissions-guard.json" }
    }
    restore = {
      name        = "kiorly-test-backup-restore-read"
      purpose     = "T-02"
      description = "Read-only TEST dump prefix for restore drills, temporary, 1h sessions, boundary"
      session     = "kx-restore-*"
      boundary    = "d-af-permission-boundary.json"
      policies    = { perms = "d-af-permissions.json" }
    }
    push = {
      name        = "kiorly-test-aesthetics-push"
      purpose     = "T-03"
      description = "Push ONE TEST image repository, temporary, 1h sessions, boundary"
      session     = "kx-aes-test-*"
      boundary    = "d-ah-test-boundary.json"
      policies    = { perms = "d-ah-test-permissions.json" }
    }
    smoke = {
      name        = "kiorly-test-analytics-smoke"
      purpose     = "T-05"
      description = "Run the fixed analytics smoke SSM documents on the TEST host, temporary, 1h sessions, boundary"
      session     = "kx-smoke-*"
      boundary    = "d-w467-smoke-boundary.json"
      policies    = { perms = "d-w467-smoke-permissions.json" }
    }
    trust = {
      name        = "kiorly-test-ci-trust"
      purpose     = "T-06"
      description = "Read kx-test-ci and update ITS trust policy only (targeted OpenTofu apply of the TEST CI role), temporary, 1h sessions, boundary"
      session     = "kx-ci-trust-*"
      boundary    = "d-w496-trust-boundary.json"
      policies    = { perms = "d-w496-trust-permissions.json" }
    }
    split = {
      name        = "kiorly-test-db-split"
      purpose     = "T-08"
      description = "Run ONLY the kiorly-test-db-split-* SSM documents on the TEST host (create the empty split databases, append the host list, read-only verify), temporary, 1h sessions, boundary"
      session     = "kx-split-*"
      boundary    = "d-w536-split-boundary.json"
      policies    = { perms = "d-w536-split-permissions.json" }
    }
    triage = {
      name        = "kiorly-test-host-triage"
      purpose     = "T-09"
      description = "Run ONLY the kiorly-test-host-triage-* SSM documents on the TEST host (read-only disk, docker and deploy-output views), temporary, 1h sessions, boundary"
      session     = "kx-triage-*"
      boundary    = "d-w539-triage-boundary.json"
      policies    = { perms = "d-w539-triage-permissions.json" }
    }
    flags = {
      name        = "kiorly-test-provider-flags"
      purpose     = "T-10"
      description = "Run ONLY the kiorly-test-provider-flags-* SSM documents on the TEST host and create the ONE secret bag /kx/test/kiorly_provider (create-only, no read, no update), temporary, 1h sessions, boundary"
      session     = "kx-flags-*"
      boundary    = "d-w545-flags-boundary.json"
      policies    = { perms = "d-w545-flags-permissions.json" }
    }
    psplit = {
      name        = "kiorly-test-provider-split"
      purpose     = "T-11"
      description = "Run ONLY the kiorly-test-provider-split-* SSM documents on the TEST host (snapshot and restore proof of platform, hash-checked provider-migrate and provider-group-sync against kiorly_provider, read-only views), temporary, 1h sessions, boundary"
      session     = "kx-psplit-*"
      boundary    = "d-w547-psplit-boundary.json"
      policies    = { perms = "d-w547-psplit-permissions.json" }
    }
    payowner = {
      name        = "kiorly-test-pay-owner-port"
      purpose     = "T-12"
      description = "Run ONLY the kiorly-test-pay-owner-port-* SSM documents on the TEST host (value-free probe and the signed MOCK end-to-end proof of the pay-owner port), temporary, 1h sessions, boundary"
      session     = "kx-payowner-*"
      boundary    = "d-w550-payowner-boundary.json"
      policies    = { perms = "d-w550-payowner-permissions.json" }
    }
    e2eseed = {
      name        = "kiorly-test-e2e-seed"
      purpose     = "T-07"
      description = "Invoke the TEST db-seed Lambda and read the TEST e2e secret only, temporary, 1h sessions, boundary"
      session     = "kx-e2e-*"
      boundary    = "d-w512-e2e-seed-boundary.json"
      policies    = { perms = "d-w512-e2e-seed-permissions.json" }
    }
  }

  # Templates keep `<ACCOUNT_ID_TEST>` / `<REGION>` placeholders (T-03 files); T-01 and T-02 files carry the TEST account literally.
  # Every document is rendered through the same substitution, then checked for leftovers.
  render = { for k, r in local.roles : k => {
    boundary = replace(replace(file("${var.policy_dir}/${r.boundary}"), "<ACCOUNT_ID_TEST>", var.aws_account_id), "<REGION>", local.region)
    policies = { for pk, pf in r.policies : pk => replace(replace(file("${var.policy_dir}/${pf}"), "<ACCOUNT_ID_TEST>", var.aws_account_id), "<REGION>", local.region) }
  } }

  # Managed policy documents must be free of placeholders and must never carry another account's id.
  all_docs = flatten([for k, r in local.render : concat([r.boundary], values(r.policies))])
}

check "policy_documents_are_rendered" {
  assert {
    condition     = alltrue([for d in local.all_docs : !can(regex("__|<ACCOUNT|<REGION|<[A-Z_]+>", d))])
    error_message = "A policy document still holds a placeholder."
  }
}

resource "aws_iam_policy" "boundary" {
  for_each    = local.roles
  name        = "${each.value.name}-boundary"
  description = "Permission boundary of ${each.value.name} (${each.value.purpose}), temporary"
  policy      = local.render[each.key].boundary
  tags        = { Purpose = each.value.purpose }
}

resource "aws_iam_policy" "attached" {
  for_each    = merge([for k, r in local.roles : { for pk, pf in r.policies : "${k}.${pk}" => { role = k, name = "${r.name}-${pk}", purpose = r.purpose, doc = local.render[k].policies[pk] } }]...)
  name        = each.value.name
  description = "Permissions of ${local.roles[each.value.role].name} (${each.value.purpose}), temporary"
  policy      = each.value.doc
  tags        = { Purpose = each.value.purpose }
}

data "aws_iam_policy_document" "trust" {
  for_each = local.roles

  statement {
    sid     = "OneNamedPrincipalSessionNamePattern"
    effect  = "Allow"
    actions = ["sts:AssumeRole"]
    principals {
      type        = "AWS"
      identifiers = [var.principal_arn]
    }
    # Audit attribution: every session shows up in CloudTrail with this prefix. Deviation from the reviewed draft (founder's later
    # authorisation for agent use of short-lived scoped roles): recorded in the private evidence file.
    condition {
      test     = "StringLike"
      variable = "sts:RoleSessionName"
      values   = [each.value.session]
    }
  }
}

resource "aws_iam_role" "this" {
  for_each             = local.roles
  name                 = each.value.name
  description          = each.value.description
  assume_role_policy   = data.aws_iam_policy_document.trust[each.key].json
  max_session_duration = 3600
  permissions_boundary = aws_iam_policy.boundary[each.key].arn
  tags                 = { Purpose = each.value.purpose }
}

resource "aws_iam_role_policy_attachment" "this" {
  for_each   = aws_iam_policy.attached
  role       = aws_iam_role.this[split(".", each.key)[0]].name
  policy_arn = each.value.arn
}
