# AH-F1: Failure-isolation experiment design, scenarios A to L (directive section 19)

Design only. Nothing was run against any environment. 23 Dec 2026. Evidence labels: CODE-READ (file), MEASURED, UNVERIFIED.
Sources read: kiorly-workspace `infra/tofu/deploy/compose/{docker-compose.yml,Caddyfile,test/docker-compose.override.yml}`, `infra/tofu/deploy/host/kx-deploy.sh`, `kx-deploy-poll.{service,timer}`, `scripts/gha-kx-test-release.sh`, `scripts/kx-test-disk-guard.sh`, `.github/workflows/kx-test-release.yml`; kiorly-marketplace `origin/main` (ae689c65) `Docs/SERVICE_SEPARATION_RUNTIME.md`, `scripts/service-failure-drill.mjs`, `apps/api/src/ai-gateway/ai-gateway.service.ts`; kiorly-provider-services `main` `apps/api/src/marketplace-bridge/*`, `provider-flag-snapshot/*`, `Dockerfile`.

## 1. Scope

Runbooks for experiments A to L on the single AWS TEST host (one EC2, compose project `kx-test`, 4 GB sizing), synthetic data only. Each runbook has: scope, preconditions, injection, expected behaviour per surface (MUST WORK / MUST FAIL EXPLICITLY / MUST NEVER), abort, recovery, evidence, cleanup, recovery verification, readiness (run today or needs code), synthetic data.

### 1.1 Readiness summary

| ID | Scenario | Can run today? | Blocking gap |
|---|---|---|---|
| A | Marketplace offline, 2 h | PARTIAL: observational run yes; full pass no | Provider booking depends on marketplace handles that fail closed (no local availability/launch-policy read model); Clinic/invoicing/prescription stack not on this host |
| B | Provider Services offline | YES | availability labelling of any stale data must be asserted, not assumed |
| C | Control Center offline | NOT AS A SEPARATE RUN | Control plane is served by `platform-api` (marketplace role); outage = scenario A. Expiry half runs in a throwaway container or harness |
| D | Messaging offline | NO | Messaging is in-process, TEST uses mock/no real endpoint; needs a messaging double and a config hook |
| E | AI offline | PARTIAL | Needs a provider double or confirmation that no key is set on TEST |
| F | Payment provider offline | NO | Needs PSP double; money commands (capture/release/refund) wiring unverified; founder gate on money movement |
| G | Identity/Passport offline | YES | JWKS/token cache behaviour of verifiers unverified |
| H | Tenant overload | MEASUREMENT ONLY | No per-tenant limit or pool isolation found in what was read; 4 GB host limits load |
| I | Region failure (synthetic topology) | NO | No region concept in compose; harness only |
| J | Package/source repo unavailable | YES (runtime half on TEST, build half in a scratch environment) | Provider build fetches pinned libs at build time |
| K | Mixed service versions | YES, but consumes a deploy slot | Needs a previous provider tag and schema-compat check |
| L | Optional product unavailable | YES | Use dental/radiology as the generic optional product; never Aesthetics |

## 2. Findings (ranked)

