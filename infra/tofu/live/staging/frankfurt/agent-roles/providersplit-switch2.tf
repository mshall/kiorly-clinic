# W554 (AH-C2, 26 Dec 2026): the SWITCH ITSELF made executable and reviewed, TEST only, not executed by this change. Five fixed, parameter-checked SSM documents under the existing T-11 prefix
# (`kiorly-test-provider-split-*`, so NO role or policy change: the role may run exactly this document-name prefix on the one TEST host and nothing else). Public-safe: no secret, no account id, no host id,
# no URL, no row value; every document prints names, counts, words and UTC times only.
#   switch-preflight  READ ONLY. One table of PASS/FAIL rows: host guards, no deploy running, root disk over 8 GiB, role credentials and the runtime login, helper hash and `--check`, the whole role negative matrix
#                     (rolecheck all), the final delta in dry mode from the hash-checked migrate image, the Provider flag snapshot FRESH on its own credentials, the Pay owner pair secret and the Pay owner port
#                     (the eight operations answer, none with 501), the restore point marker (shown).
#   switch-freeze     mode=dry|apply. The WRITE FREEZE: stops the Provider container, records freeze time and last-write watermark in the switch state, refuses without a restore point of this window.
#   switch-write-env  mode=dry|apply, payOwner=remote|deferred (explicit, no default). Creates provider-database.env (runtime role of kiorly_provider) with the reviewed, embedded, sha256-checked helper, atomically, 0600.
#                     Refuses unless: the file is absent, the Provider is stopped, a freeze of this switch exists, the final delta PASSED after the freeze (marker written by `delta mode=final`), the runtime role logs in,
#                     the flag snapshot is FRESH, and (remote) the Pay owner port answers on all eight operations. It does not start the Provider (the release does).
#   switch-remove-env mode=dry|apply. Rollback step: deletes the file. Refuses while the Provider runs, and when the Provider ran on kiorly_provider after the file was written without a VERIFIED replay after it stopped.
#   switch-verify     READ ONLY. What each container really runs on (database and role NAME of its DATABASE_URL), health, readiness, the Provider flag snapshot words, the Pay owner mode word, the switch state.
# Start and health: the shared release workflow already recreates and starts the Provider with `up --wait` (the release path covers it), so there is no `start` document.
# Markers (state directory /var/lib/kx-provider-switch, 0700, written by the documents, never by hand): snapshot.ok (snapshot), freeze.state, delta-final.pass (delta final), env.state, replay-verify.pass (replay verify), rollback.state.

locals {
  sw2_lib = file("${path.module}/providersplit-switch2-lib.sh")

  sw2_helper = { b64 = local.psw_env_b64, sha = local.psw_env_sha }

  # the two embedded scripts of the preflight: the role matrix (all views) and the delta in dry mode (the `tag` parameter of the preflight document fills its placeholder)
  sw2_rolecheck = replace(local.roles_check_script, "{{view}}", "all")
  sw2_delta_dry = replace("${local.psw_common}${local.psw_delta_script}", "{{mode}}", "dry")

  sw2_script_freeze     = file("${path.module}/providersplit-switch2-freeze.sh")
  sw2_script_remove_env = file("${path.module}/providersplit-switch2-remove-env.sh")
  sw2_script_verify     = file("${path.module}/providersplit-switch2-verify.sh")
  sw2_script_write_env = replace(replace(file("${path.module}/providersplit-switch2-write-env.sh"),
    "@@HELPER_B64@@", local.sw2_helper.b64),
  "@@HELPER_SHA@@", local.sw2_helper.sha)
  sw2_script_preflight = replace(replace(replace(replace(file("${path.module}/providersplit-switch2-preflight.sh"),
    "@@HELPER_B64@@", local.sw2_helper.b64),
    "@@HELPER_SHA@@", local.sw2_helper.sha),
    "@@ROLECHECK@@", trimsuffix(local.sw2_rolecheck, "\n")),
  "@@DELTA_DRY@@", trimsuffix(local.sw2_delta_dry, "\n"))
}

