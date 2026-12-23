# Founder apply commands (TEST only, run by the founder, never by an agent)

Prerequisites (all NEEDS_HUMAN): the existing TEST hosted zone for `test.kiorly.com` and its zone id; the shared renderer origin host; an ingress signing key stored in Secrets Manager (at least 32 characters, no commas or whitespace), with the same value set as the first entry of `PROVIDER_SITE_INGRESS_SECRETS` on the origin; the state bucket and encryption setting from bootstrap. Use the TEST account and MFA session. Do not use these against production. Do not run on a laptop without the plan review below.

```bash
cd infra/tofu/live/staging/frankfurt/provider-sites
export TF_VAR_origin_edge_secret="$(aws secretsmanager get-secret-value --secret-id <edge-secret-id> --query SecretString --output text)"
tofu init -backend-config="bucket=<state bucket from bootstrap outputs>" -backend-config="key=staging/frankfurt/provider-sites/terraform.tfstate" -backend-config="region=eu-central-1"
tofu plan -out plan.tfplan -var "wildcard_zone_id=<TEST zone id>" -var "origin_domain=<renderer origin host>"
```

State and plan encryption: export `TF_ENCRYPTION` with the same KMS key block the other stacks use (see infra/tofu/README.md).

Apply in this order (each is one command; read the plan between steps):

```bash
tofu apply -target=module.provider_site_edge.aws_acm_certificate.wildcard
```

```bash
tofu apply -target=module.provider_site_edge.aws_route53_record.wildcard_validation -target=module.provider_site_edge.aws_acm_certificate_validation.wildcard
```

```bash
tofu apply -target=module.provider_site_edge.aws_sns_topic.cert_alerts -target=module.provider_site_edge.aws_cloudwatch_metric_alarm.cert_expiry
```

```bash
tofu apply -target=module.provider_site_edge.aws_cloudfront_key_value_store.ingress -target=module.provider_site_edge.aws_cloudfrontkeyvaluestore_key.ingress_secret -target=module.provider_site_edge.aws_cloudfront_function.host_header -target=module.provider_site_edge.aws_cloudfront_cache_policy.per_host -target=module.provider_site_edge.aws_cloudfront_origin_request_policy.ingress_signature -target=module.provider_site_edge.aws_cloudfront_multitenant_distribution.sites
```

```bash
tofu apply -target=module.provider_site_edge.aws_cloudfront_distribution_tenant.wildcard
```

Known gap (not fixed): the wildcard tenant above has `count = enable_edge && create_validation_records`, and the TEST `terraform.tfvars` sets `create_validation_records = false`, so in TEST that command creates nothing. The module owner must fix this before any TEST site can be served.

Signing key rotation: set the origin to `PROVIDER_SITE_INGRESS_SECRETS=<new>,<old>` first, then put `<new>` in Secrets Manager and apply `aws_cloudfrontkeyvaluestore_key.ingress_secret`, wait for the edge to propagate, then remove `<old>` from the origin.

Then, only after the record inventory in TLS_EDGE_CONTRACT.md section 6 and the renderer rejecting reserved and unknown hosts:

```bash
tofu apply -var "create_wildcard_dns=true" -target=module.provider_site_edge.aws_route53_record.wildcard
```

External fixture hostnames (owned test domains only): add a key to `custom_tenants` after DNS control is proven, then `tofu apply -target='module.provider_site_edge.aws_cloudfront_distribution_tenant.custom["<key>"]'`.

Rollback: remove the wildcard record first (`tofu destroy -target=module.provider_site_edge.aws_route53_record.wildcard`), then tenants, then the distribution. Keep the certificate last.

Evidence to record after each step: label DEPLOYED_TEST only after the apply output; VERIFIED_TEST only after `curl -I https://<fixture>.test.kiorly.com` shows the right certificate chain and tenant content.
