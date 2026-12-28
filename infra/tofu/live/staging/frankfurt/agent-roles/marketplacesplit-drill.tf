# Q-378 / Q-527 (AH-C2 C13, 28 Dec 2026): one inert, T-11-prefixed SSM document for the Marketplace restore-lane drill.
# On-demand only; NOT C13 evidence (C13 counts only daily-uploaded dumps). No apply, no IAM resource, no role or policy change, no account id or ARN.
#   restore-drill   source=kiorly_marketplace (single value), upload=yes|no: read-only pg_dump -Fc of kiorly_marketplace, optional upload under
#                   dumps/test/_cutover-snapshots/kiorly_marketplace/drill-<ts>.dump, restore only into the fixed scratch database kx_marketplace_drill_scratch created by
#                   the same run, per-table count and md5, ledger and catalog comparison, measured seconds (dump, upload, restore, verify, RTO) and loss window.
#                   Fail-closed preconditions; refuses an existing scratch (exit 7, nothing dropped), a failed create drops nothing, a failed drop exits 9 with no PASS.
#                   Takes the host deploy lock, writes no marker, never touches snapshot.ok. Script: marketplacesplit-drill-restore.sh (sha256 pinned below).
# Whether the private T-11 policy covers the kiorly-test-marketplace-split-* prefix is checked in the founder SSO window (D-3 / CP-23 step 2 / G9); no IAM change here.

locals {
  mp_drill_restore_script = file("${path.module}/marketplacesplit-drill-restore.sh")
  mp_drill_restore_sha    = "4e13420986098ac6cba60bab122c492484aa034834f019cef3d967347f607cb6"
}

resource "aws_ssm_document" "marketplace_split_restore_drill" {
  name            = "kiorly-test-marketplace-split-restore-drill"
  document_type   = "Command"
  document_format = "JSON"
  tags            = { Purpose = "T-11" }
  content = jsonencode({
    schemaVersion = "2.2"
    description   = "AH-C2 C13 TEST Marketplace restore drill (on-demand only, NOT C13 evidence): read-only dump of kiorly_marketplace, optional upload under dumps/test/_cutover-snapshots/kiorly_marketplace/, restore only into the scratch database kx_marketplace_drill_scratch created by this run, per-table count and md5, ledger and catalog comparison, timed (RTO) with the loss window. Refuses an existing scratch, drops only the scratch it created, writes no marker."
    parameters = {
      source = { type = "String", description = "kiorly_marketplace only", allowedPattern = "^(kiorly_marketplace)$", default = "kiorly_marketplace" }
      upload = { type = "String", description = "yes | no (upload the dump under dumps/test/_cutover-snapshots/kiorly_marketplace/)", allowedPattern = "^(yes|no)$", default = "yes" }
    }
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "restoreDrillMarketplace"
      inputs = { timeoutSeconds = "1800", runCommand = split("\n", trimspace(local.mp_drill_restore_script)) }
    }]
  })

  lifecycle {
    precondition {
      condition     = sha256(local.mp_drill_restore_script) == local.mp_drill_restore_sha
      error_message = "marketplacesplit-drill-restore.sh does not match the reviewed sha256 (mp_drill_restore_sha)."
    }
  }
}
