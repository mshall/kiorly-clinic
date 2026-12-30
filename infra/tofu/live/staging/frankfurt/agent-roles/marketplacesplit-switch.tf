# AH-C2 Phase B window B3 (Marketplace), 28 Dec 2026: the database SWITCH documents, mirroring providersplit-switch2.tf. DRAFT, INERT: merging applies nothing; `tofu apply` and every run is a coordinator window action, TEST only.
# Five fixed, parameter-checked SSM documents under the T-11 prefix (`kiorly-test-marketplace-split-*`; whether the private role policy covers this prefix is UNVERIFIED, checked in the founder SSO window, same open point as B1).
# Public-safe: no secret, account id, host id, URL or row value; every document prints names, counts, words and UTC times only.
#   switch-snapshot   mode=dry|apply|verify. Pre-switch restore point: custom-format dump of kiorly_marketplace plus sha256 of the dump, of the data-only dump and of the schema of the shared database; verify re-hashes it.
#   switch-freeze     mode=dry|apply. Stops the dormant Marketplace container if up, proves the shared copy is quiet (watermark unchanged across two reads), records freeze time. Refuses without a snapshot younger than 4 h.
#   switch-write-env  mode=dry|apply. Creates marketplace-split.env (runtime role of kiorly_marketplace, SERVICE_ROLE=marketplace, port 4010, JOBS_ENABLED=false, PAY_OWNER_PORT_REMOTE=true), atomically, 0600. Does not start anything.
#   switch-remove-env mode=dry|apply, step=remove-env|replay|replay-verify (Q-834). ROLLBACK family, all inside this one approved document name (no extra document: the agent-roles permission set stays at 28 names).
#                     step=remove-env (default): deletes the file. Refuses while the container runs, without a matching pre-switch dump hash, and when it ran on the new database without a verified replay.
#                     step=replay (marketplacesplit-b3-replay.sh): copies rows the dormant container wrote on kiorly_marketplace after write-env back into the shared copy (one transaction, upsert, no delete); mode=dry plans only.
#                     step=replay-verify (marketplacesplit-b3-replay-verify.sh): read only proof; writes replay-verify.pass only on PASS; `mode` is ignored.
#   switch-verify     READ ONLY. check=state (default): database and role NAME each container really runs on, health, readiness, switch state. check=preflight (Q-833): the READ ONLY pre-switch gate run before switch-snapshot
#                     (marketplacesplit-switch-preflight.sh). It rides in this already approved document name so the agent-roles plan set stays at 28 names; there is no sixth switch document.
# Markers (state directory /var/lib/kx-marketplace-switch, 0700, written by the documents, never by hand): snapshot.ok, freeze.state, env.state, write-env.pass, replay-verify.pass, rollback.state.

locals {
  mp_sw_lib = file("${path.module}/marketplacesplit-switch-lib.sh")

  mp_sw_script_snapshot   = file("${path.module}/marketplacesplit-switch-snapshot.sh")
  mp_sw_script_freeze     = file("${path.module}/marketplacesplit-switch-freeze.sh")
  mp_sw_script_write_env  = file("${path.module}/marketplacesplit-switch-write-env.sh")
  mp_sw_script_remove_env = file("${path.module}/marketplacesplit-switch-remove-env.sh")
  mp_sw_script_verify     = file("${path.module}/marketplacesplit-switch-verify.sh")
  mp_sw_script_preflight  = file("${path.module}/marketplacesplit-switch-preflight.sh")
  mp_rp_script            = file("${path.module}/marketplacesplit-b3-replay.sh")
  mp_rp_script_verify     = file("${path.module}/marketplacesplit-b3-replay-verify.sh")

  # switch-verify carries two READ ONLY views chosen by the allow-listed parameter `check` (state|preflight); the lib runs first for both, so the TEST-host refusal precedes every row.
  mp_sw_verify_lines = "${local.mp_sw_lib}\nCHK=\"{{check}}\"\nif [ \"$CHK\" = preflight ]; then\n${local.mp_sw_script_preflight}\nelse\n${local.mp_sw_script_verify}\nfi"

  # switch-remove-env carries three rollback steps chosen by the allow-listed parameter `step` (remove-env|replay|replay-verify); the lib runs first for all, so the TEST-host refusal precedes every step. Default remove-env keeps the old behaviour.
  mp_sw_remove_lines = "${local.mp_sw_lib}\nSTEP=\"{{step}}\"\nif [ \"$STEP\" = replay ]; then\n${local.mp_rp_script}\nelif [ \"$STEP\" = replay-verify ]; then\n${local.mp_rp_script_verify}\nelse\n${local.mp_sw_script_remove_env}\nfi"
}

