# Contract: provider_site_edge (docs/provider-domains/TLS_EDGE_CONTRACT.md).
# One shared multi-tenant CloudFront distribution (CloudFront SaaS Manager) in front of ONE site renderer.
# - Kiorly single-label names: one wildcard ACM certificate (*.<test zone>) bound to one wildcard tenant.
# - External customer hostnames: one distribution tenant per verified hostname set, never created on demand.
# Plan/validate only: nothing here is applied by an agent.

locals {
  wildcard_domain = "*.${var.wildcard_zone_name}"
  origin_id       = "site-renderer"
  # The only path that takes writes: the anonymous patient journey (docs/PROVIDER_SITE_JOURNEY_API.md in kiorly-provider-services).
  journey_path = "/api/v1/public/provider-sites/journey"
  # POST needs CloudFront's full method set; the edge function answers 405 to PUT, PATCH and DELETE.
  read_methods = ["GET", "HEAD", "OPTIONS"]
  all_methods  = ["GET", "HEAD", "OPTIONS", "PUT", "PATCH", "POST", "DELETE"]
  journey_behaviors = var.enable_edge ? [
    { path_pattern = local.journey_path, methods = local.read_methods },
    { path_pattern = "${local.journey_path}/*", methods = local.all_methods },
  ] : []
  # KeyValueStore key holding the ingress signing secret.
  ingress_secret_key = "ingress-secret"
  alarm_topic_arn    = var.alarm_topic_arn != null ? var.alarm_topic_arn : aws_sns_topic.cert_alerts[0].arn
}

# ---- Wildcard certificate (ACM, us-east-1, DNS validated, auto-renews while validation CNAME exists) ---------
resource "aws_acm_certificate" "wildcard" {
  provider          = aws.us_east_1
  domain_name       = local.wildcard_domain
  validation_method = "DNS"

  options {
    certificate_transparency_logging_preference = "ENABLED"
  }

  lifecycle {
    create_before_destroy = true # keep a valid certificate during rotation
  }

  tags = merge(var.tags, { Name = "${var.name}-wildcard" })
}

resource "aws_route53_record" "wildcard_validation" {
  for_each = var.create_validation_records ? {
    for o in aws_acm_certificate.wildcard.domain_validation_options : o.domain_name => o
  } : {}

  zone_id         = var.wildcard_zone_id
  name            = each.value.resource_record_name
  type            = each.value.resource_record_type
  records         = [each.value.resource_record_value]
  ttl             = 300
  allow_overwrite = false
}

# Always waits for issuance. create_validation_records = false only means another owner already publishes the CNAME
# (ACM uses one name and value per domain and account), not that there is no certificate to serve.
resource "aws_acm_certificate_validation" "wildcard" {
  count                   = 1
  provider                = aws.us_east_1
  certificate_arn         = aws_acm_certificate.wildcard.arn
  validation_record_fqdns = var.create_validation_records ? [for r in aws_route53_record.wildcard_validation : r.fqdn] : null
}

# ---- Expiry alarms (30/14/7 by default) ------------------------------------------------------------------------
# Encryption needs a CMK with publisher key policy: tracked follow-up (AWS-managed SNS key blocks CloudWatch/EventBridge publishers).
# trivy:ignore:AVD-AWS-0095
resource "aws_sns_topic" "cert_alerts" {
  count    = var.alarm_topic_arn == null ? 1 : 0
  provider = aws.us_east_1
  name     = "${var.name}-cert-alerts"
  tags     = var.tags
}

resource "aws_cloudwatch_metric_alarm" "cert_expiry" {
  for_each = toset([for d in var.cert_expiry_thresholds_days : tostring(d)])

  provider            = aws.us_east_1
  alarm_name          = "${var.name}-wildcard-cert-expires-in-${each.key}d"
  alarm_description   = "ACM wildcard certificate has fewer than ${each.key} days left; renewal did not complete."
  namespace           = "AWS/CertificateManager"
  metric_name         = "DaysToExpiry"
  statistic           = "Minimum"
  period              = 86400
  evaluation_periods  = 1
  comparison_operator = "LessThanThreshold"
  threshold           = tonumber(each.key)
  treat_missing_data  = "breaching" # no metric = certificate missing = page
  dimensions          = { CertificateArn = aws_acm_certificate.wildcard.arn }
  alarm_actions       = [local.alarm_topic_arn]
  tags                = var.tags
}

