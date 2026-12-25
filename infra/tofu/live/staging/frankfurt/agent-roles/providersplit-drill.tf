# W565 (P5 intensive validation check V6, 26 Dec 2026): one fixed, parameter-checked SSM document that T-11 `kiorly-test-provider-split` may run on the one TEST host (the existing
# `kiorly-test-provider-split-*` prefix pattern covers it: no role, policy or boundary change). Public-safe: no secrets, no account id, no host id.
#   restore-drill   `source=kiorly_provider|platform`, `upload=yes|no`: read-only pg_dump -Fc of the source, optional upload under dumps/test/_cutover-snapshots/<source>/drill-<ts>.dump,
#                   restore into the scratch database kx_w565_restore_scratch (never over a product database), per-table count and md5 comparison, migration ledger and column catalog
#                   comparison, measured seconds (dump, upload, restore, verify, RTO) and the data-loss window (cut to failure, plus rows the source gained after the cut).
#                   Takes the host deploy lock (refuses while a deploy runs), drops ONLY the scratch database, writes no marker, never touches `snapshot.ok`.
#   services-state `view=state|probe`, `seconds` (1 to 1500, probe only): read-only table of every kx-test container (id, image id and digest, image tag, start time, uptime, status, health, restarts) with the
#                   readiness status of the Marketplace API and the Provider, and an outage probe (0.5 s) that prints the measured outage windows of each service while a release runs elsewhere. Takes no lock, changes nothing (V9).
# Enumerated words only: there is no free-text parameter. The script is providersplit-drill-restore.sh (sha256 pinned in the plan check below).

locals {
  drill_restore_script  = file("${path.module}/providersplit-drill-restore.sh")
  drill_restore_sha     = "7b0459d825cf10b758be40afa67355e7e9d61c0de6d621767f773d247e28282d"
  drill_services_script = file("${path.module}/providersplit-drill-services.sh")
  drill_services_sha    = "585edc6a776a75334fb607a4de33e823542c901d4cc0804b4d2cd69827cdc847"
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

resource "aws_ssm_document" "provider_split_services_state" {
  name            = "kiorly-test-provider-split-services-state"
  document_type   = "Command"
  document_format = "JSON"
  tags            = { Purpose = "T-11" }
  content = jsonencode({
    schemaVersion = "2.2"
    description   = "W565 TEST: read-only table of the kx-test containers (ids, image digests, uptime, health) and an outage probe of the Marketplace API and the Provider readiness endpoints. No lock, no change."
    parameters = {
      view    = { type = "String", description = "state | probe", allowedPattern = "^(state|probe)$", default = "state" }
      seconds = { type = "String", description = "probe length in seconds, 1 to 1500 (ignored by state)", allowedPattern = "^[0-9]{1,4}$", default = "1" }
    }
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "servicesState"
      inputs = { timeoutSeconds = "1800", runCommand = split("\n", trimspace(local.drill_services_script)) }
    }]
  })

  lifecycle {
    precondition {
      condition     = sha256(local.drill_services_script) == local.drill_services_sha
      error_message = "providersplit-drill-services.sh does not match the reviewed sha256 (drill_services_sha)."
    }
  }
}
