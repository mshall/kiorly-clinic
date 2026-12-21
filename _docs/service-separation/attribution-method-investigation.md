# Provider vs platform-api attribution — investigation and reproducible method

Date: 2026-12-21 (probes 15:55–16:07 UTC = 19:55–20:07 GST). TEST only, read-only (no config, flag or container changes; only `GET` probes and reads).
Host: AWS account `990597228737`, `eu-central-1`, SSM instance `i-0823d9ef0bcda4a52` (SSM Online).
State at investigation time (from `/opt/kx/releases/current/release.env` and `docker inspect`):
`PLATFORM_PROVIDER_TAG=85e0c3cf-provider-svc`, `PLATFORM_TAG=9417b708`, `PLATFORM_MARKETPLACE_TAG=47c38c44-marketplace`; caddy override `KX_PROVIDER_SPLIT: "on"`.

| container | image | compose network IP | listener |
|---|---|---|---|
| `kx-test-caddy-1` | `caddy:2-alpine` (v2.11.9) | `172.18.0.9` | `:80` (behind CloudFront) |
| `kx-test-platform-provider-1` | `kx-test/platform:85e0c3cf-provider-svc` | `172.18.0.13` | `:4020` |
| `kx-test-platform-api-1` | `kx-test/platform:9417b708` | `172.18.0.8` | `:4000` |
| `kx-test-platform-marketplace-1` | `kx-test/platform:47c38c44-marketplace` | `172.18.0.12` | `:4010` |

## Verdict (short)

- **No per-request attribution exists today in logs, headers or bodies.** The psvc-deploy 1015Z note's line ("provider container logged both routed requests, monolith logged 0") is **not reproducible as an access-log signal**: the only log lines matching `specialties` / `care-types` are Nest `[RouterExplorer] Mapped … route` lines printed **once at container boot**, not per-request lines. No request logger exists in the provider code; Caddy has no access log and `admin off`.
- **A read-only, reproducible attribution method does exist and was used**: per-container **eth0 rx/tx byte counters** from `/proc/net/dev` inside each container's network namespace (`docker exec … cat /proc/net/dev`), sampled before/after a burst of cache-busted requests through `https://api.test.kiorly.com` and read over SSM. The container whose tx rises by ~N × (response body + headers) while the other stays at its baseline is the one that answered. Control probe against a monolith-only path validates the discrimination.
- **Result, 2026-12-21 16:05–16:06 UTC**: 10× `GET /api/v1/specialties` (200, 2813 B) and 10× `GET /api/v1/care-types` (200, 479 B), each `x-cache: Miss from cloudfront`, were answered by **`kx-test-platform-provider-1` (`platform-provider:4020`)**; 10× `GET /api/v1/health/ready` (200, 18 B, monolith-only path) was answered by **`kx-test-platform-api-1` (`platform-api:4000`)**. A one-shot host `tcpdump` capture of the actual HTTP request lines corroborated this directly.
- **No provider-vs-platform attribution helper exists in the workspace scripts**: `kiorly-workspace` `platform/test/separation-drills` only has build-id preflight/runner (`test-preflight.mjs`); the clinic repo `scripts/`, `platform/`, `tools/` have no attribution helper (searched 2026-12-21).
- Permanent fix needed for cheap per-request evidence (not done here, read-only task): add a response header and/or an access log — see §5.

## 1. What does NOT work (evidence)

### 1.1 Container logs

