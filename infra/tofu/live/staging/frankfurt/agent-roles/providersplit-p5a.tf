# W566 (P5, 26 Dec 2026): ONE fixed SSM document for the REVERSIBLE first step of the VerticalBooking contract in the Marketplace database, TEST only, under the existing T-11 prefix (`kiorly-test-provider-split-*`, so NO role or policy change).
# Public-safe: no secret, no account id, no host id, no URL, no row value; the document prints names, counts, 8-hex hashes, words and seconds only.
#   mode=plan|verify      READ ONLY (state, dependency checks, topology guard, owner table, baseline equality, database log lines naming the missing relation).
#   mode=apply|reverse    the ONE rename and its exact opposite (`VerticalBooking` <-> `VerticalBooking_p5_retired`) in one transaction that proves equal row count and row-content hash before the commit; needs confirmTarget=platform and the host deploy lock.
#   mode=seed|unseed      synthetic rows `p5a-drill-<n>` (1 to 500) in both the Marketplace and the owner table, and their removal (the only DELETE, scoped to that id prefix); needs confirmTarget=platform.
# There is no DROP, TRUNCATE, CASCADE, UPDATE or free-text parameter anywhere in the document: every input is an enumerated word or a number checked by the script. The script is the document text, so its sha256 is the reviewed constant below
# (a plan fails when the file changes without a new review). The permanent removal (P5b) is NOT here and is never run by an agent.

locals {
  # sha256 of providersplit-p5a.sh (W566; Q-322 derives the Marketplace database from the running Marketplace container: platform in the shared API container before B3, kiorly_marketplace in the dedicated platform-marketplace container after B3;
  # Q-410 compares that database with the typed confirmTarget plus a read-only session check under a hard timeout (row marketplace_on_target_database, C5 R8);
  # mutation-tested and fixture-tested by scripts/separation/p5a-quarantine.test.mjs, scripts/separation/q322-dbname-followups.test.mjs and scripts/separation/p5a-target-row.test.mjs)
  p5a_sha    = "2b589490a41346221374a06be914f07420479ff38a6498152a6069289c5957a3"
  p5a_script = file("${path.module}/providersplit-p5a.sh")
}

resource "aws_ssm_document" "provider_split_p5a" {
  name            = "kiorly-test-provider-split-p5a"
  document_type   = "Command"
  document_format = "JSON"
  tags            = { Purpose = "T-11" }
  content = jsonencode({
    schemaVersion = "2.2"
    description   = "W566 TEST: P5a reversible quarantine of the Marketplace VerticalBooking table (rename to a holding name and back, row count and content hash proved equal inside the transaction), dependency checks, topology guard and synthetic seed rows. Never drops, truncates or updates a row. No credential or row value is printed."
    parameters = {
      mode          = { type = "String", description = "plan | verify | apply | reverse | seed | unseed", allowedPattern = "^(plan|verify|apply|reverse|seed|unseed)$", default = "plan" }
      confirmTarget = { type = "String", description = "platform is required for apply, reverse, seed and unseed (the Marketplace database name, typed on purpose); row marketplace_on_target_database compares it with the database of the running Marketplace container, and apply, seed and unseed are refused unless that row reads PASS platform", allowedPattern = "^(platform|none)$", default = "none" }
      rows          = { type = "String", description = "seed only: number of synthetic rows, 1 to 500", allowedPattern = "^[0-9]{1,3}$", default = "100" }
    }
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "p5aQuarantine"
      inputs = { timeoutSeconds = "900", runCommand = split("\n", trimspace("${local.sw2_lib}\n${local.p5a_script}")) }
    }]
  })
  lifecycle {
    precondition {
      condition     = sha256(local.p5a_script) == local.p5a_sha
      error_message = "providersplit-p5a.sh differs from its reviewed sha256 constant: review the change, then update p5a_sha in providersplit-p5a.tf"
    }
  }
}
