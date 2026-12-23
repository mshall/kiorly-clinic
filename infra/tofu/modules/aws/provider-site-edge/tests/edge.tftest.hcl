mock_provider "aws" {
  mock_resource "aws_cloudfront_connection_group" {
    defaults = {
      id               = "cg_fixture"
      routing_endpoint = "routing.fixture.cloudfront.net"
    }
  }
  mock_resource "aws_cloudfront_origin_request_policy" {
    defaults = {
      id = "origin-request-policy-fixture"
    }
  }
  mock_resource "aws_cloudfront_key_value_store" {
    defaults = {
      arn = "arn:aws:cloudfront::123456789012:key-value-store/11111111-2222-3333-4444-555555555555"
    }
  }
  mock_resource "aws_cloudfront_function" {
    defaults = {
      arn = "arn:aws:cloudfront::123456789012:function/fixture"
    }
  }
  mock_resource "aws_acm_certificate" {
    defaults = {
      arn = "arn:aws:acm:us-east-1:123456789012:certificate/00000000-0000-0000-0000-000000000000"
    }
  }
}
mock_provider "aws" {
  alias = "us_east_1"
  mock_resource "aws_acm_certificate" {
    defaults = {
      arn = "arn:aws:acm:us-east-1:123456789012:certificate/00000000-0000-0000-0000-000000000000"
    }
  }
}

variables {
  name               = "kiorly-provider-sites-test"
  wildcard_zone_name = "test.kiorly.com"
  wildcard_zone_id   = "Z0000000TEST"
  origin_domain      = "renderer.test.example"
  origin_edge_secret = "fixture-ingress-secret-0123456789abcdef"
  alarm_topic_arn    = "arn:aws:sns:us-east-1:123456789012:fixture"
}

run "alarms_default_30_14_7" {
  command = plan
  assert {
    condition     = length(aws_cloudwatch_metric_alarm.cert_expiry) == 3
    error_message = "Expected 30/14/7 day alarms."
  }
}

run "refuses_non_test_zone" {
  command = plan
  variables {
    wildcard_zone_name = "kiorly.com"
  }
  expect_failures = [var.wildcard_zone_name]
}

run "refuses_wildcard_external_tenant" {
  command = plan
  variables {
    custom_tenants = { bad = { domains = ["*.dr-ahmed.example"] } }
  }
  expect_failures = [var.custom_tenants]
}

run "wildcard_dns_off_by_default" {
  command = plan
  assert {
    condition     = length(aws_route53_record.wildcard) == 0
    error_message = "Wildcard DNS must be opt-in."
  }
}

run "edge_signs_the_ingress_contract" {
  command = apply
  assert {
    condition     = alltrue([for h in ["x-kiorly-edge-host", "x-kiorly-edge-id", "x-kiorly-edge-ts", "x-kiorly-edge-sig"] : strcontains(aws_cloudfront_function.host_header[0].code, "headers['${h}']")])
    error_message = "The edge function must set all four signed ingress headers."
  }
  assert {
    condition     = strcontains(aws_cloudfront_function.host_header[0].code, "cf.kvs('11111111-2222-3333-4444-555555555555')")
    error_message = "The function must read the signing key from the associated KeyValueStore."
  }
  assert {
    condition     = !strcontains(nonsensitive(aws_cloudfront_function.host_header[0].code), var.origin_edge_secret)
    error_message = "The signing key must not be embedded in the function code."
  }
  assert {
    condition     = alltrue([for o in aws_cloudfront_multitenant_distribution.sites[0].origin : length(o.custom_header) == 0])
    error_message = "The signing key must not be sent to the origin as a static header."
  }
  assert {
    condition     = toset(aws_cloudfront_cache_policy.per_host[0].parameters_in_cache_key_and_forwarded_to_origin[0].headers_config[0].headers[0].items) == toset(["x-kiorly-edge-host", "accept-language"])
    error_message = "Cache key is the signed host and language; timestamp and signature must stay out of it."
  }
  assert {
    condition     = toset(aws_cloudfront_origin_request_policy.ingress_signature[0].headers_config[0].headers[0].items) == toset(["x-kiorly-edge-id", "x-kiorly-edge-ts", "x-kiorly-edge-sig"])
    error_message = "The origin must receive the signature headers."
  }
}

