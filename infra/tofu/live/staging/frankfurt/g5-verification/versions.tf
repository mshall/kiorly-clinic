terraform {
  required_version = ">= 1.10.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }

  backend "s3" {
    bucket       = "kiorex-tofu-state-staging-euc1" # existing TEST state bucket (same as agent-roles and staging kiorly-clinic)
    key          = "staging/frankfurt/g5-verification/terraform.tfstate"
    region       = "eu-central-1"
    encrypt      = true
    use_lockfile = true # native S3 locking, no DynamoDB table
  }

  # Same client-side state + plan encryption as the other TEST stacks, through the neutral
  # alias alias/kx-tofu-state (additive alias on the existing state key, created before the
  # privileged sitting; see _docs/separation/Q880_G5_OPTION_Q_TOFU_ROOT_PROPOSAL_2026-12-31.md).
  encryption {
    key_provider "aws_kms" "state" {
      kms_key_id = "alias/kx-tofu-state"
      region     = "eu-central-1"
      key_spec   = "AES_256"
    }
    method "aes_gcm" "default" {
      keys = key_provider.aws_kms.state
    }
    state {
      method   = method.aes_gcm.default
      enforced = true
    }
    plan {
      method   = method.aes_gcm.default
      enforced = true
    }
  }
}
