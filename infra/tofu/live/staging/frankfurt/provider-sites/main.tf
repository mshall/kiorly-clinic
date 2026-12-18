# live/staging/frankfurt/provider-sites: shared TEST edge for provider websites and custom domains (V5 section 05).
# Plan/validate only. Apply is a founder action (docs/provider-domains/FOUNDER_APPLY_COMMANDS.md).

provider "aws" {
  region              = "eu-central-1"
  allowed_account_ids = [var.aws_account_id]

  default_tags {
    tags = local.tags
  }
}

# CloudFront certificates and SaaS Manager resources live in us-east-1.
provider "aws" {
  alias               = "us_east_1"
  region              = "us-east-1"
  allowed_account_ids = [var.aws_account_id]

  default_tags {
    tags = local.tags
  }
}

locals {
  tags = {
    Product    = "kiorly-provider-sites"
    Env        = "test"
    Owner      = "platform-team"
    CostCenter = "kiorly-provider-sites"
    ManagedBy  = "opentofu"
  }
}

module "provider_site_edge" {
  source = "../../../../modules/aws/provider-site-edge"

  providers = {
    aws           = aws
    aws.us_east_1 = aws.us_east_1
  }

  name                      = "kiorly-provider-sites-test"
  wildcard_zone_name        = var.wildcard_zone_name
  wildcard_zone_id          = var.wildcard_zone_id
  origin_domain             = var.origin_domain
  origin_edge_secret        = var.origin_edge_secret
  create_wildcard_dns       = var.create_wildcard_dns
  create_validation_records = var.create_validation_records
  custom_tenants            = var.custom_tenants
  alarm_topic_arn           = var.alarm_topic_arn
  tags                      = local.tags
}
