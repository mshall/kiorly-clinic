# AH-C2 Phase B window B1 (Marketplace) ROLLBACK document (class A, risk 4 destructive but guarded; additive, 28 Dec 2026). DRAFT, INERT: merging applies nothing; `tofu apply` and every run is a coordinator window action, TEST only.
# ONE fixed SSM document `kiorly-test-marketplace-split-b1-rollback` (T-11 prefix, same question as in marketplacesplit-roles.tf about prefix coverage, answered in the founder SSO window before any apply).
#   action=check  read-only guards (empty database, no ledger, no session, no Marketplace container pointing at it). action=drop  needs confirm=drop-empty-kiorly_marketplace and every guard green; drops the one fixed
#   empty database, the four new roles and the host-created login, and removes the name from the host list. The only DROP DATABASE in the file is for the fixed name; there is no parameter that selects a database.
# Valid only before any data is copied in. After the switch the rollback is the DATABASE_URL pointer (design note); the shared copy is never deleted.

locals {
  marketplace_b1_rollback_script = file("${path.module}/marketplacesplit-b1-rollback.sh")
}

resource "aws_ssm_document" "marketplace_split_b1_rollback" {
  name            = "kiorly-test-marketplace-split-b1-rollback"
  document_type   = "Command"
  document_format = "JSON"
  tags            = { Purpose = "T-11" }
  content = jsonencode({
    schemaVersion = "2.2"
    description   = "AH-C2 Phase B B1 TEST rollback: guard check, or drop the EMPTY kiorly_marketplace database, its new roles and its host-list entry. Fixed name, empty-database guards, explicit confirm text."
    parameters = {
      action  = { type = "String", description = "check | drop", allowedPattern = "^(check|drop)$", default = "check" }
      confirm = { type = "String", description = "drop-empty-kiorly_marketplace (only for action=drop)", allowedPattern = "^(drop-empty-kiorly_marketplace)?$", default = "" }
    }
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "rollbackB1"
      inputs = { timeoutSeconds = "600", runCommand = split("\n", trimspace(local.marketplace_b1_rollback_script)) }
    }]
  })
}
