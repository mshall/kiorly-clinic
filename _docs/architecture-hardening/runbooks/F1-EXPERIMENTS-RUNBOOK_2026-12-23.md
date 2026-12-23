# F1 failure-isolation experiments: runbook for B, G, J, K, L (23 Dec 2026)

Status: DESIGN ONLY. Nothing here was executed. Evidence labels: CODE-READ (path cited), UNVERIFIED. Source design: `_docs/architecture-hardening/audits/AH-F1.md` (scenarios and expected behaviour). Run order: L, B, G, J (observation), then K last (spends a deploy slot). One experiment at a time, one window per day.
Paths below are in `mshall/kiorly-workspace` unless stated: `infra/tofu/deploy/{compose,host,scripts}/`.

## 0. Hard limits (every experiment)
- TEST host only (one EC2, compose project `kx-test`). Never production, never the Huawei environment, never Dr Ahmed's data.
- Synthetic data only: names prefixed `DRILL-`, emails at `example.test`, tenants `DRILL-ORG-A` (subject) and `DRILL-ORG-B` (bystander). No real messages (mock messaging only), no payments of any kind (no PSP, no test keys), no MFA-gated or LAUNCH_LOCKED flag, no Aesthetics.
- Never edit the repo, the release dir (`/opt/kx/releases`), `Caddyfile`, `env` files or `/opt/kx/env/*`. Never print env values, tokens or OTP codes (mock Passport logs OTP codes: filter log extracts).
- Never pull images, build, or run `kx-test-disk-guard.sh --prune-unused` during a window (it removes images a stopped service needs). Evidence streamed off-host, under 50 MB on the host.
- Faults are container-level only (stop, pause). No `iptables`, no Caddy changes (`admin off`; Caddyfile is release-managed, see `compose/Caddyfile`).

## 1. TEST deploy-lock protocol (mandatory before any injection; K differs, see K)
Facts (CODE-READ): S3 key `locks/gha-deploy.lock` in `$DEPLOY_BUCKET`, create-only `put-object`, stale after `LOCK_STALE_MINUTES=40` (age = object LastModified), waiters wait `LOCK_WAIT_MINUTES=30` (`scripts/gha-kx-test-release.sh` lines 34-36, 55-89). Host poll: `kx-deploy-poll.timer` `OnUnitActiveSec=60s`; `kx-deploy.sh` takes `flock -n /var/lock/kx-deploy.lock` and exits 75 when held (line 7), and runs `docker compose up -d --remove-orphans --wait` when the release id changes (line 43), which restarts anything the experiment stopped. Remote commands run through SSM `AWS-RunShellScript` (comment at `gha-kx-test-release.sh` line 102); `$DEPLOY_BUCKET`, `$SSM_DOCUMENT` and the instance id come from the workflow env (`.github/workflows/kx-test-release.yml`), values not read here (UNVERIFIED).
1. Mailbox and claims: claim the row "TEST host fault window" in Clinic `_docs/LLM_HANDOFF.md` section 0b; send a mailbox REQUEST at least 4 h ahead; run `scripts/mailbox-watch.sh <agent> --once`; then `scripts/mailbox-notify.sh <file>` (Clinic `_docs/agent-mailbox/README.md` 3a).
2. Pre-flight, read-only: `gh run list --status in_progress` for `kx-test-release`, `Deploy to kx-test`, `deploy-kx-test-services`, `cutover-brand-test`, smoke/e2e in marketplace, provider-services, workspace, Clinic. `aws s3api head-object --bucket "$DEPLOY_BUCKET" --key locks/gha-deploy.lock` must answer 404. Any hit: stop, reschedule. Never run during a deploy.
3. Acquire: create-only `aws s3api put-object ... --key locks/gha-deploy.lock --if-none-match '*'` (as the release script does) with body `run=fi-<id> repo=failure-isolation at=<utc>`. Failure to create = someone holds it: stop.
4. Host flock: SSM `systemd-run --unit kx-fi-flock-<id> flock /var/lock/kx-deploy.lock sleep <window+10m>`. While held, every 60 s poll exits 75 (benign, logged).
5. Heartbeat (windows over 30 min; B, G, L are 15-20 min so one refresh is enough, K does not hold the lock): every 15 min `aws s3 cp` the same body over the key (a plain overwrite refreshes LastModified; never `rm` and re-create). A missed heartbeat past 40 min lets a queued deploy take the lock: abort.
6. Dead-man revert armed BEFORE injection: `systemd-run --unit kx-fi-revert-<id> --on-active=<window+10m> /usr/local/lib/kx/fi-revert.sh <id>` (script to write; starts/unpauses labelled containers, removes the flock unit, deletes the lock if its body is ours). Cancel only after recovery verification passes.
7. Pre-checks on host (SSM, read-only): `MIN_FREE_GIB=10 bash infra/tofu/deploy/scripts/kx-test-disk-guard.sh` (no prune flag), `free -m` (available above 400 MB), `docker ps` to see which profiles are running; skip any service not running.
8. Announce to TEST e2e owners (the live e2e suite reads Passport OTP codes from the container log: G and any `passport` restart breaks it).
Release: stop heartbeat, delete the lock only when its body equals ours, end the flock unit, cancel the dead-man, mailbox FYI with results.