# ---- Cache key and origin trust --------------------------------------------------------------------------------
# Trusted ingress contract v1: the edge copies the viewer Host to x-kiorly-edge-host and signs it (x-kiorly-edge-id,
# -ts, -sig) with HMAC-SHA256. The function runs on every viewer request and overwrites client-supplied values. The
# signed host is part of the cache key (one partition per host); id/ts/sig are forwarded to the origin by the origin
# request policy only, so they never fragment the cache. The signing key is read from a CloudFront KeyValueStore: it is
# not in the function code and never travels on the wire. The viewer Host itself is not forwarded.
resource "aws_cloudfront_key_value_store" "ingress" {
  count   = var.enable_edge ? 1 : 0
  name    = "${var.name}-ingress"
  comment = "Ingress signing key for the provider-site edge function."
}

resource "aws_cloudfrontkeyvaluestore_key" "ingress_secret" {
  count               = var.enable_edge ? 1 : 0
  key_value_store_arn = aws_cloudfront_key_value_store.ingress[0].arn
  key                 = local.ingress_secret_key
  value               = var.origin_edge_secret
}

resource "aws_cloudfront_function" "host_header" {
  count                        = var.enable_edge ? 1 : 0
  name                         = "${var.name}-host-header"
  runtime                      = "cloudfront-js-2.0"
  comment                      = "Sign the canonical viewer host (x-kiorly-edge-host/id/ts/sig)."
  publish                      = true
  key_value_store_associations = [aws_cloudfront_key_value_store.ingress[0].arn]
  code = templatefile("${path.module}/host-header.js.tftpl", {
    # ARN is arn:aws:cloudfront::<account>:key-value-store/<id>
    kvs_id     = element(split("/", aws_cloudfront_key_value_store.ingress[0].arn), 1)
    secret_key = local.ingress_secret_key
    edge_id    = var.name
  })

  depends_on = [aws_cloudfrontkeyvaluestore_key.ingress_secret]
}

resource "aws_cloudfront_origin_request_policy" "ingress_signature" {
  count   = var.enable_edge ? 1 : 0
  name    = "${var.name}-ingress-signature"
  comment = "Forward the ingress signature headers to the origin (not part of the cache key)."

  headers_config {
    header_behavior = "whitelist"
    headers {
      items = ["x-kiorly-edge-id", "x-kiorly-edge-ts", "x-kiorly-edge-sig"]
    }
  }
  cookies_config {
    cookie_behavior = "none"
  }
  query_strings_config {
    query_string_behavior = "none" # the cache policy already forwards every query string
  }
}

resource "aws_cloudfront_cache_policy" "per_host" {
  count       = var.enable_edge ? 1 : 0
  name        = "${var.name}-per-host"
  comment     = "Cache partitioned by canonical host, path, query and locale."
  default_ttl = 60
  min_ttl     = 0
  max_ttl     = 300

  parameters_in_cache_key_and_forwarded_to_origin {
    enable_accept_encoding_gzip   = true
    enable_accept_encoding_brotli = true

    headers_config {
      header_behavior = "whitelist"
      headers {
        items = ["x-kiorly-edge-host", "accept-language"]
      }
    }
    cookies_config {
      cookie_behavior = "none" # public pages carry no session; cookies never reach the cache key
    }
    query_strings_config {
      query_string_behavior = "all"
    }
  }
}

# ---- Patient journey (uncached) -------------------------------------------------------------------------------
# Nothing is cached, so nothing can be in a cache key: every header the journey needs, the signed host included, is
# forwarded by this origin request policy. No other viewer header, no cookie and no query string is passed on.
data "aws_cloudfront_cache_policy" "disabled" {
  name = "Managed-CachingDisabled" # also keeps CloudFront from holding 404 and 5xx answers
}

resource "aws_cloudfront_origin_request_policy" "journey" {
  count   = var.enable_edge ? 1 : 0
  name    = "${var.name}-journey"
  comment = "Signed ingress headers plus the patient journey request headers. No cookies, no query strings."

  headers_config {
    header_behavior = "whitelist"
    headers {
      items = [
        "x-kiorly-edge-host", "x-kiorly-edge-id", "x-kiorly-edge-ts", "x-kiorly-edge-sig",
        "x-kiorly-guest-session", "idempotency-key", "content-type",
      ]
    }
  }
  cookies_config {
    cookie_behavior = "none"
  }
  query_strings_config {
    query_string_behavior = "none" # the journey API takes none
  }
}

data "aws_cloudfront_response_headers_policy" "security" {
  name = "Managed-SecurityHeadersPolicy"
}

