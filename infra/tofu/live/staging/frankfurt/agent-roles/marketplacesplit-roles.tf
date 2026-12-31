# AH-C2 Phase B window B1 (Marketplace; class A, risk 3 infra; additive, 28 Dec 2026): TEST role split and rolecheck of the Marketplace's own database `kiorly_marketplace`, mirroring providersplit-roles.tf (W553 N6)
# and platformsplit-roles.tf. DRAFT, INERT: nothing is applied by merging this file; `tofu apply` and every run of the documents is a coordinator window action (Phase B window B1). TEST only, no LIVE.
# Public-safe: no secret, no account id, no host id, no value ever printed. NO new role and NO policy change here: whether the existing T-11 document-name prefix covers `kiorly-test-marketplace-split-*`
# is checked in the founder SSO window BEFORE any apply (the private role policy is not in this repository); if it does not, that policy change is a separate founder-gated item.
# The database itself and its host-list entry are NOT created here: they use the existing generic T-08 documents of dbsplit.tf (`kiorly-test-db-split-append-host-list`, `kiorly-test-db-split-create-db`,
# name=kiorly_marketplace is already in their allowlist). Runbook: _docs/separation/AH_C2_PHASE_B_B1_MARKETPLACE_DB_RUNBOOK_2026-12-28.md.
#   rolesplit  action=dry|apply|reverse. `dry` runs the whole SQL in one transaction that is rolled back (the plan, dummy passwords). `apply` generates the three new login passwords on the host (three NEW keys
#              kiorly_marketplace_{migrator,runtime,jobs}_password in the postgres secret bag, existing keys never changed) and applies marketplacesplit-roles-apply.sql in one transaction (owner NOLOGIN, migrator,
#              runtime, jobs; jobs DML on OutboxEvent and InboxEvent only; no money-table rule, the 19 Pay ledger tables are PLATFORM-owned). `reverse` runs marketplacesplit-roles-reverse.sql (ownership back to the
#              superuser, LOGIN removed from the new roles, never a DROP). Refuses while a deploy holds the host lock. TEST only.
#   rolecheck  view=catalog|negative|all. Read-only catalog assertions plus behavioural tests as the REAL roles over the network (scram login), every statement inside BEGIN ... ROLLBACK. Table-dependent checks are
#              printed as SKIP_TABLE_ABSENT on the empty B1 database and counted separately. Names, SQLSTATE codes and counts only.
# The SQL travels inside the rolesplit document and its sha256 must equal the constants below (computed from the repository files when the document is planned); otherwise nothing runs (exit 6).
# Rollback of the whole window (drop the empty database): marketplacesplit-b1-rollback.tf, a separate document with its own guards.

locals {
  marketplace_roles_apply_sql   = file("${path.module}/marketplacesplit-roles-apply.sql")
  marketplace_roles_reverse_sql = file("${path.module}/marketplacesplit-roles-reverse.sql")
  marketplace_roles_apply_sha   = sha256(local.marketplace_roles_apply_sql)
  marketplace_roles_reverse_sha = sha256(local.marketplace_roles_reverse_sql)

  marketplace_roles_split_script = replace(replace(replace(replace(file("${path.module}/marketplacesplit-roles-split.sh"),
    "@@APPLY_SQL@@", trimsuffix(local.marketplace_roles_apply_sql, "\n")),
    "@@REVERSE_SQL@@", trimsuffix(local.marketplace_roles_reverse_sql, "\n")),
    "@@APPLY_SHA@@", local.marketplace_roles_apply_sha),
  "@@REVERSE_SHA@@", local.marketplace_roles_reverse_sha)

  marketplace_roles_check_script = file("${path.module}/marketplacesplit-roles-check.sh")
}

resource "aws_ssm_document" "marketplace_split_rolesplit" {
  name            = "kiorly-test-marketplace-split-rolesplit"
  document_type   = "Command"
  document_format = "JSON"
  tags            = { Purpose = "T-11" }
  content = jsonencode({
    schemaVersion = "2.2"
    description   = "AH-C2 Phase B B1 TEST: role split of kiorly_marketplace (owner, migrator, runtime, jobs), dry run in a rolled-back transaction, apply, or reverse. Hash-checked SQL, fixed database, no DROP, no value printed."
    parameters = {
      action = { type = "String", description = "dry | apply | reverse", allowedPattern = "^(dry|apply|reverse)$", default = "dry" }
    }
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "roleSplit"
      inputs = { timeoutSeconds = "900", runCommand = split("\n", trimspace(local.marketplace_roles_split_script)) }
    }]
  })
}

resource "aws_ssm_document" "marketplace_split_rolecheck" {
  name            = "kiorly-test-marketplace-split-rolecheck"
  document_type   = "Command"
  document_format = "JSON"
  tags            = { Purpose = "T-11" }
  content = jsonencode({
    schemaVersion = "2.2"
    description   = "AH-C2 Phase B B1 TEST: catalog assertions and negative tests as the real Marketplace database roles (every statement rolled back). Names, SQLSTATE codes and counts only."
    parameters = {
      view  = { type = "String", description = "catalog | negative | all", allowedPattern = "^(catalog|negative|all)$", default = "all" }
      phase = { type = "String", description = "bridge (before the N7 retirement of the old login, default) | retired (after it: the old login must NOT authenticate)", allowedPattern = "^(bridge|retired)$", default = "bridge" }
    }
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "roleCheck"
      inputs = { timeoutSeconds = "900", runCommand = split("\n", trimspace(local.marketplace_roles_check_script)) }
    }]
  })
}
