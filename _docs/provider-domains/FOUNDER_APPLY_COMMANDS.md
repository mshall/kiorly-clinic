# Founder apply commands (TEST only, run by the founder, never by an agent)

## Current state before the next apply (29 Dec 2026, Q-448, read-only validation)

MEASURED; full evidence in [`Q448_PROVIDER_SITE_INFRA_VALIDATION_2026-12-29.md`](Q448_PROVIDER_SITE_INFRA_VALIDATION_2026-12-29.md).

| Piece | State |
|---|---|
| Wildcard certificate `5a5444c7…` (`*.test.kiorly.com`), SNS topic and the 30/14/7 expiry alarms | **Already applied** (18 Dec 2026; state serial 1). The SNS topic has **no subscriptions** today — see "Certificate alarms" below. |
| S10 API edge `kiorly.sites` (`E4GM2GKS3SOMY`), `sites-origin` A/AAAA, 5xx alarm, CI invalidation list, report-only CSP | **Already applied** (25 Dec 2026; workspace state serial 83). |
| `platform-sites` image | Released on TEST with the route off; `PLATFORM_SITES_TAG=3cb372dc-sites` in the host `release.env`. That tag has expired from `kx-test/platform`; the protected copy is in `kx-test/release` (see "Rollback"). |
| Shared multi-tenant distribution, KVS, function, policies, connection group, wildcard tenant, wildcard DNS | **Not applied**: plan is **11 add, 0 change, 0 destroy** (§ Plan). |
| `/kx/test/sites` secret, `KX_SITES_ROUTE=on`, `PROVIDER_SITES_ENABLED` | **Not created / off / off**. |

## Prerequisites (all NEEDS_HUMAN)

- The existing TEST hosted zone for `test.kiorly.com` and its zone id (MEASURED 29 Dec: `Z09450272NB6O70TDDFKF`, NS delegation matches).
- The shared renderer origin host (`sites-origin.test.kiorly.com` in TEST; the S10 API edge is applied).
- An ingress signing key stored in Secrets Manager (at least 32 characters, no commas or whitespace), with the same value set as the first entry of `PROVIDER_SITE_INGRESS_SECRETS` on the origin. The origin's `/kx/test/sites` secret has **not** been created yet (D-AG step 3, about 0.4 USD/month fixed).
- The OpenTofu state bucket of the TEST account: `kx-tofu-state-<TEST-ACCOUNT-ID>-eu-central-1`.
- Use the TEST account and MFA session. Do not use these against production. Do not run on a laptop without the plan review below.

Run from the repository root, in one shell. Fill the value in angle brackets. **Do not** derive the state bucket from the Clinic stack's `backend.tf`: `kiorex-tofu-state-staging-euc1` does not hold this stack's state, and pointing at it produces a 16-add plan on an empty state (MEASURED 29 Dec). **Do not** set `TF_ENCRYPTION`: this stack's state is plaintext with SSE-S3 bucket encryption, and enforced client-side encryption fails to load it (`encountered unencrypted payload without unencrypted method configured`, MEASURED 29 Dec).

