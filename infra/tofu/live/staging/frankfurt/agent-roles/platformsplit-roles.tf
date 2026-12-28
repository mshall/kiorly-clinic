# AH-C2 B1 (class A, risk 3 infra; additive, 28 Dec 2026): TEST role split of the platform's own database `kiorly_platform`, mirroring providersplit-roles.tf (W553 N6). ONE new fixed SSM document
# `kiorly-test-platform-split-rolesplit`, same shape as the Provider one (document type Command, JSON, tag Purpose = T-11). NO new role, NO policy change here: whether the existing T-11 document-name
# prefix covers `kiorly-test-platform-split-*` is checked in the founder SSO window BEFORE any apply (the private role policy is not in this repository); if it does not, that policy change is a separate
# founder-gated item. Nothing is applied by merging this file: `tofu apply` is a founder SSO window action. Public-safe: no secret, no account id, no host id, no value ever printed.
#   rolesplit  action=dry|apply|reverse. `dry` runs the whole SQL in one transaction that is rolled back (the plan, dummy passwords). `apply` generates the three new login passwords on the host (three NEW
#              keys kiorly_platform_{migrator,runtime,jobs}_password in the postgres secret bag, existing keys never changed) and applies platformsplit-roles-apply.sql in one transaction (owner NOLOGIN,
#              migrator, runtime, jobs; ownership of every object to the migrator; jobs DML on OutboxEvent and InboxEvent only; no money-table revoke, Phase B decision). `reverse` runs
#              platformsplit-roles-reverse.sql (ownership back to the old login, LOGIN removed from the new roles, never a DROP). Refuses while a deploy holds the host lock. TEST only.
# The SQL travels inside the document and its sha256 must equal the constants below (computed from the repository files when the document is planned); otherwise nothing runs (exit 6).
# No rolecheck document for the platform yet (the Provider one is database-specific); the review-time matrix is scripts/separation/rolecheck-matrix.mjs.

locals {
  platform_roles_apply_sql   = file("${path.module}/platformsplit-roles-apply.sql")
  platform_roles_reverse_sql = file("${path.module}/platformsplit-roles-reverse.sql")
  platform_roles_apply_sha   = sha256(local.platform_roles_apply_sql)
  platform_roles_reverse_sha = sha256(local.platform_roles_reverse_sql)

  platform_roles_split_script = replace(replace(replace(replace(file("${path.module}/platformsplit-roles-split.sh"),
    "@@APPLY_SQL@@", trimsuffix(local.platform_roles_apply_sql, "\n")),
    "@@REVERSE_SQL@@", trimsuffix(local.platform_roles_reverse_sql, "\n")),
    "@@APPLY_SHA@@", local.platform_roles_apply_sha),
  "@@REVERSE_SHA@@", local.platform_roles_reverse_sha)
}

resource "aws_ssm_document" "platform_split_rolesplit" {
  name            = "kiorly-test-platform-split-rolesplit"
  document_type   = "Command"
  document_format = "JSON"
  tags            = { Purpose = "T-11" }
  content = jsonencode({
    schemaVersion = "2.2"
    description   = "AH-C2 B1 TEST: role split of kiorly_platform (owner, migrator, runtime, jobs), dry run in a rolled-back transaction, apply, or reverse. Hash-checked SQL, fixed database, no DROP, no value printed."
    parameters = {
      action = { type = "String", description = "dry | apply | reverse", allowedPattern = "^(dry|apply|reverse)$", default = "dry" }
    }
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "roleSplit"
      inputs = { timeoutSeconds = "900", runCommand = split("\n", trimspace(local.platform_roles_split_script)) }
    }]
  })
}
