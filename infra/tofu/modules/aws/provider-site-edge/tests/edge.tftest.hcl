mock_provider "aws" {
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