1. **A two-hour outage collides with three deploy paths. CODE-READ.** (a) The S3 lock `locks/gha-deploy.lock` is create-only, but `gha-kx-test-release.sh` treats it as stale after `LOCK_STALE_MINUTES=40` and waits `LOCK_WAIT_MINUTES=30` (lines 34-36); a 2 h hold needs a heartbeat that re-puts the lock object every about 15 min, else a queued deploy takes it over mid-experiment. (b) The host polls every 60 s (`kx-deploy-poll.timer`) and `kx-deploy.sh` runs `docker compose up -d ... --wait` when the release id changes, which restarts any container the experiment stopped (line 43). (c) The host lock `/var/lock/kx-deploy.lock` is `flock -n` (kx-deploy.sh line 7): holding it makes a poll exit 75 harmlessly. So A must hold BOTH the S3 lock (with heartbeat) and the host flock, and announce in the mailbox.
2. **Provider service fails closed when the marketplace is down; there is no local read model. CODE-READ.** `marketplace-bridge/marketplace-handles.ts`: `availability.publicDecision/assertBookingOpen`, `passportLaunch.assertAllowed`, `trust.complain/onInvitationEligible`, `records.upload` are `deny` (503 `MARKETPLACE_HANDLE_UNAVAILABLE`, `degraded-handle.ts`). On TEST the override sets `SEPARATION_PORT_*_MARKETPLACE_REMOTE=true`, so the same calls go over signed HTTP to `platform-api:4000` and fail when it is down (breaker 5 failures/15 s, per `SERVICE_SEPARATION_RUNTIME.md` section 2). Consequence: with the marketplace down, provider booking commands that call those handles will fail explicitly (good: no false confirmation) but "internal booking and facility scheduling must keep working" (directive A) cannot hold until the provider has a local availability/launch-policy read model with signed last-known-good. Which provider booking paths call the denied handles is UNVERIFIED (not traced call by call).
3. **Control plane and marketplace are the same process on TEST. CODE-READ.** The snapshot route `/api/v1/control/v1/flags/snapshot` is served by marketplace-zone code (`provider-flag-snapshot/flag-snapshot.ts` SNAPSHOT_PATH; `apps/api/src/control-plane` in marketplace). Stopping `platform-api` for C also stops everything else, and the provider calls both the control plane and the marketplace handles at the same address (override `SEPARATION_PEER_MARKETPLACE_URL: http://platform-api:4000`). The control-plane URL variable value is in `/opt/kx/env/platform.env` (not read; UNVERIFIED). A clean C needs the control plane at its own URL or a fault proxy.
4. **Flag snapshot fail-static exists and is bounded. CODE-READ** (`flag-snapshot-consumer.ts`): LKG persisted, 30 s poll, STALE after 10 min, EXPIRED after 24 h (`KIORLY_FLAGS_MAX_STALE_MS`), launch-locked flags OFF when EXPIRED or COLD, breaker backs off to one probe per 5 min after 3 failures. This is the right design; a 24 h expiry cannot be waited out on TEST, so expiry is tested by shortening the bound in a throwaway container or the unit harness.
5. **Outbox DEAD-after-8 versus a 2 h outage. CODE-READ (doc).** Port outbox (`svc.port.<port>.<op>`) and `OwnerAccessOutbox` go DEAD after 8 attempts with exponential backoff, and no replay/reconcile endpoint exists (open question 2 in `SERVICE_SEPARATION_RUNTIME.md` section 7). Whether 8 attempts span more than 2 h depends on base and cap, UNVERIFIED. A is therefore a real test of whether durable intents survive the outage; if any go DEAD, that is a finding, not a harness failure.
6. **Container-level fault injection is the only safe method on this host. CODE-READ.** Compose has no `cap_add: NET_ADMIN` on any service, so `iptables` inside a container is not possible without changing the release; Caddy runs with `admin off`, so upstreams cannot be changed at runtime and the Caddyfile is a release artefact mounted read-only and recreated on every release (`kx-deploy.sh` line 46). Method set (section 3): `docker stop`/`pause` by compose label, host-level `iptables` in `DOCKER-USER` with a comment tag and dead-man revert, throwaway containers from the image already on the host (`caddy:2-alpine`, no pull).
7. **Caddy behaviour under outage. CODE-READ (Caddyfile comments).** `@provider_split` routes to `platform-provider:4020` with `lb_try_duration 2s`, no fallback: provider down answers 502 explicitly for the 72 path rules. Setting `KX_PROVIDER_SPLIT=off` is a rollback, not a fault: it sends those paths to `platform-api`, which has no provider routes after #465, so it answers 404 not 502. `@platform` routes the three web service ids to `platform-api:4000` with `import upstream`; marketplace down gives 502 on non-provider `/api/*`.
8. **Existing drill to extend, not duplicate. CODE-READ.** `kiorly-marketplace/scripts/service-failure-drill.mjs` already has remote mode (operator-supplied stop/start commands), TEST-host refusal regex, signed booking-port probe, baseline/recover checks, FIXTURE_TESTED locally 19 Dec (22 checks). The runner for A, B, G, L should be this script (add a scenario argument and the checks below), not a new tool.
9. **Host memory and disk are tight. CODE-READ.** Container limits sum to roughly 2.9 GB of 4 GB (`SERVICE_SEPARATION_RUNTIME.md` section 3 option A); the disk guard default `MIN_FREE_GIB=8` exists because the root (about 29 GB) filled on 7 Dec. No scenario may pull images, build, or write more than about 50 MB of evidence on the host; evidence is streamed off-host.
10. **Provider build needs network at build time. CODE-READ** (`Dockerfile` line 1: "needs network for the pinned library builds"; `libs.lock.json` + `scripts/bootstrap.mjs`). Relevant for J. Runtime pulls come from ECR via `kx-deploy.sh` (`docker compose pull`), not GitHub or npm.

## 3. Shared method (applies to every runbook)

### 3.1 Roles, names (CODE-READ)
Compose project `kx-test` (`COMPOSE_PROJECT_NAME="kx-${KX_ENV}"`), network `kx-test_default`. Services: `caddy`, `postgres` (profile localdb, host DB mode only), `platform-api` (marketplace role, port 4000, migrates on boot), `platform-jobs` (profile jobs, fixed container `kx-test-platform-jobs`, marketplace role, exactly one), `platform-provider` (profile services, port 4020, `JOBS_ENABLED=true` on TEST), `passport` (4400), `otp-guard` (one-shot), `pharmacy-api` (3100), `lab-api` (3200), optional `radiology-api/web` (4600), `dental-api/web` (4700), `orthanc` (dormant). Which profiles are active on the current release: UNVERIFIED, read `docker ps` first.
Resolve containers by label, never by guessed name: `ctr() { docker ps -q -f label=com.docker.compose.project=kx-test -f label=com.docker.compose.service="$1"; }`.

