# A5 (31 Dec 2026, pre-H0): the platform SWITCH documents, mirroring marketplacesplit-switch.tf and providersplit-switch2.tf. DRAFT, INERT: merging applies nothing; `tofu apply` and every run is a coordinator window action, TEST only.
# Purpose: `platform-api` and `platform-jobs` (and with them everything that still reads platform.env through them, the Marketplace role on TEST included) move from the shared login `platform` to their own
# independent logins `kiorly_platform_runtime` and `kiorly_platform_jobs` of the same database `platform` (roles and grants: platformsplit-roles-apply.sql, nothing new). NOTHING is revoked: the old login keeps working until the
# founder-authorized N7 step. Same database, so no snapshot, freeze, replay or data copy. Three fixed, parameter-checked SSM documents under the T-11 prefix (`kiorly-test-platform-split-switch-*`; whether the private role
# policy covers this prefix is UNVERIFIED, checked in the founder SSO window, same open point as the Provider and Marketplace switch documents; the g2 policy names must list these three documents):
#   switch-write-env   mode=dry|apply. Creates the two OPTIONAL per-service env files the compose file reads after platform.env (platform-database.env for platform-api, platform-jobs-database.env for platform-jobs), each ONE
#                      DATABASE_URL of the independent login, atomically, 0600, only after both independent logins pass the hash-checked probe. Starts and stops nothing.
#   switch-remove-env  mode=dry|apply. Rollback: deletes both files (then the same release runs on platform.env again). Refuses when the old login is NOLOGIN (N7 applied) or its state is unreadable.
#   switch-verify      READ ONLY. phase=preflight|switched (default switched): per service, connect as the independent login, minimal read/write probe rolled back, effective connection settings of the container, PASS/FAIL
#                      per service; exit 0 clean, 1 findings, 2 could not check (fail closed). Never revokes anything.
# The probe SQL (platformsplit-switch-probe.sql) travels inside write-env and verify; its sha256 is computed from the repository file when the document is planned and checked on the host before anything runs (exit 6).
# Markers (state directory /var/lib/kx-platform-switch, 0700, written by the documents, never by hand): env.state, rollback.state.

locals {
  platform_sw_lib               = file("${path.module}/platformsplit-switch-lib.sh")
  platform_sw_probe_sql         = file("${path.module}/platformsplit-switch-probe.sql")
  platform_sw_probe_sha         = sha256(local.platform_sw_probe_sql)
  platform_sw_probe_lib         = replace(replace(file("${path.module}/platformsplit-switch-probe-lib.sh"), "@@PROBE_SQL@@", trimsuffix(local.platform_sw_probe_sql, "\n")), "@@PROBE_SHA@@", local.platform_sw_probe_sha)
  platform_sw_script_write_env  = file("${path.module}/platformsplit-switch-write-env.sh")
  platform_sw_script_remove_env = file("${path.module}/platformsplit-switch-remove-env.sh")
  platform_sw_script_verify     = file("${path.module}/platformsplit-switch-verify.sh")
}

resource "aws_ssm_document" "platform_split_switch_write_env" {
  name            = "kiorly-test-platform-split-switch-write-env"
  document_type   = "Command"
  document_format = "JSON"
  tags            = { Purpose = "T-11" }
  content = jsonencode({
    schemaVersion = "2.2"
    description   = "A5 TEST: create platform-database.env and platform-jobs-database.env (independent logins kiorly_platform_runtime and kiorly_platform_jobs on platform), atomically, 0600, after both logins pass the probe. Starts nothing, revokes nothing, never touches the old login."
    parameters = {
      mode = { type = "String", description = "dry | apply", allowedPattern = "^(dry|apply)$", default = "dry" }
    }
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "platformSwitchWriteEnv"
      inputs = { timeoutSeconds = "600", runCommand = split("\n", trimspace("${local.platform_sw_lib}\n${local.platform_sw_probe_lib}\n${local.platform_sw_script_write_env}")) }
    }]
  })
}

resource "aws_ssm_document" "platform_split_switch_remove_env" {
  name            = "kiorly-test-platform-split-switch-remove-env"
  document_type   = "Command"
  document_format = "JSON"
  tags            = { Purpose = "T-11" }
  content = jsonencode({
    schemaVersion = "2.2"
    description   = "A5 TEST rollback: delete the two per-service platform env files so the next release runs platform-api and platform-jobs on platform.env again. Refuses when the old login cannot log in. No database, role or platform.env is touched."
    parameters = {
      mode = { type = "String", description = "dry | apply", allowedPattern = "^(dry|apply)$", default = "dry" }
    }
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "platformSwitchRemoveEnv"
      inputs = { timeoutSeconds = "300", runCommand = split("\n", trimspace("${local.platform_sw_lib}\n${local.platform_sw_script_remove_env}")) }
    }]
  })
}

resource "aws_ssm_document" "platform_split_switch_verify" {
  name            = "kiorly-test-platform-split-switch-verify"
  document_type   = "Command"
  document_format = "JSON"
  tags            = { Purpose = "T-11" }
  content = jsonencode({
    schemaVersion = "2.2"
    description   = "A5 TEST (read only): per platform service connect as the independent login, minimal read/write probe (rolled back), effective connection settings of the container, PASS or FAIL per service. Exit 0 clean, 1 findings, 2 could not check. Never revokes anything."
    parameters = {
      phase = { type = "String", description = "preflight (before the switch: logins must work) | switched (after the release: the services must run on them, default)", allowedPattern = "^(preflight|switched)$", default = "switched" }
    }
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "platformSwitchVerify"
      inputs = { timeoutSeconds = "300", runCommand = split("\n", trimspace("${local.platform_sw_lib}\n${local.platform_sw_probe_lib}\n${local.platform_sw_script_verify}")) }
    }]
  })
}