# ---- Shared multi-tenant distribution (SaaS Manager) -----------------------------------------------------------
resource "aws_cloudfront_multitenant_distribution" "sites" {
  count   = var.enable_edge ? 1 : 0
  comment = "${var.name} shared provider-site edge"
  enabled = true
  # HTTP/2 + HTTP/3, TLS only: there is no HTTP fallback and no on-demand issuance for arbitrary hosts.
  http_version = "http2and3"
  web_acl_id   = var.web_acl_arn

  origin {
    id          = local.origin_id
    domain_name = var.origin_domain
    custom_origin_config {
      http_port              = 80
      https_port             = 443
      origin_protocol_policy = "https-only"
      origin_ssl_protocols   = ["TLSv1.2"]
    }
  }

  default_cache_behavior {
    target_origin_id           = local.origin_id
    viewer_protocol_policy     = "https-only"
    compress                   = true
    cache_policy_id            = aws_cloudfront_cache_policy.per_host[0].id
    origin_request_policy_id   = aws_cloudfront_origin_request_policy.ingress_signature[0].id
    response_headers_policy_id = data.aws_cloudfront_response_headers_policy.security.id

    allowed_methods {
      items          = ["GET", "HEAD", "OPTIONS"]
      cached_methods = ["GET", "HEAD"]
    }

    function_association {
      event_type   = "viewer-request"
      function_arn = aws_cloudfront_function.host_header[0].arn
    }
  }

  dynamic "cache_behavior" {
    for_each = local.journey_behaviors
    content {
      path_pattern               = cache_behavior.value.path_pattern
      target_origin_id           = local.origin_id
      viewer_protocol_policy     = "https-only"
      compress                   = false
      cache_policy_id            = data.aws_cloudfront_cache_policy.disabled.id
      origin_request_policy_id   = aws_cloudfront_origin_request_policy.journey[0].id
      response_headers_policy_id = data.aws_cloudfront_response_headers_policy.security.id

      allowed_methods {
        items          = cache_behavior.value.methods
        cached_methods = ["GET", "HEAD"]
      }

      function_association {
        event_type   = "viewer-request"
        function_arn = aws_cloudfront_function.host_header[0].arn
      }
    }
  }

  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }

  # Each tenant brings its own certificate (wildcard ACM or CloudFront-managed); the shared distribution has none.
  viewer_certificate {
    cloudfront_default_certificate = true
  }

  # Routing metadata only: stable site id, never clinical data.
  tenant_config {
    parameter_definition {
      name = "site_id"
      definition {
        string_schema {
          required = false
          comment  = "Stable immutable site id (routing metadata only)"
        }
      }
    }
  }

  tags = var.tags
}

# A multi-tenant distribution has no address of its own: DNS points at the routing endpoint of the tenants' connection group.
resource "aws_cloudfront_connection_group" "sites" {
  count   = var.enable_edge ? 1 : 0
  name    = "${var.name}-connections"
  enabled = true
  tags    = var.tags
}

# Wildcard tenant: *.<test zone> with the ACM wildcard certificate.
resource "aws_cloudfront_distribution_tenant" "wildcard" {
  count               = var.enable_edge ? 1 : 0
  name                = "${var.name}-wildcard"
  distribution_id     = aws_cloudfront_multitenant_distribution.sites[0].id
  connection_group_id = aws_cloudfront_connection_group.sites[0].id
  enabled             = true

  domain {
    domain = local.wildcard_domain
  }

  customizations {
    certificate {
      arn = aws_acm_certificate_validation.wildcard[0].certificate_arn
    }
  }

  tags = var.tags
}

# External hostnames: one tenant per verified set. Created only when a key is added after DNS control proof.
resource "aws_cloudfront_distribution_tenant" "custom" {
  for_each            = var.enable_edge ? var.custom_tenants : {}
  name                = "${var.name}-${each.key}"
  distribution_id     = aws_cloudfront_multitenant_distribution.sites[0].id
  connection_group_id = aws_cloudfront_connection_group.sites[0].id
  enabled             = true

  dynamic "domain" {
    for_each = toset(each.value.domains)
    content {
      domain = domain.value
    }
  }

  dynamic "customizations" {
    for_each = each.value.certificate_arn == null ? [] : [each.value.certificate_arn]
    content {
      certificate {
        arn = customizations.value
      }
    }
  }

  dynamic "managed_certificate_request" {
    for_each = each.value.certificate_arn == null ? [each.value.domains[0]] : []
    content {
      primary_domain_name                         = managed_certificate_request.value
      certificate_transparency_logging_preference = "enabled"
    }
  }

  tags = var.tags
}

# Optional wildcard DNS (module default OFF). Additive: an exact record in the zone always wins over the wildcard, and an
# existing wildcard record is never overwritten.
resource "aws_route53_record" "wildcard" {
  count   = var.enable_edge && var.create_wildcard_dns ? 1 : 0
  zone_id = var.wildcard_zone_id
  name    = local.wildcard_domain
  type    = "CNAME"
  ttl     = 300
  records = [aws_cloudfront_connection_group.sites[0].routing_endpoint]

  depends_on = [aws_cloudfront_distribution_tenant.wildcard]
}
