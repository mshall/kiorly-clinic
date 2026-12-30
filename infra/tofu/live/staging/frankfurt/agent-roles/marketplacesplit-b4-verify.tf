# AH-C2 Phase B window B4 (Marketplace), Q-835: the READ ONLY post-switch verify document. DRAFT, INERT: merging applies nothing; `tofu apply` and every run is a coordinator window action, TEST only.
# Kept in its own file so the B2 set (marketplacesplit-b2.tf) and the B3 switch set (marketplacesplit-switch.tf) and their guard tests do not change. Same T-11 prefix; whether the private role policy covers it is UNVERIFIED (founder SSO window).
# One parameter, `view`, with an allowed pattern; it selects nothing but which read-only readings run. Names, counts, words and UTC times only; never a URL, an id or a value.

locals {
  mp_b4_script = file("${path.module}/marketplacesplit-b4-verify.sh")
}

resource "aws_ssm_document" "marketplace_split_b4_verify" {
  name            = "kiorly-test-marketplace-split-b4-verify"
  document_type   = "Command"
  document_format = "JSON"
  tags            = { Purpose = "T-11" }
  content = jsonencode({
    schemaVersion = "2.2"
    description   = "AH-C2 Phase B B4 TEST (read only): post-switch readings C1 ownership, C3 ledger, C5/C6 hashes, C8 outbox ids, C10 env database. Rolecheck, counts, fk, restore and the other-products check stay separate or manual. Changes nothing."
    parameters = {
      view = { type = "String", description = "catalog | ledger | hash | outbox | env | all", allowedPattern = "^(catalog|ledger|hash|outbox|env|all)$", default = "all" }
    }
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "b4Verify"
      inputs = { timeoutSeconds = "600", runCommand = split("\n", trimspace("${file("${path.module}/marketplacesplit-switch-lib.sh")}\n${local.mp_b4_script}")) }
    }]
  })
}
