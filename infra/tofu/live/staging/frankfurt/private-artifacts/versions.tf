terraform {
  required_version = ">= 1.10.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }

  # Partial backend, same as provider-sites. Passed at init time (bootstrap outputs):
  #   tofu init -backend-config="bucket=<state bucket>" -backend-config="key=staging/frankfurt/private-artifacts/terraform.tfstate" -backend-config="region=eu-central-1"
  # State and plan encryption comes from TF_ENCRYPTION (same KMS key as the other stacks).
  backend "s3" {
    encrypt      = true
    use_lockfile = true
  }
}