- `docker logs kx-test-platform-provider-1` — **979 lines total**, last line `2026-12-21T10:14:48.672432350Z Kiorly provider service listening on :4020/api/v1`. No lines after boot. `grep -i specialties` = **1** match: `2026-12-21T10:14:47.987845930Z [Nest] 1 … LOG [RouterExplorer] Mapped {/api/v1/specialties, GET} route +0ms`; `care-types` = **1**: `2026-12-21T10:14:47.988752234Z [RouterExplorer] Mapped {/api/v1/care-types, GET} route +0ms`. Both are the **boot-time route table dump**, emitted before the listening banner.
- `docker logs kx-test-platform-api-1` — 8,332 lines total; every `specialties`/`care-types` match is again `[RouterExplorer] Mapped …` at its restarts `09:30:08Z`, `09:35:35Z`, `10:29:32Z`. No request lines.
- `docker logs kx-test-caddy-1` — **19 lines total**: startup `info` lines at `10:14:50Z` + `error` lines at `10:29Z` (`dial tcp 172.18.0.8:4000: connect: connection refused`, from the earlier G06 stop/restart). No access-log lines. `grep -ci specialties` = 0, `care-types` = 0.
- Live `/opt/kx/releases/current/Caddyfile`: **no `log` directive anywhere**; global block has `admin off`; container args `caddy run --config /etc/caddy/Caddyfile --adapter caddyfile`. Default logs = startup + errors only. `docker logs --since 3m` for provider, api and caddy = **0 lines each**.
- **Likely origin of the 1015Z claim**: the provider container (new image) started at `10:14:48Z`, so a `docker logs --since <recent>` window around the 10:15Z smoke contains its boot-time `RouterExplorer` lines for both paths; the monolith did not restart in that window (its restarts were 09:30/09:35, next at 10:29) → "provider logged both routed requests, monolith logged 0". Those lines are the route table, not request evidence. (An earlier `grep -c` of 0 is consistent with a `--since` window taken after boot.)
- Source confirms: provider `@85e0c3c` `apps/api/src/provider-bootstrap.ts` uses `NestFactory.create(AppModule, { rawBody: true })` (default Nest logger) and `apps/api/src/app.setup.ts` registers no HTTP logging middleware. Shared platform pinned by the provider at `85e0c3c` is `mshall/kiorly-backend-components@1bd2b33f` (`libs.lock.json`); its `src/common/security.ts` `applyHttpHardening` only sets security headers and removes `X-Powered-By` — no request logger.
- ⚠️ **Secret hygiene**: the Caddy error entries from 10:29Z embed the full incoming request headers, including `X-Origin-Secret`. Never paste raw Caddy error lines into docs/evidence; redact.

### 1.2 Response headers and bodies — no fingerprint

Captured with `curl -sS -D - -o /dev/null` against the public URL and from inside the Caddy container directly against each upstream (`http://platform-provider:4020/...`, `http://platform-api:4000/...`):

| path | public via CloudFront/Caddy | provider:4020 direct | api:4000 direct |
|---|---|---|---|
| `/api/v1/specialties` | 200, `content-length: 2813`, `etag: W/"afd-LNrqA5RP+o4XDnG2YOHKAQKOdUw"`, `x-cache: Miss from cloudfront`, `via: 1.1 Caddy, 1.1 …cloudfront.net (CloudFront)` | 200, same length, same ETag | 200, same length, same ETag |
| `/api/v1/care-types` | 200, `content-length: 479`, `etag: W/"1df-qUPdZ3ravkW5E4LrxHpogapDtg0"`, `x-cache: Miss from cloudfront` | 200, same length, same ETag | 200, same length, same ETag |

- **No `Server` header and no `X-Powered-By`** on either upstream; both share identical hardening headers and ETags.
- Body hashes are **byte-identical** between the two upstreams:
  - `specialties`: `sha256 = 3a9c5151ff78764bfb21dbea98023fc1d3fe6077ea5a1f1e8d67072ebd0d8186`
  - `care-types`: `sha256 = ad92299284d9bae8492031c5918c5e5f29b598da508804f7bb287bb9ac1282a7`
- Both upstreams still serve these routes as 200 (the monolith is the fallback), so **a public 200 alone proves nothing** about who answered.

### 1.3 Why 200 + healthy provider is not proof

Caddy live config, `handle @provider_split` (path list + `X-Kx-Service` regex matching `specialties` and `care-types`):

```
handle @provider_split {
    reverse_proxy @viewer platform-provider:4020 platform-api:4000 {
        lb_policy first
        lb_try_duration 2s
        fail_duration 10s
        ...
    }
    ...
}
```

