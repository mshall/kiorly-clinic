# AH-C2 Phase B window B3 (Marketplace), Q-834: the REPLAY and REPLAY-VERIFY documents (rare rollback path). DRAFT, INERT: merging applies nothing; `tofu apply` and every run is a coordinator window action, TEST only.
# Own file so the five-document switch set (marketplacesplit-switch.tf) and its guard test do not change. Same T-11 prefix; whether the private role policy covers it is UNVERIFIED (founder SSO window).
#   b3-replay         mode=dry|apply. Copies rows written on kiorly_marketplace after write-env back into the shared copy (one transaction, upsert, no delete). dry plans and changes nothing.
#   b3-replay-verify  no parameter. Read only proof, writes replay-verify.pass only on PASS (the marker switch-remove-env consumes).
# Names, counts, words and UTC times only; never a URL or a row value.

locals {
  mp_rp_script        = file("${path.module}/marketplacesplit-b3-replay.sh")
  mp_rp_script_verify = file("${path.module}/marketplacesplit-b3-replay-verify.sh")
}

resource "aws_ssm_document" "marketplace_split_b3_replay" {
  name            = "kiorly-test-marketplace-split-b3-replay"
  document_type   = "Command"
  document_format = "JSON"
  tags            = { Purpose = "T-11" }
  content = jsonencode({
    schemaVersion = "2.2"
    description   = "AH-C2 Phase B B3 TEST: replay rows written on kiorly_marketplace after write-env into the shared copy (apply: one transaction, upsert by primary key, no delete; dry: plan only)."
    parameters = {
      mode = { type = "String", description = "dry | apply", allowedPattern = "^(dry|apply)$", default = "dry" }
    }
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "b3Replay"
      inputs = { timeoutSeconds = "1800", runCommand = split("\n", trimspace("${file("${path.module}/marketplacesplit-switch-lib.sh")}\n${local.mp_rp_script}")) }
    }]
  })
}

resource "aws_ssm_document" "marketplace_split_b3_replay_verify" {
  name            = "kiorly-test-marketplace-split-b3-replay-verify"
  document_type   = "Command"
  document_format = "JSON"
  tags            = { Purpose = "T-11" }
  content = jsonencode({
    schemaVersion = "2.2"
    description   = "AH-C2 Phase B B3 TEST (read only apart from its marker): proves the replayed window is identical on both sides and writes replay-verify.pass only on PASS."
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "b3ReplayVerify"
      inputs = { timeoutSeconds = "900", runCommand = split("\n", trimspace("${file("${path.module}/marketplacesplit-switch-lib.sh")}\n${local.mp_rp_script_verify}")) }
    }]
  })
}
