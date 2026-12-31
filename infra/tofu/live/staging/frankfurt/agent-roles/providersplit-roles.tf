# W553 (AH-C2 N6, 26 Dec 2026): role split of the Provider's own database `kiorly_provider` on TEST. Two fixed SSM documents under the existing T-11 prefix (`kiorly-test-provider-split-*`), so NO role or
# policy change: T-11 already may run exactly this document-name prefix on the one TEST host and nothing else. Public-safe: no secret, no account id, no host id, no value ever printed.
#   rolesplit  action=dry|apply|reverse. `dry` runs the whole SQL in one transaction that is rolled back (the plan). `apply` generates the three new login passwords on the host (three NEW keys in the
#              postgres secret bag, existing keys never changed) and applies providersplit-roles-apply.sql in one transaction (owner NOLOGIN, migrator, runtime, jobs; ownership of every object to the
#              migrator; runtime DML only without the ledger; jobs on the outbox and inbox tables; the old login stays a MEMBER of the migrator so the W547/W549 documents keep working).
#              `reverse` returns ownership to the old login and removes LOGIN from the new roles (never a DROP). Refuses while a deploy holds the host lock. TEST only.
#   rolecheck  view=catalog|negative|all. Read-only catalog assertions (superuser, default_transaction_read_only) plus behavioural tests as the REAL roles over the network (scram login), every
#              statement inside BEGIN ... ROLLBACK: the runtime role cannot connect to `platform` or any other database, cannot read the ledger, cannot run DDL or TRUNCATE, cannot write the 14
#              guarded money tables while kiorly.pay_ledger_guard=deny. Prints names, SQLSTATE codes and counts only.
# The SQL travels inside the document and its sha256 must equal the constants below (computed from the repository files when the document is planned); otherwise nothing runs (exit 6).

locals {
  roles_apply_sql   = file("${path.module}/providersplit-roles-apply.sql")
  roles_reverse_sql = file("${path.module}/providersplit-roles-reverse.sql")
  roles_apply_sha   = sha256(local.roles_apply_sql)
  roles_reverse_sha = sha256(local.roles_reverse_sql)

  roles_split_script = replace(replace(replace(replace(file("${path.module}/providersplit-roles-split.sh"),
    "@@APPLY_SQL@@", trimsuffix(local.roles_apply_sql, "\n")),
    "@@REVERSE_SQL@@", trimsuffix(local.roles_reverse_sql, "\n")),
    "@@APPLY_SHA@@", local.roles_apply_sha),
  "@@REVERSE_SHA@@", local.roles_reverse_sha)

  roles_check_script = file("${path.module}/providersplit-roles-check.sh")
}

resource "aws_ssm_document" "provider_split_rolesplit" {
  name            = "kiorly-test-provider-split-rolesplit"
  document_type   = "Command"
  document_format = "JSON"
  tags            = { Purpose = "T-11" }
  content = jsonencode({
    schemaVersion = "2.2"
    description   = "W553 TEST: role split of kiorly_provider (owner, migrator, runtime, jobs), dry run in a rolled-back transaction, apply, or reverse. Hash-checked SQL, fixed database, no DROP, no value printed."
    parameters = {
      action = { type = "String", description = "dry | apply | reverse", allowedPattern = "^(dry|apply|reverse)$", default = "dry" }
    }
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "roleSplit"
      inputs = { timeoutSeconds = "900", runCommand = split("\n", trimspace(local.roles_split_script)) }
    }]
  })
}

resource "aws_ssm_document" "provider_split_rolecheck" {
  name            = "kiorly-test-provider-split-rolecheck"
  document_type   = "Command"
  document_format = "JSON"
  tags            = { Purpose = "T-11" }
  content = jsonencode({
    schemaVersion = "2.2"
    description   = "W553 TEST: catalog assertions and negative tests as the real Provider database roles (every statement rolled back). Names, SQLSTATE codes and counts only."
    parameters = {
      view  = { type = "String", description = "catalog | negative | all", allowedPattern = "^(catalog|negative|all)$", default = "all" }
      phase = { type = "String", description = "bridge (before the N7 retirement of the old login, default) | retired (after it: the old login must NOT authenticate)", allowedPattern = "^(bridge|retired)$", default = "bridge" }
    }
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "roleCheck"
      inputs = { timeoutSeconds = "900", runCommand = split("\n", trimspace(local.roles_check_script)) }
    }]
  })
}