### 3.2 Fault primitives (all reversible, all on the host via SSM, none edits the repo or release dir)
| Primitive | Models | Inject | Revert |
|---|---|---|---|
| P1 stop | process down, connection refused | `docker stop -t 30 $(ctr SVC)` | `docker start <id>` (restart policy `unless-stopped` keeps it stopped until revert) then wait healthy |
| P2 pause | hang, timeouts, slow death | `docker pause $(ctr SVC)` | `docker unpause <id>` |
| P3 host firewall | partition between two containers only | `iptables -I DOCKER-USER -s <srcIP> -d <dstIP> -p tcp --dport <port> -m comment --comment kx-fi-<runid> -j DROP` (silent, hang) or `-j REJECT --reject-with tcp-reset` (fast fail); IPs read at inject time with `docker inspect` | `iptables -D` the same rule; verify with `iptables -S DOCKER-USER | grep kx-fi-` returning nothing |
| P4 throwaway container | env/bound experiments (flag expiry), doubles | `docker run -d --rm --name kx-fi-<x> --network kx-test_default --memory <=64m> <image already on host>`; never pull | `docker rm -f kx-fi-<x>` |
| P5 Caddy route | edge-level only | Not used for faults (`admin off`, release-managed). Only observed: 502/404 behaviour above | n/a |

Every injection is paired with a **dead-man revert** armed BEFORE the fault: `systemd-run --unit kx-fi-revert-<runid> --on-active=<max duration + 10 min> /usr/local/lib/kx/fi-revert.sh <runid>` (script to be written by the executing agent: unpause/start labelled containers, delete `kx-fi-<runid>` iptables rules, release locks). Cancel it only after recovery verification passes.

