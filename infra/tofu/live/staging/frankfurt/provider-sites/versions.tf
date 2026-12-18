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
  # State and plan encryption is supplied through the TF_ENCRYPTION environment variable (same KMS key as the other stacks).
  backend "s3" {
    encrypt      = true
    use_lockfile = true
  }
}