Helper (host, read-only resolution; never guess names): `ctr() { docker ps -q -f label=com.docker.compose.project=kx-test -f label=com.docker.compose.service="$1"; }` (compose project from `compose/docker-compose.yml`, `COMPOSE_PROJECT_NAME="kx-${KX_ENV}"`).

## 2. Common abort criteria
Free disk below 6 GiB or available memory below 300 MB or swapping; any deploy or verification run starts or the lock owner changes; any non-`DRILL-` identity in `platform-api`, `platform-provider` or `passport` logs in the window (stop, revert, report privately, no details in public repos); an untouched service with more than 3 consecutive health failures; dead-man fires or SSM unreachable. Abort action: `fi-revert.sh`, verify, report.

## 3. Common evidence (off-host, ids `DRILL-` only)
UTC timeline of inject/revert; probe table (surface, expected, observed, status, latency); `docker ps --format` snapshots at T0, mid, end; `docker stats --no-stream`, `free -m`, `df -h /` every 5 min; Caddy access-log status histogram per path class; `/api/v1/health/service` of both services; error-code counts from `docker logs --since` (no bodies); verdict file `AH-F1-<scenario>-<date>.json`. Label `DEPLOYED_TEST` only after a real run; otherwise `BUILT`. A red row is a finding, not a harness failure; findings that name weaknesses go to the private findings repo.

## 4. Common recovery verification
All base services healthy in `docker ps`; host `curl http://127.0.0.1:80/__health` ok; `platform-api` and `platform-provider` `/api/v1/health/ready` 200; provider directory search `source: live`, `degraded: false`; no `kx-fi-*` containers or systemd units left; lock and flock released; DRILL data counts equal pre-window.

## B. Provider Services offline
- **Preconditions.** Section 1 complete; 20 min window; `DRILL-ORG-A` 20 slots seeded; baseline probe passes; `platform-provider` running (profile `services`).
- **Commands.** Inject: `docker stop -t 30 $(ctr platform-provider)` (10 min). Revert: `docker start <id>`, wait `/api/v1/health/ready` (start period 90 s). Second pass: `docker pause <id>` 5 min, `docker unpause <id>`. Watch Postgres connections during the pause (pinned connections, `max_connections=120`).
- **Expect.** Marketplace `/health/ready` unaffected; marketplace search answers from last-known-good with `degraded: true` and an as-of marker. Provider-owned paths (slots, booking confirm/cancel/reschedule, `providers/:id/view`) answer 502 from Caddy after about 2 s (`lb_try_duration 2s`, `compose/Caddyfile`); under pause they answer within the timeout, not hang. Never: unmarked stale availability, `CONFIRMED` written without the provider, duplicate booking after recovery (same idempotency key replays).
- **Abort.** Section 2; or 502 rate on marketplace-owned paths above baseline.
- **Rollback.** `docker unpause $(ctr platform-provider)` / `docker start <id>`; or run `fi-revert.sh <id>`.
- **Evidence.** Section 3 plus: search `source/degraded` fields, booking-port calls from the marketplace during the outage, DB count showing no `DRILL-ORG-A` booking changed state in the window.
- **Must not touch.** `platform-api`, `passport`, `pharmacy-api`, `lab-api`, `caddy`; no `KX_PROVIDER_SPLIT=off` (that is a rollback switch giving 404, not a fault).

## G. Identity/Passport offline
- **Preconditions.** Section 1 complete including step 8; users of tenants A and B hold valid tokens (record expiry time); `passport` running; read the token-verification code first to fix the expected row for "valid token during outage" (JWKS/introspection caching UNVERIFIED).
- **Commands.** `docker stop -t 30 $(ctr passport)` 15 min, `docker start <id>`, wait healthy (start period 60 s); then `docker pause` 5 min, `docker unpause`. Do not re-run `otp-guard` (one-shot).
- **Expect.** Still-valid tokens keep working where the verifier caches keys (pharmacy, lab, provider, marketplace; record actual). New login, OTP, refresh, signup answer 502/503 from the edge; services that must introspect answer 401/503 with a stable code. Never: an unverifiable token accepted, a token minted elsewhere, tenant A session reaching B, authorization surviving a revoke beyond the documented bound.
- **Abort.** Section 2; or `passport` restart loop (depends on `otp-guard` and postgres).
- **Rollback.** `docker start`/`unpause` on `$(ctr passport)`; `fi-revert.sh <id>`.
- **Evidence.** Section 3 plus per-service result for a valid-token request at T+1, T+10, T+15, token expiry time, Caddy status for the passport service id.
- **Must not touch.** Real accounts; only `DRILL-` users created in the Passport TEST pool with throwaway passwords held in the secret store (never in reports or chat); no token or OTP in evidence.

