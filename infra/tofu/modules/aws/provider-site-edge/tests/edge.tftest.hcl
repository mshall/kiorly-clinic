mock_provider "aws" {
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
  origin_edge_secret = "fixture-secret"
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
