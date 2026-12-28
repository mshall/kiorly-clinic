# CP-23 kernel B1 step 10 (class A, risk 3 infra; additive, 27 Dec 2026): TEST migrate of the platform's own database `kiorly_platform`, mirroring the `run` migrate actions of providersplit.tf (W547).
# ONE new fixed SSM document `kiorly-test-platform-split-migrate`, same shape (document type Command, JSON, tag Purpose = T-11). NO new role and NO policy change here: whether the existing T-11
# document-name prefix covers `kiorly-test-platform-split-*` is checked in the founder SSO window BEFORE any apply (the private role policy is not in this repository). Nothing is applied by
# merging this file: `tofu apply` is a founder SSO window action. Public-safe: no secret, no account id, no host id, no value ever printed. TEST only (the script refuses unless KX_ENV=test).
#   migrate  action=status|dry|apply. `status` is read only (ledger rows of kiorly_platform). `dry` and `apply` run the K3 migrate tool from a hash-checked migrate image against `kiorly_platform` ONLY,
#            connecting as the MIGRATOR role kiorly_platform_migrator (created by kiorly-test-platform-split-rolesplit, so run that first; the key kiorly_platform_migrator_password must exist).
#            `cleanup` removes the pulled image. Refuses while a deploy holds the host lock (exit 75), when less than 5 GiB is free, when the image tag form is wrong, when the sha256 of the
#            migrate script inside the image differs from the reviewed constant below (exit 6), or when the database or the password key is missing. No DROP, no write to `platform`.
# FAIL-CLOSED PIN: the migrate script path inside the image and its sha256 are UNVERIFIED (no kernel migrate image exists yet). Until a reviewer sets `pk_migrate_sha` to the reviewed sha256, it is the
# all-zero value, which no file can have, so dry and apply refuse with exit 6. The tag form `<8 hex>-platform-migrate` is a PROPOSAL.
# There is no free-text parameter: every input is an enumerated word or a regex-checked tag.

locals {
  # sha256 of scripts/platform-migrate.mjs inside the kernel migrate image (UNVERIFIED path). All zero = nothing can match = fail closed.
  pk_migrate_sha = "0000000000000000000000000000000000000000000000000000000000000000"

  pk_migrate_script = replace(file("${path.module}/platformsplit-migrate.sh"), "@@MIGRATE_SHA@@", local.pk_migrate_sha)
}

resource "aws_ssm_document" "platform_split_migrate" {
  name            = "kiorly-test-platform-split-migrate"
  document_type   = "Command"
  document_format = "JSON"
  tags            = { Purpose = "T-11" }
  content = jsonencode({
    schemaVersion = "2.2"
    description   = "CP-23 B1 TEST: status, dry run or apply of the kernel migrations against kiorly_platform only, as the migrator role, from a hash-checked migrate image. Fixed target, no URL printed, no DROP."
    parameters = {
      action = { type = "String", description = "status | dry | apply | cleanup", allowedPattern = "^(status|dry|apply|cleanup)$", default = "status" }
      tag    = { type = "String", description = "image tag <8 hex>-platform-migrate in the TEST platform repository (ignored by status)", allowedPattern = "^([0-9a-f]{8}-platform-migrate)?$", default = "" }
    }
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "migrate"
      inputs = { timeoutSeconds = "1800", runCommand = split("\n", trimspace(local.pk_migrate_script)) }
    }]
  })
}
