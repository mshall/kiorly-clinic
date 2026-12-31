# W559 (AH-C2, 26 Dec 2026): three fixed SSM documents for the operations the switch window could not do, TEST only, under the existing T-11 prefix (`kiorly-test-provider-split-*`, so NO role or policy change). Public-safe: no secret,
# no account id, no host id, no URL, no row value; every document prints names, counts, words, seconds and UTC times only.
#   parity       READ ONLY. `part=all|p5|routes`. The P5 parity script (scripts/separation/vertical-booking-p5-parity.mjs, embedded, sha256-pinned) in the hash-checked migrate image, platform -> kiorly_provider, both connections held inside
#                the host; plus the 92-route status parity (Provider 401/200/403 baseline, Marketplace 404) from inside each container. A PASS/FAIL table and counts.
#   restart      `kind=graceful|kill`, `mode=dry|apply`. One measured stop-and-start of ONLY the Provider container; never recreates it, never touches an env file, a marker or a database, never starts a stopped Provider.
#   logs-outbox  READ ONLY. `lines=1..500`, `view=all|logs|outbox`. Provider container facts, last N error log lines (filtered, redacted, grouped), outbox status counts, DEAD rows, owner-access intent backlog.
# Every embedded file is base64 inside the document and its sha256 is checked on the host before use (reviewed constants below; a plan fails if a file changes without a new review).

locals {
  # sha256 of the files embedded below: scripts/separation/vertical-booking-p5-parity.mjs (W531, main 6a8d4d19; re-pinned for the Q-361 missing-env CLI error path: exit 2, one error line, no stack), the psql stand-in and the route checker of this change
  ops_p5_sha     = "5894a33951d954b968982f1f99babfa787ed060b068c0b56113573396e5a8c02"
  ops_shim_sha   = "b6d69d084e82f496dfbf64dd93e31b239ae5a8e5033791f4a68a17de62342460"
  ops_routes_sha = "fc3b1848348edfb0a9c35fa9c82970a9b0772ac5e93cb77b1959f1908ef70de1"

  ops_p5_file     = file("${path.module}/../../../../../../scripts/separation/vertical-booking-p5-parity.mjs")
  ops_shim_file   = file("${path.module}/providersplit-ops-psql-shim.cjs")
  ops_routes_file = file("${path.module}/providersplit-ops-routes.mjs")

  ops_script_parity = replace(replace(replace(replace(replace(replace(replace(replace(file("${path.module}/providersplit-ops-parity.sh"),
    "@@ROUTES_B64@@", base64encode(local.ops_routes_file)),
    "@@ROUTES_SHA@@", local.ops_routes_sha),
    "@@P5_B64@@", base64encode(local.ops_p5_file)),
    "@@P5_SHA@@", local.ops_p5_sha),
    "@@SHIM_B64@@", base64encode(local.ops_shim_file)),
    "@@SHIM_SHA@@", local.ops_shim_sha),
    "@@SYNC_SHA@@", local.ps_sync_sha),
  "@@MIGRATE_SHA@@", local.ps_migrate_sha)
  ops_script_restart     = file("${path.module}/providersplit-ops-restart.sh")
  ops_script_logs_outbox = file("${path.module}/providersplit-ops-logs-outbox.sh")
}

resource "aws_ssm_document" "provider_split_parity" {
  name            = "kiorly-test-provider-split-parity"
  document_type   = "Command"
  document_format = "JSON"
  tags            = { Purpose = "T-11" }
  content = jsonencode({
    schemaVersion = "2.2"
    description   = "W559 TEST (read only): the P5 parity script (platform to kiorly_provider, both connections inside the host, read-only sessions) and the 92-route status parity, as counts and a PASS/FAIL table. No credential or value is printed."
    parameters = {
      tag      = { type = "String", description = "image tag <8 hex>-provider-migrate in the TEST platform repository (the parity script runs from it, after its script hashes are checked)", allowedPattern = "^[0-9a-f]{8}-provider-migrate$" }
      part     = { type = "String", description = "all | p5 | routes", allowedPattern = "^(all|p5|routes)$", default = "all" }
      identity = { type = "String", description = "independent (default: the kernel source is read as kiorly_platform_runtime) | independent-owner (kiorly_platform_migrator); the old login platform is refused", allowedPattern = "^(independent|independent-owner)$", default = "independent" }
    }
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "parity"
      inputs = { timeoutSeconds = "1200", runCommand = split("\n", trimspace("${local.sw2_lib}\n${local.ops_script_parity}")) }
    }]
  })
  lifecycle {
    precondition {
      condition     = sha256(local.ops_p5_file) == local.ops_p5_sha && sha256(local.ops_shim_file) == local.ops_shim_sha && sha256(local.ops_routes_file) == local.ops_routes_sha
      error_message = "an embedded file of the parity document differs from its reviewed sha256 constant: review the change, then update the constant in providersplit-ops.tf"
    }
  }
}

resource "aws_ssm_document" "provider_split_restart" {
  name            = "kiorly-test-provider-split-restart"
  document_type   = "Command"
  document_format = "JSON"
  tags            = { Purpose = "T-11" }
  content = jsonencode({
    schemaVersion = "2.2"
    description   = "W559 TEST: one measured stop-and-start (graceful SIGTERM or kill) of ONLY the Provider container. Leaves the env file, the switch markers and every database untouched, never starts a stopped Provider, never recreates the container. Prints stop, down and ready seconds and PASS/FAIL rows (switch state hashes equal, effective database unchanged, flag snapshot FRESH, Marketplace untouched)."
    parameters = {
      kind = { type = "String", description = "graceful | kill", allowedPattern = "^(graceful|kill)$", default = "graceful" }
      mode = { type = "String", description = "dry | apply", allowedPattern = "^(dry|apply)$", default = "dry" }
    }
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "providerRestart"
      inputs = { timeoutSeconds = "900", runCommand = split("\n", trimspace("${local.sw2_lib}\n${local.ops_script_restart}")) }
    }]
  })
}

resource "aws_ssm_document" "provider_split_logs_outbox" {
  name            = "kiorly-test-provider-split-logs-outbox"
  document_type   = "Command"
  document_format = "JSON"
  tags            = { Purpose = "T-11" }
  content = jsonencode({
    schemaVersion = "2.2"
    description   = "W559 TEST (read only): Provider container facts, the last N error log lines (pattern-filtered, redacted, grouped) and the outbox status counts (SENT, PENDING, FAILED, DEAD) of the Provider and Marketplace databases. Never a row value, payload or credential."
    parameters = {
      lines = { type = "String", description = "number of log lines to scan, 1 to 500", allowedPattern = "^[0-9]{1,3}$", default = "200" }
      view  = { type = "String", description = "all | logs | outbox", allowedPattern = "^(all|logs|outbox)$", default = "all" }
    }
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "providerLogsOutbox"
      inputs = { timeoutSeconds = "300", runCommand = split("\n", trimspace("${local.sw2_lib}\n${local.ops_script_logs_outbox}")) }
    }]
  })
}
