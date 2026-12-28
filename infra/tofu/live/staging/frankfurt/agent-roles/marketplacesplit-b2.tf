# AH-C2 Phase B window B2 (Marketplace; class A, risk 3 infra; additive, 28 Dec 2026): install of the A3 pair on the empty `kiorly_marketplace`, copy of the Marketplace-owned tables, verify and restore-verify. Mirrors providersplit.tf
# (migrate, copy, verify-equal, snapshot with restore drill) and platformsplit-migrate.tf. DRAFT, INERT: nothing is applied by merging this file; `tofu apply` and every run of the documents is a coordinator window action
# (Phase B window B2, after B1). TEST only, no LIVE. Public-safe: no secret, no account id, no host id, no URL or row value is ever printed.
# Three fixed SSM documents under the T-11 prefix (whether the private role policy covers `kiorly-test-marketplace-split-*` is UNVERIFIED and checked in the founder SSO window, same open point as B1 and B3):
#   b2-install  action=status|dry|apply|cleanup  tag=<8 hex>-marketplace-migrate. The A3 pair on the empty database as the MIGRATOR role; refuses unless the database is empty; proves the result from the catalog (two ledger entries, table set = list + replicated six).
#               The install tool path and sha256 inside the image are UNVERIFIED: the constant below is all zero, so dry and apply refuse (exit 6) until a reviewer sets it.
#   b2-copy     action=dry|apply|outbox-types. One consistent data-only snapshot of the 301 listed tables restored in one transaction; refuses unless every listed target table is empty; reads the shared database only.
#   b2-verify   view=catalog|counts|fk|roles|restore|all. Read-only proofs; `restore` is the per-database restore drill into the one fixed scratch database.
# The role rerun (marketplacesplit-roles.tf, action=apply) and the rolecheck (view=all, skipped_table_absent=0) are the existing B1 documents, unchanged. The table list is the repository file marketplacesplit-b2-tables.txt, embedded with its sha256 and count.

locals {
  mp_b2_tables       = file("${path.module}/marketplacesplit-b2-tables.txt")
  mp_b2_tables_sha   = sha256(local.mp_b2_tables)
  mp_b2_tables_count = length(compact(split("\n", local.mp_b2_tables)))

  # sha256 of scripts/marketplace-baseline-install.mjs inside the Marketplace migrate image (UNVERIFIED path, no such image exists yet). All zero = nothing can match = fail closed.
  mp_b2_install_sha = "0000000000000000000000000000000000000000000000000000000000000000"

  mp_b2_lib = replace(replace(replace(file("${path.module}/marketplacesplit-b2-lib.sh"),
    "@@TABLES@@", trimsuffix(local.mp_b2_tables, "\n")),
    "@@TABLES_SHA@@", local.mp_b2_tables_sha),
  "@@TABLES_COUNT@@", tostring(local.mp_b2_tables_count))

  mp_b2_script_install = replace(file("${path.module}/marketplacesplit-b2-install.sh"), "@@INSTALL_SHA@@", local.mp_b2_install_sha)
  mp_b2_script_copy    = file("${path.module}/marketplacesplit-b2-copy.sh")
  mp_b2_script_verify  = file("${path.module}/marketplacesplit-b2-verify.sh")
}

resource "aws_ssm_document" "marketplace_split_b2_install" {
  name            = "kiorly-test-marketplace-split-b2-install"
  document_type   = "Command"
  document_format = "JSON"
  tags            = { Purpose = "T-11" }
  content = jsonencode({
    schemaVersion = "2.2"
    description   = "AH-C2 Phase B B2 TEST: install of the committed A3 pair on the EMPTY kiorly_marketplace as the migrator role, from a hash-checked image. Refuses on a non-empty database; proves the ledger and table set from the catalog."
    parameters = {
      action = { type = "String", description = "status | dry | apply | cleanup", allowedPattern = "^(status|dry|apply|cleanup)$", default = "status" }
      tag    = { type = "String", description = "image tag <8 hex>-marketplace-migrate in the TEST registry (ignored by status)", allowedPattern = "^([0-9a-f]{8}-marketplace-migrate)?$", default = "" }
    }
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "b2Install"
      inputs = { timeoutSeconds = "1800", runCommand = split("\n", trimspace("${local.mp_b2_lib}\n${local.mp_b2_script_install}")) }
    }]
  })
}

resource "aws_ssm_document" "marketplace_split_b2_copy" {
  name            = "kiorly-test-marketplace-split-b2-copy"
  document_type   = "Command"
  document_format = "JSON"
  tags            = { Purpose = "T-11" }
  content = jsonencode({
    schemaVersion = "2.2"
    description   = "AH-C2 Phase B B2 TEST: copy of the Marketplace-owned tables from the shared database into the empty, installed kiorly_marketplace (one snapshot, one transaction). Reads the shared database only; refuses unless the listed target tables are empty."
    parameters = {
      action = { type = "String", description = "dry | apply | outbox-types", allowedPattern = "^(dry|apply|outbox-types)$", default = "dry" }
    }
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "b2Copy"
      inputs = { timeoutSeconds = "3600", runCommand = split("\n", trimspace("${local.mp_b2_lib}\n${local.mp_b2_script_copy}")) }
    }]
  })
}

resource "aws_ssm_document" "marketplace_split_b2_verify" {
  name            = "kiorly-test-marketplace-split-b2-verify"
  document_type   = "Command"
  document_format = "JSON"
  tags            = { Purpose = "T-11" }
  content = jsonencode({
    schemaVersion = "2.2"
    description   = "AH-C2 Phase B B2 TEST: read-only proofs of the copy (catalog, counts, foreign-key orphans, role grants) and the per-database restore drill into one fixed scratch database."
    parameters = {
      view = { type = "String", description = "catalog | counts | fk | roles | restore | all", allowedPattern = "^(catalog|counts|fk|roles|restore|all)$", default = "all" }
    }
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "b2Verify"
      inputs = { timeoutSeconds = "3600", runCommand = split("\n", trimspace("${local.mp_b2_lib}\n${local.mp_b2_script_verify}")) }
    }]
  })
}
