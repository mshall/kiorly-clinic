# W561 (P5 intensive validation, 26 Dec 2026): ONE fixed SSM document under the existing T-11 prefix (`kiorly-test-provider-split-*`, so NO role or policy change). TEST only. Public-safe: it prints names, counts, words,
# seconds and milliseconds only; no secret, account id, host id, URL or row value.
#   p5   `checks=v1,v2,...` `mode=dry|apply` `scale=smoke|full` `run=<4-12 chars>`. Runs the embedded synthetic driver (scripts/separation/p5-ivg-driver.mjs, gzip + base64, sha256 checked on the host before use) in ONE one-shot container
#        from the image the TEST Provider runs. The driver starts its own copy of the Provider service (mock partner, no jobs, a throwaway identity key) and drives the real HTTP routes against the real Provider database with synthetic
#        patients `p5ivg_<run>_*`. Host actions are only the allow-listed verbs of the document (database terminate/block/unblock of kiorly_provider or platform, stop/start of the Marketplace container) with watchdogs and exit traps.
#        The document refuses unless the Provider is on its own database, both services are ready, the flag snapshot is FRESH, no deploy holds the host lock, the host load is under 10, the root disk has 8 GiB and memory 2 GiB free.

locals {
  # sha256 of the raw bytes of the driver embedded below (scripts/separation/p5-ivg-driver.mjs); a plan fails if the file changes without a new review of this constant. Refresh: shasum -a 256 scripts/separation/p5-ivg-driver.mjs. CI guard: scripts/separation/p5-driver-sha-pin.test.mjs (W689)
  p5_drv_sha  = "b7025139c9e48c2f55839d196c9079be2ffb803d6391c85334148d94cfc0f7cf"
  p5_drv_file = file("${path.module}/../../../../../../scripts/separation/p5-ivg-driver.mjs")
  p5_script_run = replace(replace(file("${path.module}/providersplit-p5-run.sh"),
    "@@DRV_B64@@", replace(base64gzip(local.p5_drv_file), "/(.{200})/", "$1\n")),
  "@@DRV_SHA@@", local.p5_drv_sha)
}

resource "aws_ssm_document" "provider_split_p5" {
  name            = "kiorly-test-provider-split-p5"
  document_type   = "Command"
  document_format = "JSON"
  tags            = { Purpose = "T-11" }
  content = jsonencode({
    schemaVersion = "2.2"
    description   = "W561 TEST: P5 intensive validation driver. Synthetic patients, mock partner, no money. Runs the sha256-checked driver in a one-shot container from the Provider image against the Provider database; only allow-listed host verbs (database terminate or block of kiorly_provider or platform, Marketplace container stop and start) with watchdogs. Prints counts, latencies and PASS or FAIL words."
    parameters = {
      checks = { type = "String", description = "comma list of v1 v2 v4 v8 v11 v12", allowedPattern = "^(v1|v2|v4|v8|v11|v12)(,(v1|v2|v4|v8|v11|v12)){0,5}$", default = "v1" }
      mode   = { type = "String", description = "dry | apply", allowedPattern = "^(dry|apply)$", default = "dry" }
      scale  = { type = "String", description = "smoke | full", allowedPattern = "^(smoke|full)$", default = "smoke" }
      run    = { type = "String", description = "run id, 4 to 12 lowercase letters or digits", allowedPattern = "^[a-z0-9]{4,12}$" }
    }
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "p5Run"
      inputs = { timeoutSeconds = "3600", runCommand = split("\n", trimspace("${local.sw2_lib}\n${local.p5_script_run}")) }
    }]
  })
  lifecycle {
    precondition {
      condition     = sha256(local.p5_drv_file) == local.p5_drv_sha
      error_message = "the embedded P5 driver differs from its reviewed sha256 constant: review the change, then update the constant in providersplit-p5.tf"
    }
  }
}

# Read-only companion (W561): prints the payment-mode words of the running Marketplace container (no secret, no other value).
resource "aws_ssm_document" "provider_split_mpenv" {
  name            = "kiorly-test-provider-split-mpenv"
  document_type   = "Command"
  document_format = "JSON"
  tags            = { Purpose = "T-11" }
  content = jsonencode({
    schemaVersion = "2.2"
    description   = "W561 TEST read-only: SANDBOX_PAYMENTS_ALLOWED, PAYMENT_MODE, PSP_MODE and NODE_ENV of the running Marketplace container, as words only."
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "mpEnv"
      inputs = { timeoutSeconds = "120", runCommand = split("\n", trimspace("${local.sw2_lib}\n${file("${path.module}/providersplit-p5-mpenv.sh")}")) }
    }]
  })
}
