# SEP-N7-H0 (founder decision, 31 Dec 2026; class A, risk 4 infra; additive, PREPARATION ONLY): the N7 retire and restore pair for the three legacy per-database LOGIN roles
# (`platform` kernel login, also shared through platform.env; `kiorly_provider`; `kiorly_marketplace`). TWO new fixed SSM documents (document type Command, JSON, tag Purpose = T-11 like the sibling documents):
#   kiorly-test-n7-legacy-login-retire    action=dry|apply     dry: guards + the retire SQL in a transaction that is ROLLED BACK. apply: NOLOGIN (one transaction), then end every session of those roles (NOLOGIN does not).
#   kiorly-test-n7-legacy-login-restore   action=dry|restore   the reverse (LOGIN) with the same guards, never touching a secret or a session.
# Fixed role list, no free-form role name anywhere; never DROP; never a password change (a rotation makes SCRAM fail with 28P01 before NOLOGIN is observable). The SQL travels inside each document and its sha256 must equal the CONSTANTS below,
# which are literal on purpose (the B2 pin pattern: editing a SQL file without re-pinning here is a visible review diff and a red test; the document itself refuses, exit 6, when the hash differs).
# Nothing is applied by merging this file. `tofu apply`, the T-11 document-name policy (`kiorly-test-n7-*` is a NEW prefix that the private role policy may not yet cover: founder-gated, not in this repository) and the
# N7 revocation itself are founder SSO window actions. The verifier is the standalone host script n7-verify.sh (read only, not an SSM document: it would be a third create on top of the two this file adds).
# A7 plan-count note: this file adds 2 `aws_ssm_document` (retire, restore) to this root. The A7 constants in agent-roles-plan-check.mjs already reflect the current stack: the two N7 documents are outside the H0 sitting set (`DEFERRED_N7`; a saved plan containing either is a STOP), N7 apply is a founder-only C15 prerequisite run after H0 (applied separately by the founder with their own targeted plan and review), an untargeted plan of this root reports the two addresses as `OUTSIDE_SET` / `COUNT_MISMATCH`, and the targeted plan (`printTargets`) is unaffected.

locals {
  n7_retire_sql_sha    = "37e8e326c2300024b1787aca70205f2b0e6e2fc854468590e672a884b97ff49b"
  n7_terminate_sql_sha = "0a3afa0d650f7ba01c3c655c67813dca3cda73074d31fab94f2af12baff5f156"
  n7_restore_sql_sha   = "a7c3ac11ad2e8bb6098d0e3bddde51c7ef95f197ef3cbf576a63aac43a6ea632"

  n7_lib = trimsuffix(file("${path.module}/n7-legacy-login-lib.sh"), "\n")

  n7_retire_script = replace(replace(replace(replace(replace(file("${path.module}/n7-legacy-login-retire.sh"),
    "@@LIB@@", local.n7_lib),
    "@@RETIRE_SQL@@", trimsuffix(file("${path.module}/n7-legacy-login-retire.sql"), "\n")),
    "@@TERMINATE_SQL@@", trimsuffix(file("${path.module}/n7-legacy-login-terminate.sql"), "\n")),
    "@@RETIRE_SHA@@", local.n7_retire_sql_sha),
  "@@TERMINATE_SHA@@", local.n7_terminate_sql_sha)

  n7_restore_script = replace(replace(replace(file("${path.module}/n7-legacy-login-restore.sh"),
    "@@LIB@@", local.n7_lib),
    "@@RESTORE_SQL@@", trimsuffix(file("${path.module}/n7-legacy-login-restore.sql"), "\n")),
  "@@RESTORE_SHA@@", local.n7_restore_sql_sha)
}

resource "aws_ssm_document" "n7_legacy_login_retire" {
  name            = "kiorly-test-n7-legacy-login-retire"
  document_type   = "Command"
  document_format = "JSON"
  tags            = { Purpose = "T-11" }
  content = jsonencode({
    schemaVersion = "2.2"
    description   = "SEP-N7-H0 TEST: retire the three legacy login roles (NOLOGIN, then end their sessions), dry run in a rolled-back transaction or apply. Fixed role list, hash-checked SQL, no DROP, no secret change, no value printed."
    parameters = {
      action = { type = "String", description = "dry | apply", allowedPattern = "^(dry|apply)$", default = "dry" }
    }
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "n7Retire"
      inputs = { timeoutSeconds = "900", runCommand = split("\n", trimspace(local.n7_retire_script)) }
    }]
  })
}

resource "aws_ssm_document" "n7_legacy_login_restore" {
  name            = "kiorly-test-n7-legacy-login-restore"
  document_type   = "Command"
  document_format = "JSON"
  tags            = { Purpose = "T-11" }
  content = jsonencode({
    schemaVersion = "2.2"
    description   = "SEP-N7-H0 TEST: restore LOGIN on the three legacy login roles (the rollback of the N7 retirement), dry run in a rolled-back transaction or restore. Fixed role list, hash-checked SQL, no DROP, no secret change, no value printed."
    parameters = {
      action = { type = "String", description = "dry | restore", allowedPattern = "^(dry|restore)$", default = "dry" }
    }
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "n7Restore"
      inputs = { timeoutSeconds = "900", runCommand = split("\n", trimspace(local.n7_restore_script)) }
    }]
  })
}