### 3.3 Coordination and lock protocol (mandatory before any injection)
1. Mailbox + claims row: claim "TEST host fault window", `scripts/mailbox-notify.sh` (kiorly-clinic#418). Read mailbox `--once` first.
2. Pre-flight read-only checks (about 6 `gh` calls): in-progress runs of `kx-test-release`, `Deploy to kx-test`, `deploy-kx-test-services`, `cutover-brand-test`, smoke/e2e workflows across marketplace, provider-services, workspace, clinic; `locks/gha-deploy.lock` absent (`aws s3api head-object`); no active experiment tag. Any hit: stop, reschedule.
3. Acquire S3 lock create-only with body `run=fi-<id> repo=failure-isolation at=<utc>`; start a heartbeat that re-puts the same body every 15 min (stale threshold 40). Hold host flock: `flock /var/lock/kx-deploy.lock sleep <window>` in a systemd-run unit.
4. Disk guard: `MIN_FREE_GIB=10 bash kx-test-disk-guard.sh` (no `--prune-unused` during an experiment, it removes images the stopped service needs). Memory: `free -m` available above 400 MB.
5. Announce to anyone running TEST e2e/verification (the live e2e suite reads Passport OTP codes from the container log, so G and any restart of `passport` breaks it).
6. Order: L, B, G (each 15-20 min), then K, then A-dry (15 min), then A (120 min). One scenario at a time, one window per day, never overlapping a deploy.

### 3.4 Common abort conditions
- Free disk below 6 GiB, or available memory below 300 MB, or the host swapping.
- Any deploy/verification run starts or the S3 lock changes owner.
- Any request from a non-synthetic identity appears in `platform-api`, `platform-provider`, `passport` logs inside the window (check tenant/user prefix `DRILL-`); any sign of real data: stop, revert, report privately.
- An untouched service shows sustained non-baseline 5xx (more than 3 consecutive health failures).
- Dead-man revert fires, or the operator cannot reach the host via SSM.
- Abort action: run `fi-revert.sh`, verify, then report.

### 3.5 Common evidence (stored off-host, no secrets, no env values)
Timeline with UTC timestamps for inject/revert; probe results table (surface, expected, observed, status code, latency); `docker ps --format` health snapshots at T0/mid/end; `docker logs --since` filtered counts of error codes (`MARKETPLACE_HANDLE_UNAVAILABLE`, breaker open, outbox states) with only synthetic ids; `/api/v1/health/service` of both services; outbox/intent row counts by status (via a read-only SQL count run inside the DB container, no row contents); `free -m`, `df -h /`, container memory (`docker stats --no-stream`) every 5 min; Caddy access-log status histogram. Verdict file `AH-F1-<scenario>-<date>.json` plus an evidence-label line (FIXTURE_TESTED not applicable: label results `DEPLOYED_TEST` only after the run, otherwise `BUILT`).

### 3.6 Common recovery verification
All base services `healthy` in `docker ps`; `curl http://127.0.0.1:80/__health` on host returns ok; `platform-api` `/api/v1/health/ready` and `platform-provider` `/api/v1/health/ready` 200; drill baseline checks re-pass (provider directory search `source: live`, `degraded: false`; signed `booking.statusByReference` returns 200); `scripts/kx-test-smoke.mjs` run (confirm it is read-only before use, UNVERIFIED); outbox/intent counts drain to zero PENDING within 10 min and no new DEAD; no `kx-fi-*` containers, iptables rules, or systemd units remain; S3 lock released; heartbeat stopped; host flock released.

### 3.7 Common synthetic data (none real)
Created once in TEST, all names prefixed `DRILL-`, emails at the reserved `.test`/`example.test` domain, phone numbers from a documented fictional range, no real clinic, no Dr Ahmed data. Two tenants: `DRILL-ORG-A` (the subject) and `DRILL-ORG-B` (the bystander used to prove isolation). Per tenant: one provider organisation with 1 provider and 20 open slots over 3 days; 3 patients and 1 guardian/dependant pair; one pharmacy with 10 stock items; one lab with 3 tests and 2 pending orders; 2 prescriptions; 1 invoice per organisation. Accounts: 1 staff, 1 provider, 1 patient per tenant created in the Passport TEST pool with generated throwaway passwords stored in the secret store (never in the report or chat), plus 1 ops/admin account for reading health endpoints. No payment instruments: payment doubles only. No MFA-gated flag is enabled for the drill. Cleanup removes by `DRILL-` prefix only through the app's own APIs, never raw deletes outside the prefix.

## 4. Runbooks

### A. Marketplace offline (controlled 2 h)
- **Scope.** `platform-api` and `platform-jobs` stopped together for 120 min (marketplace role). Passport, provider, pharmacy, lab, caddy stay up.
- **Preconditions.** Section 3.3 complete; A-dry (15 min, same steps) passed; mailbox notice posted at least 4 h before; both tenants seeded; baseline probe table captured; outbox PENDING count recorded; memory headroom confirmed (stopping the marketplace frees about 640+512 MB).
- **Injection.** Arm dead-man for 135 min. `docker stop -t 30 $(ctr platform-jobs) $(ctr platform-api)`. Keep a second variant for A-dry: P2 pause (hang) for 10 min to exercise timeouts and the breaker.
- **Probes** (every 10 min, plus continuous light traffic on `DRILL-ORG-B`; run by the extended drill script from the host or from CI via the CDN, synthetic users only):

| Surface | MUST WORK | MUST FAIL EXPLICITLY (4xx/5xx with stable code, never 200) | MUST NEVER |
|---|---|---|---|
| Provider login (Passport up) | Passport token issue; provider service accepts the token (JWKS/issuer from Passport) | n/a | login succeeds for a locked or unknown account |
| Provider directory / widget | provider search, specialties, widget config answer from provider | any provider call that needs a denied handle returns 503 `MARKETPLACE_HANDLE_UNAVAILABLE` | silently skip launch policy or trust checks |
| Internal booking and facility scheduling (provider-owned) | directive target: still works. Today UNVERIFIED and expected to fail where `availability.assertBookingOpen` / `passportLaunch.assertAllowed` are called (CODE-READ deny) | 503 with the stable code | a booking marked CONFIRMED without the authoritative policy check; a booking created twice on retry (same idempotency key replays) |
| Patient registration | UNVERIFIED which service owns it on TEST; Passport-side signup works if Identity serves it | marketplace-owned registration returns 502 at Caddy | partial identity row without consent record |
| Prescriptions, invoicing, existing record access | Clinic stack: NOT on this compose host (UNVERIFIED where Clinic TEST runs); mark N/A and test in the Clinic TEST environment in a second window, or by the Clinic's own contract suite | | |
| Pharmacy sales, inventory | `pharmacy-api` sale and stock adjust work (no peer URL to platform in compose, CODE-READ; AUTH oidc via Passport) | | stock decrement lost or doubled |
| Lab results | `lab-api` result entry and read work | | result attached to wrong order |
| Independent payment collection (if Pay is up) | Pay is in the platform image; not independently deployable today (UNVERIFIED); record as N/A, covered by F | | any capture/refund executed twice |
| Patient web / ops console | | non-provider `/api/*` returns 502 from Caddy (CODE-READ) | an HTML 200 with an empty list that looks like "no data" |
| Control plane flags | provider serves LKG snapshot (STALE after 10 min) and keeps ordinary flag values | launch-locked flags stay as last known until 24 h | any flag flips ON because the control plane is unreachable |
| Durable intents (port outbox, owner-access outbox) | queued rows PENDING/FAILED with same idempotency key, no row DEAD within 120 min is the goal | | row lost; compensation applied twice |

- **Expected recovery behaviour.** After `docker start`, platform-api migrates on boot (no-op), reports healthy within the 90 s start period; breaker half-opens within 15 s; outbox drains; provider returns to `degraded:false`.
- **Abort.** Section 3.4, plus: provider memory above 90% of 384 MB, provider restart loop, or any DEAD intent before minute 60 (record, continue only if the abort owner agrees; the outbox finding is the point of the run).
- **Recovery.** `docker start $(ctr platform-api)`, wait healthy, then `docker start $(ctr platform-jobs)` (it `depends_on` api healthy); cancel dead-man; release locks.
- **Evidence extra.** Per-10-minute probe table, outbox counts by status over time, count and age of DEAD, provider breaker state, the first and last `MARKETPLACE_HANDLE_UNAVAILABLE`.
- **Cleanup.** Remove `DRILL-` data created during the window through the app APIs; stop heartbeat; delete `fi-revert` unit.
- **Recovery verification.** Section 3.6 plus: DEAD intents replayed or explicitly listed; duplicate check query (count of bookings/payments per idempotency key equals 1) on synthetic ids.
- **Readiness.** PARTIAL (finding 2). Run as an observational A-dry first to produce the table of which rows hold today; the full 2 h pass criteria need: provider-side local availability and launch-policy read model with signed LKG; a replay endpoint for DEAD intents; Clinic TEST wiring for prescriptions/invoicing.
- **Synthetic data.** Section 3.7; plus 2 prescriptions and 2 invoices in the Clinic TEST stack if available.

### B. Provider Services offline
- **Scope.** `platform-provider` stopped (P1), then a second pass with P2 pause (hang). Marketplace, Passport, pharmacy, lab up.
- **Preconditions.** 3.3; 20 min window; `DRILL-ORG-A` slots seeded; the drill script baseline passes.
- **Injection.** Dead-man 30 min; `docker stop -t 30 $(ctr platform-provider)`; then `docker start`, wait ready, `docker pause` for 5 min, `unpause`.
- **Expected.** MUST WORK: marketplace ready (`/health/ready` never consults the peer), marketplace search answers from last-known-good copy with `degraded: true` and an `as-of` marker; unseen query returns empty and marked (CODE-READ doc section 5; FIXTURE_TESTED locally). MUST FAIL EXPLICITLY: all provider-owned paths at Caddy (slots, bookings confirm/cancel/reschedule, `providers/:id/view`) answer 502 after about 2 s (`lb_try_duration 2s`), under pause answer within the timeout, not hang. MUST NEVER: a booking confirmation, a slot list or availability count that is not marked degraded; a `CONFIRMED` state written by marketplace without the provider; stale availability presented as live; a retry creating a duplicate booking after recovery (same key must replay).
- **Abort.** 3.4; 502 rate on marketplace-owned paths above baseline.
- **Recovery.** `docker unpause`/`start`; wait `/api/v1/health/ready` (start period 90 s).
- **Evidence.** Caddy status histogram per path class; search response `source/degraded` fields; list of booking-port calls from marketplace during outage; DB check that no booking in `DRILL-ORG-A` changed state during the window.
- **Cleanup/verification.** 3.6; booking counts for DRILL tenants equal pre-window except those created before the fault.
- **Readiness.** YES. Gap to assert, not assume: which marketplace screens show availability and whether each marks staleness (UNVERIFIED).

### C. Control Center offline
- **Scope.** Two halves. C1 outage of the control plane while everything else runs. C2 snapshot expiry (bounded staleness and cold start).
- **Finding.** C1 cannot be separated from A on TEST today (finding 3). Options, in order of preference: (i) take C1 evidence from A's window (provider `cacheState` STALE, flags unchanged, launch-locked flags not flipped); (ii) point the provider's control-plane URL at a fault proxy (requires an env change, therefore a deploy slot and a code/config change, not a fault-only action); (iii) host firewall rule limited to provider to platform-api port 4000 for `/flags/snapshot` is not possible at L4 (same address and port as handles), so not used.
- **C2 injection.** P4: throwaway container of the provider image already on the host with `KIORLY_FLAGS_MAX_STALE_MS=120000`, no published port, `JOBS_ENABLED=false`, all SERVE flags false, `--memory 256m`, pointed at a snapshot double (a `caddy respond` container returning a pre-signed fixture, signed with a drill key, not the real product key). Steps: FRESH, stop the double, wait 10 min STALE (use `DEFAULT_STALE_MS` as is), wait past 120 s EXPIRED: launch-locked flag evaluates OFF, ordinary flags keep last values; kill the container and start again with the double down: COLD fails closed for every flag; start double with a tampered signature: ignored. Memory check first: only if available memory above 700 MB, else run the same steps in the local harness (the consumer takes an injected clock and fetch, CODE-READ, so it is unit-testable).
- **MUST NEVER.** fail-open (any flag ON because no snapshot), accepting an unsigned or wrong-product snapshot, enabling an MFA-gated or LAUNCH_LOCKED flag.
- **Abort/Recovery/Cleanup.** `docker rm -f kx-fi-*`; no production container touched.
- **Evidence.** `/health/service` `cacheState`, `refreshFailed`, `consecutiveFailures`, `servedStaleReads`, held-off counter.
- **Readiness.** C2 YES (harness first, TEST container optional). C1 needs a config change or rides on A.

### D. Messaging offline
- **Scope.** Notification/OTP/reminder sending unavailable; core healthcare operations continue; no loss, no duplicates.
- **Finding.** Messaging is an in-platform module (no messaging container in compose); TEST Passport runs mock messaging that writes codes to the log (otp-guard comment, CODE-READ), so there is no real outbound endpoint to fail. The `notify.send` port op is durable via outbox (CODE-READ doc section 2; wired state after DS-3 UNVERIFIED in current code: marketplace `apps/api/src/messaging` source not found in what was listed, only whatsapp spec).
- **Injection (once a double exists).** Messaging provider channel pointed at a `caddy respond` double (P4, 16 MB); P1 stop the double for 30 min; second pass P2 pause to test timeouts; third pass returns 500 for 10 min then 200.
- **Expected.** MUST WORK: booking, login by existing session, pharmacy, lab. MUST FAIL EXPLICITLY or DEFER: OTP issuance shows a clear "message could not be sent" without revealing the code; non-urgent notifications deferred into the outbox with business dedupe key. MUST NEVER: duplicate sends after recovery (count at the double: each dedupe key delivered once), infinite retry (DEAD after 8, visible), a retry storm (rate of attempts bounded with backoff and jitter, verify from double's request log), core request blocked by messaging latency (p95 of core endpoints within baseline plus tolerance).
- **Evidence.** Double's request log (ids only), outbox status counts, core endpoint latency during outage.
- **Abort/Recovery.** 3.4; start the double; wait drain; verify exactly-once at double.
- **Readiness.** NO today: needs the channel base URL configurable per environment for a TEST double (channel config layer exists per memory note, UNVERIFIED for TEST) and a confirmed outbox path for non-durable sends. Run first in CI/local with the double.

### E. AI offline
- **Scope.** AI gateway provider unreachable, slow, or quota exhausted; non-AI path continues.
- **Code.** `ai-gateway.service.ts` (CODE-READ lines 37-48, 104-120): outbound OpenAI calls have 10 s and 15 s timeouts; a flag off, missing AI consent, `QUOTA_EXCEEDED`, or `PROVIDER_ERROR` all set a `fallbackReason` and fall back.
- **Injection.** (1) If TEST has no AI key, the "provider offline" state already exists: assert the fallback with reason and no 5xx. (2) With a key present (UNVERIFIED): P3 `REJECT` from `platform-api` IP to the AI vendor address is not stable (CDN IPs); use an AI double (P4) returning delay 20 s and 500, with the gateway base URL set (config hook UNVERIFIED).
- **Expected.** MUST WORK: all core flows; AI-assisted endpoints return the documented fallback with `fallbackReason` and HTTP 200 or a clear 503, within about 16 s worst case; no AI blocking of booking or clinical save. MUST NEVER: AI call without consent (check `NO_AI_CONSENT`), PHI sent anywhere but the double (double logs only hashes), unbounded retries, charging quota for failed calls (UNVERIFIED).
- **Abort/Recovery/Cleanup.** 3.4; remove the double.
- **Readiness.** PARTIAL: assertion of fallback today if no key; double wiring needs a config hook.

### F. Payment provider offline
- **Scope.** PSP unreachable or returning errors during checkout, deposit, capture, refund, webhook.
- **Safety.** No live financial action; no real PSP, not even vendor test keys, until the founder money gate is explicit (system rule and directive section 3). Use a PSP double only.
- **Injection.** PSP double (P4) switched through: refuse, 30 s hang, 500, then recovery with delayed duplicate webhook.
- **Expected.** MUST WORK: booking without payment where policy allows, existing bookings visible. MUST FAIL EXPLICITLY: checkout/deposit shows "payment unavailable" with a stable code; intent stays in a pending state. MUST NEVER: a booking marked paid or confirmed without PSP confirmation; double charge or double refund (double counts calls per idempotency key: exactly 1 after recovery); capture/release/refund lost (durable ops go to outbox `svc.port.pay.<op>` and retry with the same key, DEAD after 8, visible); webhook replay applied twice.
- **Evidence.** Double's per-key counters, intent state table counts, outbox statuses.
- **Readiness.** NO: (a) at 19 Dec the money commands were 501 NOT_WIRED by design (`SERVICE_SEPARATION_RUNTIME.md` section 2; later DS-3 note says wired, current state UNVERIFIED); (b) PSP base URL hook unverified; (c) founder gate. First step is a code read and a local harness run; TEST run only after the money gate allows doubles.

### G. Identity/Passport offline
- **Scope.** `passport` stopped (P1) 15 min, then paused (P2) 5 min. Caddy `@passport` returns 502 for `kiorex.passport`.
- **Preconditions.** 3.3; notify e2e owners (OTP-from-log suite); users already logged in on tenants A and B hold valid tokens.
- **Expected.** MUST WORK: requests with a still-valid token continue if the verifier caches signing keys; pharmacy/lab/provider/marketplace with valid tokens (JWKS/introspection caching behaviour UNVERIFIED: the `jwks` grep in marketplace `apps/api/src` returned no hit, so verification code lives in a shared package not read). MUST FAIL EXPLICITLY: new login, OTP, refresh, signup return 502/503 from edge; services that must introspect return 401/503 with stable code. MUST NEVER: fail-open (accepting an unsigned or unverifiable token), a new token minted elsewhere, a session from tenant A reaching B, cached authorization surviving a revoke after the documented bound.
- **Abort.** 3.4; Passport restart loop (it depends on `otp-guard` completing and postgres).
- **Recovery.** `docker start`, wait healthy (start period 60 s); `otp-guard` is one-shot and not re-run by start of an existing container.
- **Evidence.** Per-service result for valid-token requests at T+1, T+10, T+15; token expiry time to compare; Caddy status for the passport service id.
- **Readiness.** YES. Pre-read the token verification code to set the expected row for "valid token during outage".

### H. Tenant overload
- **Scope.** Synthetic tenant `DRILL-ORG-A` generates load on one provider-zone endpoint and one marketplace endpoint; tenant B is the canary.
- **Injection.** Ramped client load from a runner (not on the host): 5, 10, 20 RPS steps of 3 min against slot search and booking holds for A; B at constant 1 RPS. Hard cap: never above the step where host available memory falls below 400 MB or CPU steal/iowait is sustained; stop at first of: B p95 more than 2x baseline, any 5xx for B, or A reaching 20 RPS.
- **Expected.** MUST WORK: B within tolerance (latency up to 1.5x, zero errors). MUST FAIL EXPLICITLY: A over its limit receives 429 with `Retry-After` (a per-tenant limit is the target; not found in what was read, UNVERIFIED). MUST NEVER: B errors from A's load via a shared DB pool, shared event loop, or shared outbox; a global lockout; unbounded queue growth.
- **Evidence.** Per-tenant latency percentiles, 429 count, DB connection count, container CPU/memory, outbox lag.
- **Readiness.** MEASUREMENT ONLY. Expect to find the shared pool as the bottleneck (not claimed; to be measured). Pass criteria need per-tenant concurrency/rate limits and pool isolation (code). Overlaps AH-F2 (capacity); keep H to isolation, not capacity numbers.

### I. Region failure (synthetic topology)
- **Scope.** Model two regions R1 (home of tenant X) and R2 (home of tenant Y) and an outage of R1.
- **Finding.** TEST has one host and one database; no region routing, home-region pin, or residency enforcement was found in compose or the Caddyfile. Spinning a second TEST host is a paid resource (option C in the separation doc, about 2 to 15 USD a month, an ESTIMATE) and needs founder approval; not assumed.
- **Method (no new infra).** Harness-level simulation: two logical regions as two sets of in-process service instances against separate private databases in CI or locally (reuse the drill's local mode with two database URLs), a region router double keyed by tenant home region, then take R1 down.
- **Expected.** Tenants homed in R2 unaffected; tenants homed in R1 fail explicitly (503 with region code), never silently served from R2; no cross-region write of data pinned to R1 (residency), no split-brain on idempotency keys, global identity unaffected or degraded explicitly; recovery reconciles outboxes without duplicates.
- **Readiness.** NO: requires a tenant-to-region model (code/design, directive section 17). Deliver the harness spec and failing-by-design assertions now; TEST run waits.

### J. Package or source repo unavailable
- **Scope.** GitHub, npm, or the pinned library sources unreachable.
- **Runtime half (TEST, no injection needed beyond observation).** Show the running host does not depend on them: `kx-deploy.sh` pulls images from `KX_REGISTRY` (ECR) only (CODE-READ line 38). Test: deny host egress to GitHub/npm CIDRs is not required; instead read-only evidence that no running container has a GitHub/npm dependency (process list, no outbound connections to those hosts in a 30 min `ss -tn` sample). Optionally during experiment A confirm services never fetch packages.
- **Build half (scratch, not TEST, not CI).** On a local clean Docker build with the provider repo at its pinned commit: run `docker build` with network to the pinned library sources blocked (`--network none` after a primed cache for the control run, and without cache for the failing run). Expected: build fails fast with a named missing pinned library, never silently falls back to a floating version; with the cache or a mirror it succeeds and produces the same image digest content (provider `Dockerfile` line 1 says network is needed, `libs.lock.json` pins). MUST NEVER: unpinned or unverified fallback; a deploy proceeding with a half-built artefact (see memory: bare `npm pack` shipped a partial dist once).
- **Abort.** None on TEST (no fault). Local: none.
- **Readiness.** YES for runtime half; build half is a local experiment. Do not trigger workflows. Owner of a fix (artifact mirror/vendored tarballs) is the build-independence track (directive section 12, AH-B6).

### K. Mixed service versions
- **Scope.** Marketplace at tag N, provider at tag N-1 and vice versa; shared DB; ports contract.
- **Injection.** Through the existing release path: `kx-test-release` with `platform-provider=<previous tag>` only (the release env is upserted per tag, CODE-READ doc section 3) and a rollback to the original tag at the end. This is a real TEST deploy: it needs the S3 lock via the workflow itself (do not hold the lock manually in this scenario) and a deploy slot approved in the mailbox.
- **Preconditions.** Previous provider tag exists in ECR (`<sha8>-provider-svc` or `<sha>-provider`); a diff of Prisma migrations between the two tags is additive only (check before, from git, no DB write); disk guard passes with room for one image pull (the pull is the risky disk step: need above 8 GiB free).
- **Expected.** MUST WORK: signed port calls across versions (contract tests per port, unknown fields ignored); both services `ready`; booking read/write drill probes. MUST FAIL EXPLICITLY: an op or schema field unknown to the older side answers a stable 4xx/501 (CODE-READ: not-wired is definitive and not counted for the breaker). MUST NEVER: the older service writing rows the newer cannot read; a destructive migration reaching a service still running old code; breaker opening forever from a 4xx.
- **Abort/Recovery.** If either `ready` fails 3 consecutive checks: re-release the original tag (`kx-deploy.sh --rollback` re-applies `releases/previous`).
- **Evidence.** Both image tags, port contract result, probe table, migration list.
- **Readiness.** YES, but it spends a deploy slot; run after L, B, G and not in the same window as A.

### L. Optional product unavailable (generic double; Aesthetics excluded)
- **Scope.** Stop `dental-api`+`dental-web` and separately `radiology-api`+`radiology-web` (the only optional products in compose; dormant `orthanc` ignored). A generic double (P4 `caddy respond`) can stand in for a product that is not deployed.
- **Injection.** P1 stop, 15 min each; dead-man 25 min.
- **Expected.** MUST WORK: everything else (marketplace, provider, passport, pharmacy, lab); Caddy routes for other service ids unaffected. MUST FAIL EXPLICITLY: requests with service id `kiorly.dental` or `kiorly.radiology` get 502 at Caddy; marketplace screens that embed the product show an explicit "unavailable" (UNVERIFIED which). MUST NEVER: a core request errors or slows because an optional product is missing; referral from core to dental is dropped silently (the dental doc says an imaging referral waits as PENDING_REFERRAL; verify the same for outage).
- **Evidence.** Caddy status per service id; core p95 unchanged; referral queue state.
- **Readiness.** YES. First confirm which profiles the current release enables (`docker ps`); skip a product that is not running. Do not start Aesthetics.

## 5. Risks

- A 2 h hold of the S3 lock blocks every repo's TEST deploy for the window; the heartbeat and mailbox notice are mandatory. If the heartbeat dies the 40 min stale rule lets another deploy start mid-fault; the host flock is the second barrier.
- A stopped container is restarted by any release apply (`up -d`): the host flock must be held, and the poll timer will log exit 75 repeatedly (benign).
- Memory: the provider JOBS_ENABLED=true and debug logging on `platform-api` (override `LOG_LEVEL: debug`) increase log volume during retries; json-file is capped 10 MB x 3 per container, bounded.
- `docker pause` of a service with held DB connections can pin Postgres connections until timeout (max_connections=120): watch connection count during B/G pause variants.
- Evidence containing identifiers: restrict to `DRILL-` ids; no env values, no tokens, no OTP codes (the mock Passport logs them, so filter log extracts).
- Tenant isolation proof depends on an unverified canary; H risks degrading the shared host, hence the hard caps.
- Public repos: this design contains no vulnerability details, but the results file should live in the private findings repo if it names weaknesses.
- Experiments that expose real gaps (fail-closed provider, DEAD intents, no per-tenant limits) will show red results; the pass criteria in this design are the directive's target, and today's red rows are findings, not harness bugs.

## 6. Recommended next actions

| # | Action | Owner (proposed) | Priority |
|---|---|---|---|
| 1 | Extend `kiorly-marketplace/scripts/service-failure-drill.mjs` with `--scenario` (A,B,G,L first), a lock+heartbeat+dead-man wrapper, `fi-revert.sh` on the host, off-host evidence streaming. Do not write a second tool | claude (G-L) with deepseek (A-F) | P0 |
| 2 | Write and merge the TEST fault-window protocol (claims row, mailbox type, lock heartbeat) into the TEST ops doc; confirm no active workflow can take the lock during A | coordinator | P0 |
| 3 | Run order L, B, G, A-dry in one week, A after the provider read-model decision; label results `DEPLOYED_TEST` only after real runs | claude / deepseek | P0 |
| 4 | Code: provider-side local read model (availability, launch policy) with signed LKG and explicit staleness, so A's "internal booking must work" can pass | provider-services owner | P0 |
| 5 | Code/config: separately addressable control-plane URL (or fault proxy) so C1 is isolable; config hooks for messaging, AI, PSP base URLs pointing at doubles on TEST only | marketplace + workspace owners | P1 |
| 6 | Code: DEAD-intent replay/reconcile endpoint; confirm backoff total exceeds 2 h or document the bound | marketplace owner (DS outbox) | P1 |
| 7 | Code design: per-tenant rate/concurrency limit and pool isolation (H); tenant-to-region model (I) | architecture track (sections 16, 17) | P1 |
| 8 | Read the token verification path (JWKS/introspection caching) to fix G's expected row before the run | claude | P1 |
| 9 | Generic double image: a tiny script-controlled stub (status, delay, counters per idempotency key) built from the existing `caddy:2-alpine` or a Node script in the drill tool, no new image pull | claude | P1 |
| 10 | Seed and cleanup script for `DRILL-` synthetic data through app APIs | deepseek | P1 |

## 7. Open questions

1. Where do Clinic, prescriptions and invoicing run in TEST (a second host or stack)? Directive A lists surfaces that are not in this compose project.
2. Is the control-plane URL the same address as the marketplace handles (`platform-api:4000`) in `platform.env`? (Value deliberately not read.)
3. Which profiles are active in the current release (dental, radiology, pacs, jobs, services)? Needs `docker ps` on the host.
4. Is `scripts/kx-test-smoke.mjs` strictly read-only so it can serve as the recovery check?
5. What are the outbox backoff base and cap, and is 8 attempts longer than 2 h?
6. Which provider booking operations call the `deny` handles, and are any internal-only bookings routed around them?
7. Does TEST have any AI key or messaging provider credentials configured, or is everything already in mock mode?
8. Does the founder accept a PSP double for F, and is a second paid TEST host for I acceptable, or is harness-only enough?
9. Is the one-window-per-day cadence acceptable to other agents using TEST, or is a standing weekly fault window preferred?
10. Who owns `fi-revert.sh` and the SSM document permissions for the experiment (host root via SSM is needed for `iptables` and `systemd-run`)?
