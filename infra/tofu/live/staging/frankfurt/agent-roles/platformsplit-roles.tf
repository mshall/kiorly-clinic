# AH-C2 B1 (class A, risk 3 infra; additive, 28 Dec 2026): TEST role split of the platform's own database `kiorly_platform`, mirroring providersplit-roles.tf (W553 N6). ONE new fixed SSM document
# `kiorly-test-platform-split-rolesplit`, same shape as the Provider one (document type Command, JSON, tag Purpose = T-11). NO new role, NO policy change here: whether the existing T-11 document-name
# prefix covers `kiorly-test-platform-split-*` is checked in the founder SSO window BEFORE any apply (the private role policy is not in this repository); if it does not, that policy change is a separate
# founder-gated item. Nothing is applied by merging this file: `tofu apply` is a founder SSO window action. Public-safe: no secret, no account id, no host id, no value ever printed.
#   rolesplit  action=dry|apply|reverse. `dry` runs the whole SQL in one transaction that is rolled back (the plan, dummy passwords). `apply` generates the three new login passwords on the host (three NEW
#              keys kiorly_platform_{migrator,runtime,jobs}_password in the postgres secret bag, existing keys never changed) and applies platformsplit-roles-apply.sql in one transaction (owner NOLOGIN,
#              migrator, runtime, jobs; ownership of every object to the migrator; jobs DML on OutboxEvent and InboxEvent only; no money-table revoke, Phase B decision). `reverse` runs
#              platformsplit-roles-reverse.sql (ownership back to the old login, LOGIN removed from the new roles, never a DROP). Refuses while a deploy holds the host lock. TEST only.
# The SQL travels inside the document and its sha256 must equal the constants below (computed from the repository files when the document is planned); otherwise nothing runs (exit 6).
# rolecheck (AH-C2 criterion 3, U3): `kiorly-test-platform-split-rolecheck` view=catalog|negative|all, same shape as the Provider and Marketplace ones: catalog assertions, behavioural tests as the REAL platform roles (every statement rolled back) and the R1 per-table sweep.
# Names, SQLSTATE codes and counts only. A failed assertion fails the document. Merging applies nothing: `tofu apply` and the T-11 prefix check (`kiorly-test-platform-split-*`) are founder SSO window items, needed before B4. The review-time matrix stays scripts/separation/rolecheck-matrix.mjs.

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

  platform_roles_check_script = file("${path.module}/platformsplit-roles-check.sh")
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

resource "aws_ssm_document" "platform_split_rolecheck" {
  name            = "kiorly-test-platform-split-rolecheck"
  document_type   = "Command"
  document_format = "JSON"
  tags            = { Purpose = "T-11" }
  content = jsonencode({
    schemaVersion = "2.2"
    description   = "AH-C2 C3 TEST: catalog assertions, per-table sweep and negative tests as the real platform database roles (every statement rolled back). Names, SQLSTATE codes and counts only. Exit 0 clean, 1 findings, 2 could not check. The 123 denial threshold is met by the per-table catalog sweep, never by refused statements."
    parameters = {
      view  = { type = "String", description = "catalog | negative | all", allowedPattern = "^(catalog|negative|all)$", default = "all" }
      phase = { type = "String", description = "bridge (before the N7 retirement of the old login, default) | retired (after it: the old login must NOT authenticate)", allowedPattern = "^(bridge|retired)$", default = "bridge" }
    }
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "roleCheck"
      inputs = { timeoutSeconds = "900", runCommand = split("\n", trimspace(local.platform_roles_check_script)) }
    }]
  })
}
