terraform {
  required_version = ">= 1.10.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }

  # Partial backend: bucket, key and region are passed at init time (bootstrap outputs):
  #   tofu init -backend-config="bucket=<state bucket>" -backend-config="key=staging/frankfurt/provider-sites/terraform.tfstate" -backend-config="region=eu-central-1"
  # State and plan encryption is configured in the encryption block below (KMS client-side; Q-616 Option A / Q-879); TF_ENCRYPTION must stay unset.
  backend "s3" {
    encrypt      = true
    use_lockfile = true
  }

  # OpenTofu client-side state + plan encryption (KMS), Q-616 Option A / Q-879.
  # The key comes from var.state_kms_key_id (alias, key id or key ARN; no identifier is committed here). The migration script
  # scripts/separation/q879-kms-state-migration.sh refuses to run with an empty value.
  #
  # MIGRATION SHAPE (this file today): the unencrypted fallback lets the existing plaintext state be read and rewritten once as
  # ciphertext by the script's `migrate` step (tofu apply -refresh-only). state.enforced stays absent while the fallback exists:
  # with enforced = true OpenTofu rejects the unencrypted method and cannot read the plaintext state. Plans are encrypted from now on.
  #
  # FINAL SHAPE (second reviewed commit, after the migration is verified): delete `method "unencrypted" "migrate" {}` and the
  # `fallback { ... }` block from `state`, and set `enforced = true` inside `state { ... }` (same shape as the kiorly-clinic stack).
  encryption {
    key_provider "aws_kms" "state" {
      kms_key_id = var.state_kms_key_id
      region     = var.state_kms_region
      key_spec   = "AES_256"
    }
    method "unencrypted" "migrate" {}
    method "aes_gcm" "default" {
      keys = key_provider.aws_kms.state
    }
    state {
      method = method.aes_gcm.default
      fallback {
        method = method.unencrypted.migrate
      }
    }
    plan {
      method   = method.aes_gcm.default
      enforced = true
    }
  }
}
