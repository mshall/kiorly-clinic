# W565 (P5 intensive validation check V6, 26 Dec 2026): one fixed, parameter-checked SSM document that T-11 `kiorly-test-provider-split` may run on the one TEST host (the existing
# `kiorly-test-provider-split-*` prefix pattern covers it: no role, policy or boundary change). Public-safe: no secrets, no account id, no host id.
#   restore-drill   `source=kiorly_provider|platform`, `upload=yes|no`: read-only pg_dump -Fc of the source, optional upload under dumps/test/_cutover-snapshots/<source>/drill-<ts>.dump,
#                   restore into the scratch database kx_w565_restore_scratch (never over a product database), per-table count and md5 comparison, migration ledger and column catalog
#                   comparison, measured seconds (dump, upload, restore, verify, RTO) and the data-loss window (cut to failure, plus rows the source gained after the cut).
#                   Takes the host deploy lock (refuses while a deploy runs), drops ONLY the scratch database, writes no marker, never touches `snapshot.ok`.
# Enumerated words only: there is no free-text parameter. The script is providersplit-drill-restore.sh (sha256 pinned in the plan check below).

locals {
  drill_restore_script = file("${path.module}/providersplit-drill-restore.sh")
  drill_restore_sha    = "7b0459d825cf10b758be40afa67355e7e9d61c0de6d621767f773d247e28282d"
}

resource "aws_ssm_document" "provider_split_restore_drill" {
  name            = "kiorly-test-provider-split-restore-drill"
  document_type   = "Command"
  document_format = "JSON"
  tags            = { Purpose = "T-11" }
  content = jsonencode({
    schemaVersion = "2.2"
    description   = "W565 TEST: read-only dump of kiorly_provider (or platform), restore into the scratch database kx_w565_restore_scratch, per-table count and md5, ledger and catalog comparison, timed (RTO) with the loss window (RPO). Drops only the scratch database; writes no marker."
    parameters = {
      source = { type = "String", description = "kiorly_provider | platform", allowedPattern = "^(kiorly_provider|platform)$", default = "kiorly_provider" }
      upload = { type = "String", description = "yes | no (upload the dump under dumps/test/_cutover-snapshots/<source>/)", allowedPattern = "^(yes|no)$", default = "yes" }
    }
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "restoreDrill"
      inputs = { timeoutSeconds = "1800", runCommand = split("\n", trimspace(local.drill_restore_script)) }
    }]
  })

  lifecycle {
    precondition {
      condition     = sha256(local.drill_restore_script) == local.drill_restore_sha
      error_message = "providersplit-drill-restore.sh does not match the reviewed sha256 (drill_restore_sha)."
    }
  }
}
