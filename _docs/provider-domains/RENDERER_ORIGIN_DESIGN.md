# Provider-site renderer origin (TEST): design, not applied

Status: **DESIGN ONLY**. Nothing here is applied, deployed or enabled. Read from code on 24 Dec 2026 (**CODE-READ**); behaviour on AWS is **UNVERIFIED**.
Switches (`PROVIDER_SITES_ENABLED` on the renderer and on provider-services, `KX_SITES_ROUTE` in Caddy) stay **off**.

## 1. The gap

| Side | Today |
|---|---|
| Edge (`infra/tofu/modules/aws/provider-site-edge`) | connects to `origin_domain` over HTTPS only (TLS 1.2); sends the four signed `x-kiorly-edge-*` headers; sends no origin secret and no `X-Kx-Service` |
| TEST host (`mshall/kiorly-workspace` compose and Caddy) | plain HTTP on port 80, admitted only from the CloudFront origin-facing prefix list; needs `X-Origin-Secret`; routes on `X-Kx-Service` |

## 2. Options

| Option | What changes | Verdict |
|---|---|---|
| **A. One more API-edge distribution in front of the host** | the existing `cdn_api_edge` module gets one host; it speaks HTTPS to the provider edge and adds the origin secret and service header | **Recommended**: no TLS on the host, no security group change, no new secret, no change to the provider edge module |
| B. TLS on the host | Caddy on 443 with a public certificate, a new security group rule, the origin secret copied into the provider edge state | More moving parts, and a second holder of the origin secret |
| C. CloudFront VPC origin | private origin, network change | Larger change; support with multi-tenant distributions is UNVERIFIED |

Request path under A:

```
visitor -HTTPS-> provider edge (signs the host) -HTTPS-> API edge "kiorly.sites" (adds X-Origin-Secret, X-Kx-Service)
        -HTTP-> Caddy -> platform-sites:4310 (renderer) -> platform-provider:4020
```

## 3. Exact changes under A

### 3.1 `mshall/kiorly-workspace`

1. `_docs/registry/service-url-registry.yaml`, new service (the label `sites-origin` is already a reserved provider slug, so no provider can claim it):

```yaml
  - id: kiorly.sites
    domain: kiorly
    label: sites-origin
    kind: api
    exposure: public
    dns: public
    repo: kiorly-provider-services
    core: false
    envs: [test]
    status: planned
    note: "HTTPS origin of the provider-site edge; the host answers only requests that carry the origin secret."
```

2. `infra/tofu/envs/test/terraform.tfvars`: add `"kiorly.sites" = "kiorly.sites"` to `api_host_aliases`. The module creates one distribution (no caching, all methods, `AllViewer`), covered by the existing `*.test.kiorly.com` certificate. The plan must show only additions for this host; stop otherwise.
3. `infra/tofu/deploy/compose/docker-compose.yml`, service `platform-sites` (profile `sites`): the block in `docs/PROVIDER_SITE_RENDERER_RUNTIME.md` section 5 of `kiorly-provider-services`.
4. `infra/tofu/deploy/scripts/deploy.sh`: tag case `platform-sites) upsert PLATFORM_SITES_TAG "$v";;`. `infra/tofu/deploy/host/kx-deploy.sh`: add profile `sites` when `release.env` has `PLATFORM_SITES_TAG`.
5. `infra/tofu/deploy/compose/Caddyfile`, before the final `handle`; and `KX_SITES_ROUTE` on the `caddy` service (default `off`):

```caddy
	# Provider sites. Two CDNs are in front, so the visitor is the entry BEFORE the last X-Forwarded-For entry.
	@sites {
		expression `"{$KX_SITES_ROUTE:off}" == "on"`
		header X-Kx-Service kiorly.sites
	}
	handle @sites {
		@sviewer header_regexp sviewer X-Forwarded-For (?:^|[,\s])([0-9A-Fa-f.:]+)\s*,\s*[0-9A-Fa-f.:]+\s*$
		reverse_proxy @sviewer platform-sites:4310 {
			header_up X-Forwarded-For {re.sviewer.1}
			header_up X-Forwarded-Proto https
		}
		reverse_proxy platform-sites:4310 {
			header_up X-Forwarded-Proto https
		}
	}
```

The second-to-last entry is only meaningful for requests that came through the provider edge. A request sent straight to `sites-origin` carries no valid edge signature, so provider-services refuses it and no business call runs.

### 3.2 Clinic (this repository)

No module change. At apply time pass `TF_VAR_origin_domain=sites-origin.test.kiorly.com` (`FOUNDER_APPLY_COMMANDS.md`).

### 3.3 Secrets (names only)

`PROVIDER_SITE_INGRESS_SECRETS` goes into the secret bag that renders the provider service environment, with the same value as the edge `origin_edge_secret`. The renderer holds no key. Note that the TEST `platform.env` file is shared by the platform containers, so the marketplace containers would see it too; a separate provider secret bag avoids that and is the better choice if it is cheap at apply time.

## 4. `TRUSTED_PROXY_HOPS`

**Keep `platform-provider` at `"1"`. No compose change.**

| Hop | `X-Forwarded-For` after it |
|---|---|
| provider edge (drops the visitor's copy) | `visitor` |
| API edge | `visitor, edge-1` |
| Caddy `@sites` | `visitor` |
| renderer (forwards only the last entry) | `visitor` |
| provider-services, 1 trusted hop | `req.ip` = visitor |

The renderer sends exactly one address, so no hop count depends on the number of proxies in front of it. The renderer itself has no such setting. The provider split route (Caddy straight to `platform-provider`) is also one hop and is unaffected.

## 5. Needs founder approval

| Item | Why |
|---|---|
| New public CloudFront distribution and DNS record `sites-origin` | new public entry to the TEST host; privileged infrastructure change |
| Caddy `@sites` block | a new rule for which client address is trusted, plus a new public route: material security policy change |
| Ingress signing secret in Secrets Manager | secret handling; founder apply only |
| Applying the provider edge, pushing and releasing the renderer image | founder apply and release |
| Turning any of the three switches on | launch gate |

No security group, IAM or certificate change is needed. Cost: no new fixed charge is expected from a second distribution; usage is billed per request and per GB (not measured).

## 6. Verify after an approved apply (switches still off)

1. `curl -sS -o /dev/null -w '%{http_code}\n' https://sites-origin.test.kiorly.com/` answers `404` from Caddy while `KX_SITES_ROUTE` is off.
2. Route on, renderer switch off: the same call answers an empty `404` with `cache-control: no-store`.
3. Through a published test host, the journey path answers `403 FEATURE_DISABLED` while the switch is off.
4. No loop or `Host` error between the two distributions (chaining them is UNVERIFIED until this step).
5. With switches on (separate founder gate), provider-services rate limits count the visitor address, not an edge address.

Rollback: `KX_SITES_ROUTE=off`, then remove the `api_host_aliases` entry.

Later, outside TEST: the API edge adds `X-Robots-Tag: noindex` when `edge.noindex` is true, which public production sites must not have.
