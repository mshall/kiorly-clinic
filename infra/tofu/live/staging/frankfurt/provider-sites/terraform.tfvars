# TEST only. No secrets here: origin_edge_secret comes from TF_VAR_origin_edge_secret.
aws_account_id     = "990597228737" # TEST account (kx-test)
wildcard_zone_name = "test.kiorly.com"
# wildcard_zone_id = "NEEDS_HUMAN: Route 53 zone id of test.kiorly.com (pass with -var)"
# origin_domain    = "NEEDS_HUMAN: shared renderer origin host (pass with -var)"
create_wildcard_dns       = true # records checked 24 Dec 2026: no wildcard, every platform name has an exact record
custom_tenants            = {}
create_validation_records = false # the validation CNAME for *.test.kiorly.com already exists (another stack's certificate)
# Q-613 prepared re-point: certificate-expiry alarms publish to the monitored TEST sink (not the empty stack topic).
# This is a separate reviewed change (the recorded plan has a destroy) and must not be folded into the 11-create plan.
alarm_topic_arn    = "arn:aws:sns:us-east-1:990597228737:kx-test-alerts-edge"