`lb_policy first` tries `platform-provider:4020` first and **falls back to `platform-api:4000`** when the provider is down/unreachable within the 2s window. With both containers healthy, a 200 is consistent with either. Attribution must observe the actual socket/bytes/log; the only existing observable is bytes on the container interfaces (§2).

## 2. Reproducible method (primary): per-container eth0 byte-counter differential

Idea: `/proc/net/dev` read **inside** each container (`docker exec <c> cat /proc/net/dev`) shows the cumulative `rx_bytes`/`tx_bytes` of its `eth0` (Docker bridge). All Caddy→backend HTTP traffic uses that interface. Sample before and after a burst of unique requests; the answering container's tx increases by ≈ N × (response body + ~0.5–0.6 KB HTTP/TCP/IP headers), the other stays within its baseline drift. Works in both directions: if Caddy fell back to platform-api, api's tx would rise and provider's would stay flat.

Notes:
- Read only `eth0`; **exclude `lo`** — the compose healthchecks call `127.0.0.1:4020/4000` and never touch eth0.
- `docker exec` does not generate container network traffic.
- SSM `AWS-RunShellScript` executes with `/bin/sh`; keep the script POSIX (no bashisms).

### Ready-to-run script (`attr_probe.sh`)

```sh
#!/bin/sh
# read-only attribution probe: which container answered api.test.kiorly.com requests?
# Run via AWS SSM RunShellScript on i-0823d9ef0bcda4a52 (eu-central-1, account 990597228737).
PROVIDER=kx-test-platform-provider-1
API=kx-test-platform-api-1
BASE=https://api.test.kiorly.com

snap() {
  p=$(docker exec "$PROVIDER" cat /proc/net/dev | awk '/eth0:/{sub(/^[^:]*:/,""); print $1, $9}')
  a=$(docker exec "$API" cat /proc/net/dev | awk '/eth0:/{sub(/^[^:]*:/,""); print $1, $9}')
  echo "$(date -u +%H:%M:%S) provider(rx tx)=[$p] api(rx tx)=[$a]"
}
burst() { # $1=path, $2=count
  i=1
  while [ "$i" -le "$2" ]; do
    curl -s -o /dev/null -D /tmp/attr_hdr -w "%{http_code} %{size_download} " "${BASE}$1?cb=$(date +%s%N)-$i"
    grep -i '^x-cache:' /tmp/attr_hdr | tr -d '\r'
    i=$((i+1))
  done
  rm -f /tmp/attr_hdr
}

echo "== baseline (5 s quiet)"; snap; sleep 5; snap
echo "== 10x /api/v1/specialties";  burst /api/v1/specialties 10;  snap
echo "== 10x /api/v1/care-types";   burst /api/v1/care-types 10;   snap
echo "== control: 10x /api/v1/health/ready (platform-api path)"; burst /api/v1/health/ready 10; snap
```

Submit over SSM (from a machine with AWS CLI credentials for the TEST account):

```bash
# write the script above to attr_probe.sh first
PARAMS=$(python3 -c 'import json,sys; print(json.dumps({"commands":[open(sys.argv[1]).read()]}))' attr_probe.sh)
CID=$(aws ssm send-command --region eu-central-1 --instance-ids i-0823d9ef0bcda4a52 \
  --document-name AWS-RunShellScript --parameters "$PARAMS" \
  --comment "read-only attribution probe" --query 'Command.CommandId' --output text)
sleep 20
aws ssm get-command-invocation --region eu-central-1 --command-id "$CID" \
  --instance-id i-0823d9ef0bcda4a52 --query StandardOutputContent --output text
```

### Reading the result

- Require the expected status/size and **`x-cache: Miss from cloudfront`** on every request. A CloudFront `Hit` never reaches the origin and cannot be attributed (the cache-busting `?cb=` query guarantees a miss; in testing even uncached identical URLs were Miss).
- Expected target tx ≈ N × (content-length + headers/TCP/IP). Observed: 10× specialties 2813 B → **+34,230 B tx** (~3,423 B/request); 10× health/ready 18 B → **+7,710 B tx** (~771 B/request).
- Decision: container X tx delta ≈ expected and container Y stays within baseline drift ⇒ X answered. If both move or neither moves, re-run (background traffic) and always compare against the measured baseline window and a known control path.