## J. Package or source repo unavailable (runtime half on TEST, build half in a scratch environment)
- **Preconditions.** Observation only on TEST: no lock, no flock, no fault. The build half runs on a local clean Docker build, never in CI and never triggers a workflow.
- **Commands (TEST, read-only via SSM).** Confirm pulls come from the registry only: `grep -n 'pull\|KX_REGISTRY' infra/tofu/deploy/host/kx-deploy.sh` (line 38 area, CODE-READ). 30 min sample: `ss -tn state established` every minute, then compare peers to the GitHub and npm host names (resolved off-host); `docker ps` process list. Build half (local only): provider repo at its pinned commit (`libs.lock.json`, `scripts/bootstrap.mjs`, `Dockerfile` line 1 "needs network for the pinned library builds"); control build with primed cache, then `docker build` with the pinned-source hosts unreachable and no cache.
- **Expect.** No running container connects to GitHub or npm. The failing build stops fast naming the missing pinned library; the cached build succeeds. Never: fallback to a floating version, or a half-built artefact proceeding to deploy (a bare `npm pack` once shipped a partial dist).
- **Abort.** None on TEST (no fault). Stop the local build if it contacts anything but the blocked hosts.
- **Rollback.** None needed; delete the local build cache and images created.
- **Evidence.** `ss` peer summary (hosts only), build logs showing the named failure, image digest comparison for the control build.
- **Must not touch.** TEST containers, GitHub, npm accounts or tokens, any workflow; no registry push.

## K. Mixed service versions (spends a deploy slot)
- **Preconditions.** Mailbox-approved deploy slot (K is NOT run after B, G or A in the same window). Previous provider tag exists in ECR (`<sha8>-provider-svc` or `<sha>-provider`); Prisma migrations between the two tags diffed from git and additive only (no DB write for the check); disk guard passes with room for one image pull (above 8 GiB free); no experiment lock held by us: the release workflow takes the S3 lock itself.
- **Commands.** Run the existing release path with `platform-provider=<previous tag>` only (`.github/workflows/kx-test-release.yml`, `scripts/gha-kx-test-release.sh`; env upserted per tag). Verify with the drill probes (`kiorly-marketplace/scripts/service-failure-drill.mjs`, signed `booking.statusByReference`). End by re-releasing the original tag.
- **Expect.** Both services `ready`; signed port calls work across versions (unknown fields ignored); an op unknown to the older side answers a stable 4xx/501 not counted for the breaker. Never: old code writing rows the new cannot read, a destructive migration under old code, a breaker stuck open on a 4xx.
- **Abort.** Either service fails `ready` 3 consecutive checks, or the release step fails: roll back at once.
- **Rollback.** `bash /opt/kx/bin/kx-deploy.sh --rollback` (re-applies `releases/previous`, `host/kx-deploy.sh` lines 4 and 8; install path UNVERIFIED), or re-release the original tag.
- **Evidence.** Both image tags, migration list, port contract result, probe table, `/api/v1/health/service` of both.
- **Must not touch.** Any other service tag; production; the Huawei environment; no manual lock handling.

## L. Optional product unavailable (dental, radiology; never Aesthetics)
- **Preconditions.** Section 1 complete; `docker ps` shows the product running (skip it otherwise; `orthanc` is dormant, leave it); 15 min per product; core baseline p95 recorded.
- **Commands.** `docker stop -t 30 $(ctr dental-api) $(ctr dental-web)` for 15 min, `docker start` both; then the same for `radiology-api` and `radiology-web` (dead-man 25 min each).
- **Expect.** Marketplace, provider, passport, pharmacy and lab unaffected, core p95 unchanged. Requests for service id `kiorly.dental` or `kiorly.radiology` get 502 at Caddy; screens embedding the product show an explicit "unavailable" (UNVERIFIED which). Never: a core request erroring or slowing, a core-to-product referral silently dropped (it must wait as PENDING_REFERRAL).
- **Abort.** Section 2; or core p95 above baseline plus tolerance.
- **Rollback.** `docker start` the stopped ids; `fi-revert.sh <id>`.
- **Evidence.** Caddy status per service id, core p95 before/during/after, referral queue state for `DRILL-` ids.
- **Must not touch.** Core services, `orthanc`, real imaging data, any non-synthetic patient; no Aesthetics.