**State protection (Q-448 F9, decide before the edge apply).** The provider-sites state is plaintext JSON in an SSE-S3 bucket (public access blocked, versioning enabled), unlike the Clinic `kiorly-clinic` stack which enforces KMS client-side encryption. Once the KVS is applied, the ingress signing key is stored in that state. Migrating this stack to the encrypted backend (or explicitly accepting SSE-S3 with the bucket's access controls) is a founder/coordinator decision; this runbook does not set `TF_ENCRYPTION` because enforced encryption cannot read the current state. Follow-up row Q-616.

```bash
export AWS_PROFILE=aws-kiorly-profile
export STATE_BUCKET="kx-tofu-state-<TEST-ACCOUNT-ID>-eu-central-1"
unset TF_ENCRYPTION
export TF_VAR_origin_edge_secret="$(aws secretsmanager get-secret-value --region eu-central-1 --secret-id '<edge-secret-id>' --query SecretString --output text)"
export TF_VAR_origin_domain='sites-origin.test.kiorly.com'
export TF_VAR_wildcard_zone_id="$(aws route53 list-hosted-zones-by-name --dns-name test.kiorly.com --query "HostedZones[?Name=='test.kiorly.com.'].Id | [0]" --output text | sed 's|/hostedzone/||')"
echo "$STATE_BUCKET $TF_VAR_wildcard_zone_id"

cd infra/tofu/live/staging/frankfurt/provider-sites
tofu init -backend-config="bucket=$STATE_BUCKET" -backend-config="key=staging/frankfurt/provider-sites/terraform.tfstate" -backend-config="region=eu-central-1"
tofu state list | sort
```

`echo` must print two non-empty values, neither `None`; `tofu state list | sort` must show the 5 instances already applied (certificate, SNS topic, the three alarms). `tofu init` runs once here with the TEST state backend.

**Do not run `tofu plan` by hand in this section:** `tofu plan -out plan.tfplan` would leave a saved plan holding the signing key in the stack directory and is not the checked plan. After `tofu init`, go back to the repository root and run `bash scripts/separation/provider-edge-apply.sh` (rules and exact steps: `_docs/provider-domains/PROVIDER_EDGE_PLAN_CHECK_2026-12-30.md`). The script `cd`s to the stack itself, creates the only saved plan in a private temp dir, runs the checker, stops for the typed confirmation and applies **that checked file**.

### Expected plan (on the state above)

**11 to add, 0 to change, 0 to destroy**: `aws_acm_certificate_validation.wildcard` (wait only; the certificate is already ISSUED), `aws_cloudfront_key_value_store.ingress`, `aws_cloudfrontkeyvaluestore_key.ingress_secret`, `aws_cloudfront_function.host_header`, `aws_cloudfront_cache_policy.per_host`, `aws_cloudfront_origin_request_policy.ingress_signature`, `aws_cloudfront_origin_request_policy.journey`, `aws_cloudfront_multitenant_distribution.sites`, `aws_cloudfront_connection_group.sites`, `aws_cloudfront_distribution_tenant.wildcard`, `aws_route53_record.wildcard`.

Stop unless the plan the script creates is exactly those 11 adds and 0 change / 0 destroy (a hand-run `tofu plan` is not the checked plan and is not used) — in particular, a 16-add plan means the wrong state bucket (empty state) and an apply would try to create a second certificate, a duplicate SNS topic name and duplicate alarms. A change or destroy outside this list is also a stop; the old "first apply = 16 adds" text described an empty state and is no longer the current expectation.

Before applying, confirm the zone still has no wildcard record (the first command must print nothing; Route 53 returns the `*` of a wildcard record name octal-escaped as `\052`, and some tools show a literal `*`, so the query matches **both** `052.` and a name starting with `*`; an exact record such as `www` matches neither) and no other distribution claims it (nor must the second):

```bash
aws route53 list-resource-record-sets --hosted-zone-id "$TF_VAR_wildcard_zone_id" --query "ResourceRecordSets[?contains(Name, '052.') || starts_with(Name, '*')].Name" --output text
aws cloudfront list-distributions --query "DistributionList.Items[?Aliases.Items && contains(Aliases.Items, '*.test.kiorly.com')].Id" --output text
```

Reserved-name precondition: `www.test.kiorly.com` and `mail.test.kiorly.com` have no exact record today. Provider-services reserves those slugs and the snapshot server answers unknown hosts with the same empty 404, but the TLS contract section 6 check is not met for those two names. Either add exact records or record the acceptance before `create_wildcard_dns = true` is applied.

```bash
aws route53 list-resource-record-sets --hosted-zone-id "$TF_VAR_wildcard_zone_id" --query "ResourceRecordSets[?contains(Name, 'www.test.kiorly.com.') || contains(Name, 'mail.test.kiorly.com.')].Name" --output text
```

The TEST stack does not own the certificate validation CNAME (`create_validation_records = false`): it already exists for another certificate and ACM uses the same value (`_5fbd4a8a1abbe1ccbce7009a03a5ccb3.test.kiorly.com` → `_d7fb2a56c1c1f8f400d1553bacc01a27.wzccmgtwzk.acm-validations.aws.`, MEASURED as the new certificate's validation record, status SUCCESS). Do not delete it.

### Certificate alarms (unmonitored today)

The three expiry alarms publish to the stack-created topic `kiorly-provider-sites-test-cert-alerts`, which has **zero subscriptions**; the monitored TEST sink `kx-test-alerts-edge` has the `admin@kiorly.com` email subscription. This row does **not** switch the alarms. The follow-up is to pass `alarm_topic_arn = "arn:aws:sns:us-east-1:<TEST-ACCOUNT-ID>:kx-test-alerts-edge"` in the TEST `terraform.tfvars`; the measured plan for that change is 11 add, 3 change (alarm actions), 1 destroy (the empty topic). Because it adds a destroy, it needs a coordinator/founder decision before it is folded into an apply.

## Apply order

> **Edge apply: apply the saved plan that was checked, not fresh `-target` commands.** For the current state the one path is `bash scripts/separation/provider-edge-apply.sh` (founder-run script: plan -> `tofu show -json` -> `provider-edge-plan-check.mjs` -> read-only wildcard/distribution checks -> **STOP for a typed confirmation that names F9 and the records** (`RECORDED-F9-AND-CHECKS:<hash12>`) -> re-hash -> `tofu apply "$TMP/plan.tfplan"`). Rules and exact prerequisites: `_docs/provider-domains/PROVIDER_EDGE_PLAN_CHECK_2026-12-30.md`. **The `-target` steps below are FRESH-ACCOUNT ONLY** (labelled per command); on the current state they build a different plan from the checked one.

Plan addresses carry the module prefix and count index, e.g. `module.provider_site_edge.aws_cloudfront_cache_policy.per_host[0]` (not bare `<type>.<name>`).


**FRESH-ACCOUNT ONLY from here to the end of this section.** On the current state (5 instances already in state from 18 Dec) do NOT run these `-target` commands; use `bash scripts/separation/provider-edge-apply.sh` above. For a fresh account: each step is one command; read the plan between steps. The certificate (step 1) and the SNS topic + alarms (step 3) are already in state from 18 Dec — skip them on the current state. Step 2 (validation) is a wait only because the certificate is already ISSUED.

```bash
# Already applied 18 Dec 2026 — SKIP on the current state (fresh-account only)
tofu apply -target=module.provider_site_edge.aws_acm_certificate.wildcard
```

```bash
# fresh-account only
tofu apply -target=module.provider_site_edge.aws_acm_certificate_validation.wildcard
```

```bash
# Already applied 18 Dec 2026 — SKIP on the current state (fresh-account only)
tofu apply -target=module.provider_site_edge.aws_sns_topic.cert_alerts -target=module.provider_site_edge.aws_cloudwatch_metric_alarm.cert_expiry
```

**STOP — F9 (state protection), before step 4:** (on the current state the script enforces this record through the typed confirmation; the note applies to both paths) the 11-add apply writes the ingress signing key (`origin_edge_secret`) into the provider-sites OpenTofu state, which is plaintext JSON with SSE-S3 only (Q-448 F9; Q-616). Before running step 4, either migrate this stack to KMS-encrypted state or record the coordinator/founder acceptance of SSE-S3 state with its bucket access controls. Do not skip this line.

```bash
# fresh-account only
tofu apply -target=module.provider_site_edge.aws_cloudfront_key_value_store.ingress -target=module.provider_site_edge.aws_cloudfrontkeyvaluestore_key.ingress_secret -target=module.provider_site_edge.aws_cloudfront_function.host_header -target=module.provider_site_edge.aws_cloudfront_cache_policy.per_host -target=module.provider_site_edge.aws_cloudfront_origin_request_policy.ingress_signature -target=module.provider_site_edge.aws_cloudfront_origin_request_policy.journey -target=module.provider_site_edge.aws_cloudfront_multitenant_distribution.sites
```

```bash
# fresh-account only
tofu apply -target=module.provider_site_edge.aws_cloudfront_connection_group.sites -target=module.provider_site_edge.aws_cloudfront_distribution_tenant.wildcard
```

Last, the wildcard DNS record (`create_wildcard_dns = true` in the TEST `terraform.tfvars`). It is additive: every exact record in the zone keeps winning; only names that have no record start reaching this edge, which refuses hosts it does not know.

```bash
# fresh-account only
tofu apply -target=module.provider_site_edge.aws_route53_record.wildcard
tofu plan          # expected: no changes
```

The tenant and DNS make the edge reachable. Serving a page still needs a published snapshot and its store, and a journey call still needs its own route (below).

## Patient journey behaviour (B12) — origin route wired in code (Q-612); TEST stays route-off until the release and the gate

The distribution creates two extra uncached behaviours: `/api/v1/public/provider-sites/journey` (read only) and `.../journey/*` (also POST). They are in the 11-add plan and need nothing extra to create.

**Q-612 (D-AG) wires the journey route in the origin code; the running TEST host stays route-off until a release carries it and the founder gate is set.** With `KX_SITES_ROUTE=on`, Caddy's `@sites` sends `/api/v1/public/provider-sites/journey` and `.../journey/*` to `platform-provider:4020` (same signed edge headers and same visitor `X-Forwarded-For` hop as the snapshot path; `provider-services`' `ProviderSiteJourneyModule` verifies the signed host), and `platform-provider` reads the optional `/opt/kx/env/sites.env` (`PROVIDER_SITE_INGRESS_SECRETS`, the same rendered file `platform-sites` uses; absent = journey refuses every request, fail closed). `infra/tofu/deploy/scripts/test-sites-route.sh` covers the sub-route (route off → final 404; route on → `platform-provider:4020` with the visitor hop; sibling paths stay on the snapshot server; an API service id never reaches it). **Do not expect the checks below to pass on TEST until** all of: a release includes the Q-612 workspace change (`Caddyfile` + `platform-provider` `env_file`) and the provider image with `ProviderSiteJourneyModule`; the `sites` secret `/kx/test/sites` exists so both services read the ingress secret; `KX_SITES_ROUTE=on` is set (human gate); and a site + snapshot are published. Until then they answer the snapshot server's uniform empty 404, never `403 FEATURE_DISABLED` or 200.

```bash
tofu apply -target=module.provider_site_edge.aws_cloudfront_origin_request_policy.journey -target=module.provider_site_edge.aws_cloudfront_function.host_header -target=module.provider_site_edge.aws_cloudfront_multitenant_distribution.sites
```

That update's plan is expected to show 1 to add (the journey origin request policy), 2 to change (function, distribution), 0 to destroy; on the current not-applied edge it is part of the normal 11-add plan.

Checks once the journey route is live (after the Q-612 release, the `sites` secret, `KX_SITES_ROUTE=on` and a published site). Set `HOST` to a published test site:

```bash
HOST='<fixture>.test.kiorly.com'
J="https://$HOST/api/v1/public/provider-sites/journey"
curl -sS -i "$J"                                  # 200 with the products, or 403 FEATURE_DISABLED while the switch is off
curl -sS -i -X POST "$J/session"                  # same rule; never a CloudFront 403 "not configured to allow" page
curl -sS -o /dev/null -w '%{http_code}\n' -X DELETE "$J/session"   # 405
curl -sS -o /dev/null -w '%{http_code}\n' -X POST "https://$HOST/"  # 403 from CloudFront: every other path is read only
curl -sS -D - -o /dev/null "$J" | grep -i '^x-cache'               # never "Hit from cloudfront"
```

The origin must set `TRUSTED_PROXY_HOPS` for the proxies in front of it: the edge drops any client `X-Forwarded-For` and CloudFront writes the viewer address (Caddy `@sites` hands the visitor hop to `platform-sites` and, for the journey sub-route, to `platform-provider:4020`; both run with `TRUSTED_PROXY_HOPS=1`).

Signing key rotation: set the origin to `PROVIDER_SITE_INGRESS_SECRETS=<new>,<old>` first, then put `<new>` in Secrets Manager and apply `aws_cloudfrontkeyvaluestore_key.ingress_secret`, wait for the edge to propagate, then remove `<old>` from the origin.

External fixture hostnames (owned test domains only): add a key to `custom_tenants` after DNS control is proven, then `tofu apply -target='module.provider_site_edge.aws_cloudfront_distribution_tenant.custom["<key>"]'`.

## Rollback (nothing below is run by an agent)

1. **Instant**: `KX_SITES_ROUTE=off` on the caddy container in the TEST override and release (caddy recreate). Nothing is served; the snapshot server and the API edge stay.
2. **Provider edge (tenant hosts), if applied**: the live root `infra/tofu/live/staging/frankfurt/provider-sites` does **not** declare or pass `enable_edge` (the module defaults it to `true`), so setting `enable_edge = false` in `terraform.tfvars` is undeclared and changes nothing — do not use it. Roll back with targeted destroys, in order: `tofu destroy -target=module.provider_site_edge.aws_route53_record.wildcard` first (the wildcard DNS record), then the custom tenant distributions/records (`aws_cloudfront_distribution_tenant.custom`), then `aws_cloudfront_distribution_tenant.wildcard`, then the connection group and the multi-tenant distribution (`aws_cloudfront_connection_group.sites`, `aws_cloudfront_multitenant_distribution.sites`), then the KVS/key, function and cache/origin request policies; keep the certificate, validation and the 30/14/7 alarms last. Plan first: expect destroys for exactly those addresses, 0 add, 0 change to the certificate. A single `enable_edge = false` switch would first need `enable_edge` wired through the live root module in a separate reviewed change.
3. **S10 API edge**: remove `"kiorly.sites"` from `services` in `kiorly-workspace` `infra/tofu/envs/test/terraform.tfvars` and apply. MEASURED plan (read-only, 29 Dec): **0 add, 2 change, 4 destroy** — destroys the `kiorly.sites` distribution, its A and AAAA records and its 5xx alarm; updates the CI role invalidation list and report-only CSP back. DNS is destroyed before the distribution. This is the validated alternative to an unqualified targeted `tofu destroy`.
4. **Image**: to stop the service, pass an explicit empty override — `infra/tofu/deploy/scripts/deploy.sh test --tag platform-sites=` from a `kiorly-workspace` checkout. `deploy.sh` starts from the running `release.env` and only upserts `--tag` values, so omitting the tag carries the running `PLATFORM_SITES_TAG=3cb372dc-sites` forward (the deploy pin preflight added by workspace PR 652, now merged, refuses that carried pin when it is missing from its build repository, exit 67; the pin was restored from the protected copy on 30 Dec 2026); the empty value writes `PLATFORM_SITES_TAG=`, the host's `grep -q '^PLATFORM_SITES_TAG=.'` does not enable the `sites` profile, but `docker compose up --remove-orphans` does NOT remove the running container (a service behind an inactive profile is not an orphan); on the host run, from `/opt/kx/releases/current`, `sudo docker compose -p kx-test --env-file release.env --profile sites rm -sf platform-sites` after the empty-tag release (MEASURED locally: removes only that container; `-p kx-test` is required because the host's `kx-deploy.sh` sets `COMPOSE_PROJECT_NAME=kx-test`, while a manual shell would default to project `kx` and remove nothing), then verify with `docker ps -a --filter label=com.docker.compose.project=kx-test --filter label=com.docker.compose.service=platform-sites` (expect no rows). Keep `KX_SITES_ROUTE=off` + caddy recreate as the instant off switch. To roll back to an older image, first restore the build tag from the protected copy (only needed when the preflight reports the pin missing or moved): `infra/tofu/deploy/scripts/ecr-protect.sh restore --manifest <previous>` — `<previous>` is a downloaded local manifest JSON file (e.g. `aws s3 cp s3://<deploy-bucket>/releases/manifests/test/<previous-release-id>.json /tmp/kx-release-manifest.json`), and `restore` needs `docker buildx` and an ECR login — then `deploy.sh test --rollback` (see `infra/tofu/docs/IMAGE_RETENTION_ROLLBACK.md`). `PLATFORM_SITES_TAG=3cb372dc-sites` is no longer in `kx-test/platform` (ImageNotFoundException; the newest-15 retention expired the tag); the protected copy is `kx-test/release@sha256:80631e8e1438…` (`deployed-platform-sites` / `candidate-platform-sites`). On the current host the container still runs from the cached image; a fresh host would fail to pull the pinned tag.
5. **Secret**: delete `/kx/test/sites` if it was created (without it both the snapshot server and a future journey route fail closed with 421).
6. **Flag**: `PROVIDER_SITES_ENABLED` stays off; it is human-only and not touched by this runbook.

No data is involved.

Evidence to record after each step: label DEPLOYED_TEST only after the apply output; VERIFIED_TEST only after `curl -I https://<fixture>.test.kiorly.com` shows the right certificate chain and tenant content (not possible before the tenant edge is applied, the secret exists and a snapshot is published).
