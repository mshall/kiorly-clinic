# AH-C2 Phase B window B3 (Marketplace), Q-833: the READ ONLY pre-switch preflight document. DRAFT, INERT: merging applies nothing; `tofu apply` and every run is a coordinator window action, TEST only.
# Kept in its own file so the five-document switch set (marketplacesplit-switch.tf) and its guard test do not change. Same T-11 prefix; whether the private role policy covers it is UNVERIFIED (founder SSO window).
# No parameter: nothing selects a database, container or mode. Names, counts, words and UTC times only; never a URL or a value.

locals {
  mp_pf_script = file("${path.module}/marketplacesplit-switch-preflight.sh")
}

resource "aws_ssm_document" "marketplace_split_switch_preflight" {
  name            = "kiorly-test-marketplace-split-switch-preflight"
  document_type   = "Command"
  document_format = "JSON"
  tags            = { Purpose = "T-11" }
  content = jsonencode({
    schemaVersion = "2.2"
    description   = "AH-C2 Phase B B3 TEST (read only): pre-switch gate before switch-snapshot. Automated rows 1-7 and 14 plus INFO restore point; the manual rows are listed as pending. Changes nothing."
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "switchPreflight"
      inputs = { timeoutSeconds = "300", runCommand = split("\n", trimspace("${file("${path.module}/marketplacesplit-switch-lib.sh")}\n${local.mp_pf_script}")) }
    }]
  })
}