resource "aws_ssm_document" "provider_split_switch_preflight" {
  name            = "kiorly-test-provider-split-switch-preflight"
  document_type   = "Command"
  document_format = "JSON"
  tags            = { Purpose = "T-11" }
  content = jsonencode({
    schemaVersion = "2.2"
    description   = "W554 TEST (read only): every precondition of the Provider switch window as one PASS/FAIL table (host, disk, credentials, role matrix, dry final delta, flag snapshot, Pay owner port with its eight operations)."
    parameters = {
      tag      = { type = "String", description = "image tag <8 hex>-provider-migrate in the TEST platform repository (the dry delta runs from it)", allowedPattern = "^[0-9a-f]{8}-provider-migrate$" }
      identity = { type = "String", description = "independent (default) | independent-owner: the independent logins the embedded dry delta connects as (the old logins platform and kiorly_provider are refused)", allowedPattern = "^(independent|independent-owner)$", default = "independent" }
    }
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "switchPreflight"
      inputs = { timeoutSeconds = "1800", runCommand = split("\n", trimspace("${local.sw2_lib}\n${local.sw2_script_preflight}")) }
    }]
  })
}

resource "aws_ssm_document" "provider_split_switch_freeze" {
  name            = "kiorly-test-provider-split-switch-freeze"
  document_type   = "Command"
  document_format = "JSON"
  tags            = { Purpose = "T-11" }
  content = jsonencode({
    schemaVersion = "2.2"
    description   = "W554 TEST: the write freeze of the Provider switch (stop the Provider container, record the freeze time and the last-write watermark). dry shows the checks and the plan, apply stops the container. Refuses without a restore point of this window."
    parameters = {
      mode = { type = "String", description = "dry | apply", allowedPattern = "^(dry|apply)$", default = "dry" }
    }
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "switchFreeze"
      inputs = { timeoutSeconds = "600", runCommand = split("\n", trimspace("${local.sw2_lib}\n${local.sw2_script_freeze}")) }
    }]
  })
}

resource "aws_ssm_document" "provider_split_switch_write_env" {
  name            = "kiorly-test-provider-split-switch-write-env"
  document_type   = "Command"
  document_format = "JSON"
  tags            = { Purpose = "T-11" }
  content = jsonencode({
    schemaVersion = "2.2"
    description   = "W554 TEST: create provider-database.env (runtime role of kiorly_provider, flag snapshot variables, optional Pay owner variables) from the embedded sha256-checked helper, atomically, 0600. Refuses unless the delta gate passed after the freeze, the flag snapshot is FRESH and the Pay owner mode is explicit."
    parameters = {
      mode     = { type = "String", description = "dry | apply", allowedPattern = "^(dry|apply)$", default = "dry" }
      payOwner = { type = "String", description = "remote (the Provider asks the Pay owner for every money write) | deferred (money paths answer 503 PAY_LEDGER_NOT_OWNED_HERE): an explicit choice", allowedPattern = "^(remote|deferred)$" }
    }
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "switchWriteEnv"
      inputs = { timeoutSeconds = "900", runCommand = split("\n", trimspace("${local.sw2_lib}\n${local.sw2_script_write_env}")) }
    }]
  })
}

resource "aws_ssm_document" "provider_split_switch_remove_env" {
  name            = "kiorly-test-provider-split-switch-remove-env"
  document_type   = "Command"
  document_format = "JSON"
  tags            = { Purpose = "T-11" }
  content = jsonencode({
    schemaVersion = "2.2"
    description   = "W554 TEST: rollback step, delete provider-database.env. Refuses while the Provider runs and when the Provider ran on kiorly_provider after the file was written without a verified replay after it stopped."
    parameters = {
      mode = { type = "String", description = "dry | apply", allowedPattern = "^(dry|apply)$", default = "dry" }
    }
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "switchRemoveEnv"
      inputs = { timeoutSeconds = "300", runCommand = split("\n", trimspace("${local.sw2_lib}\n${local.sw2_script_remove_env}")) }
    }]
  })
}

resource "aws_ssm_document" "provider_split_switch_verify" {
  name            = "kiorly-test-provider-split-switch-verify"
  document_type   = "Command"
  document_format = "JSON"
  tags            = { Purpose = "T-11" }
  content = jsonencode({
    schemaVersion = "2.2"
    description   = "W554 TEST (read only): the database and role NAME each service container really runs on, health and readiness, the Provider flag snapshot words, the Pay owner mode word and the switch state. Never a URL or a value."
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "switchVerify"
      inputs = { timeoutSeconds = "300", runCommand = split("\n", trimspace("${local.sw2_lib}\n${local.sw2_script_verify}")) }
    }]
  })
}