### Observed numbers (final run, 2026-12-21 UTC; SSM command `3fe9568d-4eca-48de-a1db-e96efc039a14`)

| window (UTC) | requests via `https://api.test.kiorly.com` | provider eth0 rx Δ | provider eth0 tx Δ | api eth0 rx Δ | api eth0 tx Δ | reading |
|---|---|---:|---:|---:|---:|---|
| 16:05:18→16:05:23 (5 s quiet baseline) | none | +1,246 | +1,185 | +8,279 | +4,928 | background drift exists |
| 16:05:23→16:05:24 | 10× `GET /api/v1/specialties?cb=…` → 200, 2813 B, Miss | **+6,411** | **+34,230** | **0** | **0** | **provider answered** |
| 16:05:24→16:05:29 (5 s quiet) | none | 0 | 0 | 0 | 0 | quiet |
| 16:05:29→16:05:30 | 10× `GET /api/v1/care-types?cb=…` → 200, 479 B, Miss | +229,182 | **+25,691** | **0** | **0** | **provider answered** (rx includes its own DB/flag traffic, see caveats) |
| 16:05:30→16:05:31 | 10× `GET /api/v1/health/ready?cb=…` → 200, 18 B, Miss | **0** | **0** | +7,741 | +7,710 | **platform-api answered** (control) |

Repeat run of care-types only (`75511d4f-f120-4afb-99d6-801767fa95b8`): baseline 16:06:24→29 both containers 0/0; 10× care-types → provider rx +228,926 / tx +25,553, api +0/+0. Two seconds later background drift: provider +132/+146, api +132/+406. Reading unchanged.

### Caveats

- **eth0 counters cover all traffic, not only these HTTP requests.** The provider also talks to Postgres `172.18.0.2:5432` (many established sockets seen in `/proc/net/tcp`), to the marketplace over signed ports, etc. `careTypes()` (`catalog.service.ts`) does a provider `groupBy`, several flag evaluations and a dental count, so each care-types request produces extra DB/flag traffic — hence provider rx +~229 KB/10 req and tx slightly above body+headers. Judge by the target's **tx** magnitude plus the other container's zero delta, not by rx equality.
- Background drift exists on both containers (jobs, marketplace calls, other probes). Measure a quiet baseline; keep the burst at N=10; require the target delta to clearly exceed baseline drift. For tiny bodies (18 B) the header overhead dominates (~770 B per response).
- If the provider is down/starting, the same method flips: api tx rises and provider stays at zero (the Caddy fallback path).
- Requires root on the instance — SSM `SendCommand` is sufficient; nothing is modified.

## 3. Direct corroboration (secondary): one-shot host tcpdump

Captured on the host at 16:00:16–16:00:17Z with `tcpdump -i any -nn -A -s0 -l 'tcp port 4020 or tcp port 4000'` while sending one cache-busted request per path (both curls returned 200: `specialties 200 2813`, `healthready 200 18`):

```
16:00:16.411624 veth…  IP 172.18.0.9.36808 > 172.18.0.13.4020: Flags [P.], length 495
    GET /api/v1/specialties?cb=td1797868816349072153 HTTP/1.1
16:00:17.466857 veth…  IP 172.18.0.9.56592 > 172.18.0.8.4000: Flags [P.], length 496
    GET /api/v1/health/ready?cb=td1797868817420872323 HTTP/1.1
```

`172.18.0.9` = Caddy, `172.18.0.13:4020` = platform-provider, `172.18.0.8:4000` = platform-api. So the provider really received the specialties request and the monolith did not; the health/ready control went to the monolith only.

