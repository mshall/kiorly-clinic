# live/staging/frankfurt/media-purge: dedicated purge worker role, queue and job table for withdrawn media (reg-ps-b06-1). TEST only.
# Plan/validate only. Apply is a founder action through the reviewed plan/apply process; no agent applies. No production change, no SCP change.

provider "aws" {
  region              = "eu-central-1"
  allowed_account_ids = [var.aws_account_id]

  default_tags {
    tags = local.tags
  }
}

locals {
  tags = {
    Product    = "kiorly-media-purge"
    Env        = "test"
    Owner      = "platform-team"
    CostCenter = "kiorly-provider-sites"
    ManagedBy  = "opentofu"
  }
}

module "media_purge_worker" {
  source = "../../../../modules/aws/media-purge-worker"

  name                    = "kiorly-media-purge-test"
  environment             = "test"
  distribution_tenant_ids = var.distribution_tenant_ids
  alarm_topic_arn         = var.alarm_topic_arn
  enable_worker           = var.enable_worker
  worker_package_path     = var.worker_package_path
  tags                    = local.tags
}
