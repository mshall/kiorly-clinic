# Founder apply commands (TEST only, run by the founder, never by an agent)

Prerequisites (all NEEDS_HUMAN): the existing TEST hosted zone for `test.kiorly.com` and its zone id; the shared renderer origin host; an ingress signing key stored in Secrets Manager (at least 32 characters, no commas or whitespace), with the same value set as the first entry of `PROVIDER_SITE_INGRESS_SECRETS` on the origin; the state bucket and encryption setting from bootstrap. Use the TEST account and MFA session. Do not use these against production. Do not run on a laptop without the plan review below.

Run from the repository root, in one shell. The state bucket and KMS key are read from the Clinic stack's `backend.tf`, so they match the other stacks. Fill the two values in angle brackets.

```bash
export AWS_PROFILE=aws-kiorly-profile
CLINIC_BACKEND="$PWD/infra/tofu/live/staging/frankfurt/kiorly-clinic/backend.tf"
STATE_BUCKET="$(sed -n 's/^ *bucket *= *"\([^"]*\)".*/\1/p' "$CLINIC_BACKEND")"
STATE_KEY_ALIAS="$(sed -n 's/^ *kms_key_id *= *"\([^"]*\)".*/\1/p' "$CLINIC_BACKEND")"
export TF_ENCRYPTION="$(cat <<HCL
key_provider "aws_kms" "state" {
  kms_key_id = "$STATE_KEY_ALIAS"
  region     = "eu-central-1"
  key_spec   = "AES_256"
}
method "aes_gcm" "default" {
  keys = key_provider.aws_kms.state
}
state {
  method   = method.aes_gcm.default
  enforced = true
}
plan {
  method   = method.aes_gcm.default
  enforced = true
}
HCL
)"
export TF_VAR_origin_edge_secret="$(aws secretsmanager get-secret-value --region eu-central-1 --secret-id '<edge-secret-id>' --query SecretString --output text)"
export TF_VAR_origin_domain='<renderer origin host>'
export TF_VAR_wildcard_zone_id="$(aws route53 list-hosted-zones-by-name --dns-name test.kiorly.com --query "HostedZones[?Name=='test.kiorly.com.'].Id | [0]" --output text | sed 's|/hostedzone/||')"
echo "$STATE_BUCKET $STATE_KEY_ALIAS $TF_VAR_wildcard_zone_id"   # all three must be non-empty and not "None"

cd infra/tofu/live/staging/frankfurt/provider-sites
tofu init -backend-config="bucket=$STATE_BUCKET" -backend-config="key=staging/frankfurt/provider-sites/terraform.tfstate" -backend-config="region=eu-central-1"
tofu plan -out plan.tfplan
```

On a first apply the plan is expected to show 12 to add, 0 to change, 0 to destroy.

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
tofu apply -target=module.provider_site_edge.aws_cloudfront_key_value_store.ingress -target=module.provider_site_edge.aws_cloudfrontkeyvaluestore_key.ingress_secret -target=module.provider_site_edge.aws_cloudfront_function.host_header -target=module.provider_site_edge.aws_cloudfront_cache_policy.per_host -target=module.provider_site_edge.aws_cloudfront_origin_request_policy.ingress_signature -target=module.provider_site_edge.aws_cloudfront_origin_request_policy.journey -target=module.provider_site_edge.aws_cloudfront_multitenant_distribution.sites
```

```bash
tofu apply -target=module.provider_site_edge.aws_cloudfront_distribution_tenant.wildcard
```

Known gap (not fixed): the wildcard tenant above has `count = enable_edge && create_validation_records`, and the TEST `terraform.tfvars` sets `create_validation_records = false`, so in TEST that command creates nothing. The module owner must fix this before any TEST site can be served.

## Patient journey behaviour (B12)

The distribution has two extra uncached behaviours: `/api/v1/public/provider-sites/journey` (read only) and `.../journey/*` (also POST). On a first apply they are created by the distribution command above; there is nothing extra to run. If the edge was applied from an older revision (it did not exist in the TEST account on 23 Dec 2026), update it with this one command, after the exports and `tofu init` above:

```bash
tofu apply -target=module.provider_site_edge.aws_cloudfront_origin_request_policy.journey -target=module.provider_site_edge.aws_cloudfront_function.host_header -target=module.provider_site_edge.aws_cloudfront_multitenant_distribution.sites
```

The plan for it is expected to show 1 to add (the journey origin request policy), 2 to change (function, distribution), 0 to destroy. Stop if it shows anything else.

Check once a test hostname serves (blocked today by the known gap above). Set `HOST` to a published test site:

```bash
HOST='<fixture>.test.kiorly.com'
J="https://$HOST/api/v1/public/provider-sites/journey"
curl -sS -i "$J"                                  # 200 with the products, or 403 FEATURE_DISABLED while the switch is off
curl -sS -i -X POST "$J/session"                  # same rule; never a CloudFront 403 "not configured to allow" page
curl -sS -o /dev/null -w '%{http_code}\n' -X DELETE "$J/session"   # 405
curl -sS -o /dev/null -w '%{http_code}\n' -X POST "https://$HOST/"  # 403 from CloudFront: every other path is read only
curl -sS -D - -o /dev/null "$J" | grep -i '^x-cache'               # never "Hit from cloudfront"
```

The origin must set `TRUSTED_PROXY_HOPS` for the proxies in front of it: the edge drops any client `X-Forwarded-For` and CloudFront writes the viewer address.

Signing key rotation: set the origin to `PROVIDER_SITE_INGRESS_SECRETS=<new>,<old>` first, then put `<new>` in Secrets Manager and apply `aws_cloudfrontkeyvaluestore_key.ingress_secret`, wait for the edge to propagate, then remove `<old>` from the origin.

Then, only after the record inventory in TLS_EDGE_CONTRACT.md section 6 and the renderer rejecting reserved and unknown hosts:

```bash
tofu apply -var "create_wildcard_dns=true" -target=module.provider_site_edge.aws_route53_record.wildcard
```

External fixture hostnames (owned test domains only): add a key to `custom_tenants` after DNS control is proven, then `tofu apply -target='module.provider_site_edge.aws_cloudfront_distribution_tenant.custom["<key>"]'`.

Rollback: remove the wildcard record first (`tofu destroy -target=module.provider_site_edge.aws_route53_record.wildcard`), then tenants, then the distribution. Keep the certificate last.

Evidence to record after each step: label DEPLOYED_TEST only after the apply output; VERIFIED_TEST only after `curl -I https://<fixture>.test.kiorly.com` shows the right certificate chain and tenant content.