resource "aws_ssm_document" "marketplace_split_switch_snapshot" {
  name            = "kiorly-test-marketplace-split-switch-snapshot"
  document_type   = "Command"
  document_format = "JSON"
  tags            = { Purpose = "T-11" }
  content = jsonencode({
    schemaVersion = "2.2"
    description   = "AH-C2 Phase B B3 TEST: pre-switch restore point and dump hash of kiorly_marketplace (apply writes the dump, verify re-hashes it, dry shows the plan). Nothing is dropped or changed."
    parameters = {
      mode = { type = "String", description = "dry | apply | verify", allowedPattern = "^(dry|apply|verify)$", default = "dry" }
    }
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "switchSnapshot"
      inputs = { timeoutSeconds = "1800", runCommand = split("\n", trimspace("${local.mp_sw_lib}\n${local.mp_sw_script_snapshot}")) }
    }]
  })
}

resource "aws_ssm_document" "marketplace_split_switch_freeze" {
  name            = "kiorly-test-marketplace-split-switch-freeze"
  document_type   = "Command"
  document_format = "JSON"
  tags            = { Purpose = "T-11" }
  content = jsonencode({
    schemaVersion = "2.2"
    description   = "AH-C2 Phase B B3 TEST: write freeze of the Marketplace-owned tables in the shared database (stop the dormant container if up, prove the shared copy is quiet, record freeze time). Refuses without a snapshot of this window."
    parameters = {
      mode = { type = "String", description = "dry | apply", allowedPattern = "^(dry|apply)$", default = "dry" }
    }
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "switchFreeze"
      inputs = { timeoutSeconds = "600", runCommand = split("\n", trimspace("${local.mp_sw_lib}\n${local.mp_sw_script_freeze}")) }
    }]
  })
}

resource "aws_ssm_document" "marketplace_split_switch_write_env" {
  name            = "kiorly-test-marketplace-split-switch-write-env"
  document_type   = "Command"
  document_format = "JSON"
  tags            = { Purpose = "T-11" }
  content = jsonencode({
    schemaVersion = "2.2"
    description   = "AH-C2 Phase B B3 TEST: create marketplace-split.env (runtime role of kiorly_marketplace, port 4010, jobs off, Pay owner remote) atomically, 0600. Refuses without a freeze and a snapshot of this window, without tables in the new database, or when the runtime role cannot log in."
    parameters = {
      mode = { type = "String", description = "dry | apply", allowedPattern = "^(dry|apply)$", default = "dry" }
    }
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "switchWriteEnv"
      inputs = { timeoutSeconds = "900", runCommand = split("\n", trimspace("${local.mp_sw_lib}\n${local.mp_sw_script_write_env}")) }
    }]
  })
}

resource "aws_ssm_document" "marketplace_split_switch_remove_env" {
  name            = "kiorly-test-marketplace-split-switch-remove-env"
  document_type   = "Command"
  document_format = "JSON"
  tags            = { Purpose = "T-11" }
  content = jsonencode({
    schemaVersion = "2.2"
    description   = "AH-C2 Phase B B3 TEST rollback family. step=remove-env (default): delete marketplace-split.env; refuses while the container runs, when the pre-switch dump hash no longer matches, and when it ran on the new database without a verified replay. step=replay: copy rows written on kiorly_marketplace after write-env into the shared copy (apply: one transaction, upsert by primary key, no delete; dry: plan only). step=replay-verify: read only proof, writes replay-verify.pass only on PASS."
    parameters = {
      mode = { type = "String", description = "dry | apply (ignored by step=replay-verify)", allowedPattern = "^(dry|apply)$", default = "dry" }
      step = { type = "String", description = "remove-env | replay | replay-verify", allowedPattern = "^(remove-env|replay|replay-verify)$", default = "remove-env" }
    }
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "switchRemoveEnv"
      inputs = { timeoutSeconds = "1800", runCommand = split("\n", trimspace(local.mp_sw_remove_lines)) }
    }]
  })
}

resource "aws_ssm_document" "marketplace_split_switch_verify" {
  name            = "kiorly-test-marketplace-split-switch-verify"
  document_type   = "Command"
  document_format = "JSON"
  tags            = { Purpose = "T-11" }
  content = jsonencode({
    schemaVersion = "2.2"
    description   = "AH-C2 Phase B B3 TEST (read only): check=state shows the database and role NAME each service container really runs on, health, readiness, port and the switch state; check=preflight is the pre-switch gate before switch-snapshot (automated rows 1-7 and 14, INFO restore point, manual rows listed as pending). Never a URL or a value. Changes nothing."
    parameters = {
      check = { type = "String", description = "state | preflight", allowedPattern = "^(state|preflight)$", default = "state" }
    }
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "switchVerify"
      inputs = { timeoutSeconds = "300", runCommand = split("\n", trimspace(local.mp_sw_verify_lines)) }
    }]
  })
}