run "refuses_short_or_listed_secret" {
  command = plan
  variables {
    origin_edge_secret = "short,secret"
  }
  expect_failures = [var.origin_edge_secret]
}

run "only_the_journey_path_takes_writes" {
  command = apply
  assert {
    condition     = toset(aws_cloudfront_multitenant_distribution.sites[0].default_cache_behavior[0].allowed_methods[0].items) == toset(["GET", "HEAD", "OPTIONS"])
    error_message = "Every other path stays read-only."
  }
  assert {
    condition     = [for b in aws_cloudfront_multitenant_distribution.sites[0].cache_behavior : b.path_pattern] == ["/api/v1/public/provider-sites/journey", "/api/v1/public/provider-sites/journey/*"]
    error_message = "Extra behaviours cover the journey path and nothing else."
  }
  assert {
    condition     = [for b in aws_cloudfront_multitenant_distribution.sites[0].cache_behavior : contains(b.allowed_methods[0].items, "POST")] == [false, true]
    error_message = "POST only below the journey path."
  }
  assert {
    condition = alltrue([for b in aws_cloudfront_multitenant_distribution.sites[0].cache_behavior :
      b.cache_policy_id == data.aws_cloudfront_cache_policy.disabled.id && b.viewer_protocol_policy == "https-only" && b.realtime_log_config_arn == null &&
      one(b.function_association).event_type == "viewer-request" && one(b.function_association).function_arn == aws_cloudfront_function.host_header[0].arn
    ])
    error_message = "Journey behaviours are uncached, HTTPS only, unlogged and signed by the same edge function."
  }
  assert {
    condition     = data.aws_cloudfront_cache_policy.disabled.name == "Managed-CachingDisabled"
    error_message = "The journey uses the managed no-cache policy."
  }
  assert {
    condition = toset(aws_cloudfront_origin_request_policy.journey[0].headers_config[0].headers[0].items) == toset([
      "x-kiorly-edge-host", "x-kiorly-edge-id", "x-kiorly-edge-ts", "x-kiorly-edge-sig", "x-kiorly-guest-session", "idempotency-key", "content-type",
    ])
    error_message = "The origin receives the signed headers and the three journey headers, nothing else."
  }
  assert {
    condition     = aws_cloudfront_origin_request_policy.journey[0].cookies_config[0].cookie_behavior == "none" && aws_cloudfront_origin_request_policy.journey[0].query_strings_config[0].query_string_behavior == "none"
    error_message = "No cookies and no query strings on the journey."
  }
}

run "tenant_is_servable_when_the_validation_record_is_owned_elsewhere" {
  command = apply
  variables {
    create_validation_records = false
    create_wildcard_dns       = true
  }
  assert {
    condition     = length(aws_route53_record.wildcard_validation) == 0
    error_message = "The existing validation record must not be taken over."
  }
  assert {
    condition     = length(aws_cloudfront_distribution_tenant.wildcard) == 1 && length(aws_acm_certificate_validation.wildcard) == 1
    error_message = "The wildcard tenant and the wait for its certificate do not depend on owning the record."
  }
  assert {
    condition     = aws_cloudfront_distribution_tenant.wildcard[0].connection_group_id == aws_cloudfront_connection_group.sites[0].id
    error_message = "The tenant belongs to this stack's connection group."
  }
  assert {
    condition     = toset(aws_route53_record.wildcard[0].records) == toset([aws_cloudfront_connection_group.sites[0].routing_endpoint])
    error_message = "DNS points at the connection group routing endpoint."
  }
  assert {
    condition     = aws_route53_record.wildcard[0].name == "*.test.kiorly.com" && aws_route53_record.wildcard[0].allow_overwrite != true
    error_message = "Only the TEST wildcard, and never over an existing record."
  }
}