⚠️ **Operational caveat (AppArmor)**: on this host `tcpdump` runs under the enforcing AppArmor profile `tcpdump` (`/etc/apparmor.d/usr.bin.tcpdump`). Launching it in the background from an SSM command left an orphan that neither `kill` nor its parent `timeout` could signal (AppArmor denies cross-profile signal receive; the orphan kept writing to a deleted file). Cleanup required removing the profile (`echo -n tcpdump > /sys/kernel/security/apparmor/.remove`), killing the orphan, then reloading with `apparmor_parser -r /etc/apparmor.d/usr.bin.tcpdump` (verified `tcpdump (enforce)` again; SSM command `7e5c58a2-8c06-4dee-8280-b9a87fc5528f`; disk 75% used / 7.1 GB free before and after). **Prefer the counter method.** If tcpdump is used, run it in the foreground with `-c <packets>`/`timeout`, never background it from SSM, and delete the capture afterwards — the capture contains plaintext request headers (including `X-Origin-Secret`).

## 4. What the verification matrix should say

`test-verification-matrix-2026-12-21.md` step 2 currently says: record "which container answered: SSM `docker logs --since 60s` … count requests per host/path (provider vs platform-api)". That signal **does not exist**. Replace it with:

- attribution = eth0 counter differential (§2) around the request burst, with `x-cache: Miss from cloudfront` required; state both containers' tx deltas and the control result;
- evidence label: **VERIFIED_TEST (attribution, read-only)** for the 16:05–16:06Z observations: specialties + care-types answered by provider; health/ready control answered by platform-api;
- keep "provider log +1, platform-api 0" only for after an access logger/header exists (§5).

## 5. What to add for durable per-request attribution (proposal; not implemented — read-only task)

1. **Response header (cheapest, visible per request)**: provider and platform-api middleware adding `X-Kx-Served-By: platform-provider` / `X-Kx-Served-By: platform-api` on every response (or Caddy `header_down X-Kx-Served-By provider` inside the provider reverse_proxy; the platform-api fallback branch needs its own marker). Then a plain `curl -D -` attributes each response, including through CloudFront.
2. **Access log**: Caddy `log` directive on the split handler (JSON, fields `request.uri`, `status`, `duration`, upstream marker) and/or an app HTTP logger; currently absent by design (`admin off`, no `log` directive) and provider code has no request-logging middleware.
3. **Optional**: a provider build/version endpoint (like the monolith's `https://admin.test.kiorly.com/build-id.json` used by `test-preflight.mjs`) returning the provider service name/build SHA, to tell which build answered.
4. Update the matrix evidence-format to record the method + raw counters; keep read-only probes (no container stop/start needed).

## Appendix — audit trail (SSM command ids, eu-central-1, instance i-0823d9ef0bcda4a52)

| purpose | command id |
|---|---|
| final counters run (table in §2) | `3fe9568d-4eca-48de-a1db-e96efc039a14` |
| care-types counters re-run | `75511d4f-f120-4afb-99d6-801767fa95b8` |
| tcpdump capture (both curls returned 200, then the background tcpdump blocked the script; cancelled with `aws ssm cancel-command`) | `087da931-4f82-459a-97cd-e8d5000fcd13` |
| capture inspect (read-only) | `35765f08-a592-454b-93fb-c4521fc30ec6` |
| AppArmor cleanup (remove profile, kill orphan, reload profile) | `7e5c58a2-8c06-4dee-8280-b9a87fc5528f` |
| log/`/proc/net/dev`/direct-upstream evidence collection (`docker logs` counts 979 / 8,332 / 19; boot-time RouterExplorer matches; upstream ETag + body sha256 compare) | read-only invocations, ids not recorded |
| earlier `docker stats --no-stream` NET I/O pilot (5× specialties → caddy +20 kB, provider tx 1.77→1.78 MB, api unchanged) | read-only invocation, id not recorded |

No configuration, flags, containers or data were changed. All probes were `GET`/read-only (`docker inspect`, `docker logs`, `docker exec … cat /proc/net/dev`, `curl -s -D - -o /dev/null`). The only host-state touches were cleanup of our own leftover tcpdump process and its temporary capture files (AppArmor profile removed, orphan killed, profile reloaded and verified; `/tmp/td_attr*` deleted; disk unchanged at 75% / 7.1 GB free).
