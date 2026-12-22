# Phase 2 P4 row 1 — drill G07 honest-unavailable spec (provider down, marketplace browses) (2026-12-22)

> **Status:** **BUILT (spec only) — G07 is NOT executed; NO G07 PASS is claimed.** Companion baseline is **VERIFIED_TEST (baseline only)**. **As of:** 2026-12-22T12:06Z (16:06 GST) · **Branch:** `deepseek/p4-g07` · **Base:** `abcef231` · **Worktree:** `_worktrees/kiorly-clinic/deepseek-p4-g07` · **Scope:** AWS TEST only; synthetic data only.
>
> **One-line key result:** G07 is a **post-trigger** drill. It is valid only after `SEPARATION VERIFIED on TEST | evidence` with `PROVIDER ZONE REMOVED | sha` and `provider routed on TEST` and a preflight-confirmed routed provider. With **`kx-test-platform-provider-1` stopped via the existing SSM method**, every provider-only route family must answer an **honest 5xx error with no fake 200/business data**, while every marketplace-owned browse route must keep answering **200 from the marketplace container** (plan names `kx-test-platform-api-1`; live preflight must confirm the actual handler/container; marketplace main `78a453b4` routes the default handler to `platform-marketplace:4010`). Attribution is per-container **eth0 rx/tx counters** via `docker exec <container> cat /proc/net/dev` over cache-busted bursts (N=10, `x-cache: Miss from cloudfront`). Restore provider via SSM, confirm build unchanged, then the **coordinator** records the gate row.
>
> **Live read-only baseline (this task, TEST build `78a453b4aebfede3f0f10e0f4e1c3fadce17c975`):** marketplace-owned `GET /api/v1/me/profile` (synthetic patient Bearer) → **200, 376 B, `x-cache: Miss from cloudfront`**; `GET /api/v1/availability/decision?market=EG` (public) → **200, 170 B, `x-cache: Miss from cloudfront`, `cache-control: no-store`, observed state `LIVE` / `bookingOpen: true`**. Recorded in `_docs/service-separation/phase2-p4-g07-browse-baseline-2026-12-22.json`. **Correction to the plan's example:** under the marketplace main (`78a453b4`) generated route map, **`GET /api/v1/bookings?limit=1` is provider-routed** (`@provider_unresolved` → `platform-provider:4020`, 3 unresolved entries: `bookings`, `bookings/:`, `providers/:`). It returned 200/9601 B now with both services up, but it is **NOT a marketplace-owned browse probe** and must not be used as the expected-200 family in the drill.

## 0. Method, evidence labels and limits of this document

- **Task:** Phase 2 plan §7 P4 **Start-now row 1** — write the G07 honest-unavailable drill spec and record the marketplace-owned browse baseline on TEST now. Row 1 has no drill execution and no container/SSM action.
- **What was done:** read [`phase2-plan-2026-12-21.md`](./phase2-plan-2026-12-21.md) §7 P4, [`phase2-p4-startnow-prep-2026-12-21.md`](./phase2-p4-startnow-prep-2026-12-21.md) §5.1, [`phase2-p4-g08-g12-runbook-2026-12-21.md`](./phase2-p4-g08-g12-runbook-2026-12-21.md) conventions, [`attribution-method-investigation.md`](./attribution-method-investigation.md), [`g06-business-addendum-2026-12-21.md`](./g06-business-addendum-2026-12-21.md), [`test-verification-matrix-2026-12-21.md`](./test-verification-matrix-2026-12-21.md), and read-only workspace drill material (`kiorly-workspace` worktree `deepseek-drills-g07` @ `441fdb01`, `origin/main` `014e75f2`: DS-1 README, TEST-RUNBOOK, `specs/g07.json`, `evidence/G06-*.json`, `evidence/G07-20261220T1640Z.json`).
- **Follow-up code/route check (read-only):** marketplace worktree `_worktrees/kiorly-marketplace/agent-psvc-s4` @ origin/main `78a453b4aebfede3f0f10e0f4e1c3fadce17c975` (the TEST build commit, PR #466): `apps/api/boundaries/service-route-map.json`, `infra/kx-test-services/Caddyfile.services.snippet`, `apps/api/src/availability/availability.controller.ts`. No marketplace worktree was modified.
- **Live checks made (read-only):** `GET https://admin.test.kiorly.com/build-id.json` (twice; unchanged `78a453b4…`, `builtAt 2026-12-21T20:45:21.172Z`); synthetic patient mock-SMS login helper `node /tmp/g09-login.mjs +201000001001` (token 200, roles `["patient"]`, amr `["otp"]`, exp 12:18:30Z; token never written to docs); GET probes against `https://api.test.kiorly.com` listed in the baseline JSON. **No SSM call, no docker stop/start, no flag read/flip, no data write, no product code change, no AWS mutation.**
- **Evidence labels only:** `BUILT`, `FIXTURE_TESTED`, `MERGED`, `DEPLOYED_TEST`, `VERIFIED_TEST`, `BLOCKED`, `UNVERIFIED`. This document = **`BUILT`** (spec). Baseline JSON = **`VERIFIED_TEST` (baseline only)**. G07 drill = **NOT_STARTED / BLOCKED** (not executed). **No G07 PASS claimed here.** The coordinator alone records the gate row.
- **As-of caveat:** gate states and announcements below are read from docs (plan as-of `2026-12-21T19:37Z`; prep as-of `2026-12-22T02:32 GST`; mailbox read through `20261222T0030Z`). Only `build-id.json` and the baseline GETs were re-verified live in this task. If a later ledger/announcement supersedes them, the later source wins.
- **Gate-name collision:** drill **G07** here is the separation-drill gate (provider down, marketplace browses honestly), **not** KFB acceptance G07.

## 1. Gate definition, scope and current recorded state

| Source | Wording / expectation | Answerer / stop set | State recorded |
|---|---|---|---|
| Plan §7 P4 G07 (line 196) + rows 1/4 (`2026-12-21T19:37Z`) | Stop `kx-test-platform-provider-1`; provider-only routes through `api.test.kiorly.com` answer an **honest unavailable state (5xx with error body, no fake 200)**; **marketplace-owned browse routes keep answering 200** from `kx-test-platform-api-1`; attribution by eth0 counters + container state; restore and confirm build unchanged. | stop `kx-test-platform-provider-1` only; provider-only → provider stopped; marketplace browse → marketplace container | row 1 start-now prep; row 4 After SEPARATION VERIFIED. Gate ledger 21 Dec 05:26Z **G07 BLOCKED** (depends G02+G05). |
| DS-1 `platform/test/separation-drills/specs/g07.json` (`kiorly-workspace` @ `441fdb01`) | "Provider Services down while Marketplace browses and shows honest unavailable states": search/directory from read model (stale, marked); booking and quote show "unavailable, retry"; growth/content/reviews keep working; recover and reconcile clean, no false confirmations or duplicate writes. Precondition includes two independently deployable services + read-model projections + TEST hosts. Status **BLOCKED**. | Provider Services stopped; Marketplace keeps browsing | Spec status `BLOCKED`; blocker: read-model projections not in place; second service not deployed at spec time. |
| DS-1 `G07-20261220T1640Z.json` (only G07 artifact, 20 Dec) | Health-level only: six provider product containers stopped → 502; marketplace health 200; `availability/decision?market=EG` 200; restored; build unchanged. Verdict **PARTIAL**; `notExercised` read-model/booking/growth/reviews/recovery. | six provider product containers | **PARTIAL**, not PASS; build `afcf0ffe…`. |
| G06 business-level precedent (21 Dec) | With `kx-test-platform-api-1` stopped, provider-routed `GET /api/v1/specialties` (200, 2813 B) and `GET /api/v1/care-types` (200, 479 B) stayed 200; per-container eth0 counters attributed them to `kx-test-platform-provider-1`; control `/api/v1/health/ready` answered by `kx-test-platform-api-1`. | provider vs marketplace api | PARTIAL (gated flows blocked by `PROVIDER_SITES_ENABLED`); attribution method **VERIFIED_TEST** (read-only). |

**Scope note (must be locked with the coordinator before the run):** Phase 2 row 4's operative acceptance is the **route-family** drill above (provider-only honest 5xx; marketplace-owned browse 200; attribution; restore; build unchanged). The older DS-1 spec additionally requires read-model projections ("stale, marked"), a booking/quote "unavailable, retry" flow and recovery/reconciliation — none of which is shown by this route-family drill and which are **not in place** per prep §5.1. This spec's PASS criteria cover the Phase 2 row 4 scope only. If the coordinator locks the full DS-1 `expectedBehaviour` as required, G07 cannot PASS on this drill; record **PARTIAL/BLOCKED** with the unmet items and do not inflate to PASS.

**Trigger/precondition state (from docs; not met at plan/prep time):** `SEPARATION VERIFIED on TEST | evidence` **not posted**; `PROVIDER ZONE REMOVED | sha` and `provider routed on TEST` **not announced**; ledger G07 **BLOCKED**; only G07 artifact is health-level **PARTIAL**. **Therefore G07 is NOT executed and this document claims no G07 PASS.**

## 2. Preconditions — all must be true at preflight or STOP (BLOCKED, no injection)

| ID | Precondition | How verified read-only at preflight | If missing |
|---|---|---|---|
| G07-P1 | Trigger **`SEPARATION VERIFIED on TEST | evidence`** posted with evidence ref | re-read mailbox/plan/ledger; record exact mailbox filename/evidence ref/time in artifact | STOP → `verdict: BLOCKED`, no injection |
| G07-P2 | **`PROVIDER ZONE REMOVED | sha`** and **`provider routed on TEST`** posted/verified; marketplace build no longer serves provider zone | re-read mailbox/git; record sha + refs; confirm the deployed marketplace commit corresponds to the announced zone-removed build; pre-injection probe confirms provider-only route is served by provider, not marketplace | STOP → `BLOCKED` (drill invalid while marketplace still answers provider routes) |
| G07-P3 | TEST preflight **READY**; build-id is 40-hex and recorded before/after | `curl -s https://admin.test.kiorly.com/build-id.json`; `node platform/test/separation-drills/test-preflight.mjs --gate G07 --expect <buildId> --json` (exit 0 = READY, exit 2 = BLOCKED) | STOP → `BLOCKED` |
| G07-P4 | **Routed provider is live on TEST**: pre-injection baseline shows provider-only routes answered by provider container and marketplace-owned routes answered by marketplace container (eth0 bursts) | in-window preflight read-only baseline (§6 step 1) | STOP → `BLOCKED`; do not stop a container to "see what happens" |
| G07-P5 | Live stack/routing facts recorded: `docker ps` names/images/status for `kx-test-platform-provider-1`, `kx-test-platform-api-1`, `kx-test-platform-marketplace-1` (if present), caddy; live `/opt/kx/releases/current/Caddyfile` handler/upstreams; resolve the actual marketplace-owned container behind the default handler | read-only SSM (`docker ps`, `docker exec ... cat /proc/net/dev`, read Caddyfile; never paste raw error logs) | STOP if missing/ambiguous → `BLOCKED` |
| G07-P6 | **Coordinator-approved outage window**, one drill at a time, stop set **exactly** `kx-test-platform-provider-1`, restore owner/plan recorded, no concurrent deploy/drill | mailbox/window ref; check no active deploy or other drill | STOP → `BLOCKED` |
| G07-P7 | **Scope lock**: coordinator confirms Phase 2 row 4 route-family scope (or DS-1 full scope), route list, expected statuses/answerers, and gated-flow handling | mailbox ref recorded | if scope conflicts unresolved → `BLOCKED`; if DS-1 full scope locked → record unmet read-model/booking items `BLOCKED/PARTIAL`, not PASS |
| G07-P8 | Synthetic patient session current, synthetic data only, no MFA/TOTP role | `node /tmp/g09-login.mjs +201000001001` immediately before run (token 15 min; never print token/OTP); only phone `+201000001001` | refresh; if TOTP required → STOP/BLOCKED, no bypass |
| G07-P9 | SSM path ready: account `990597228737`, region `eu-central-1`, instance `i-0823d9ef0bcda4a52`, document `AWS-RunShellScript`, POSIX `/bin/sh`; record every CommandId | `aws ssm describe-instance-information`/SendCommand response; `get-command-invocation` output (read-only preflight uses only `docker ps`/`docker exec ... cat /proc/net/dev`/read Caddyfile) | STOP if SSM unavailable → `BLOCKED` |
| G07-P10 | No flags/config edited; founder gates unchanged (`PROVIDER_SITES_ENABLED`, `platform.i18n_fr/es`, `LAUNCH_LOCKED`, MFA/TOTP; feature gates observed OFF stay OFF); #465/provider/package PRs untouched; no production/Huawei/real data | record flag states observed read-only if needed; no writes | any flag/gate issue → STOP, record `BLOCKED` with gate id |
| G07-P11 | Evidence template ready; artifact path `_docs/separation-drills/evidence/G07-<utc>.json` (kiorly-workspace); `skipped` empty rule; coordinator records gate row | template §7 below | do not write a PASS artifact without all checks |

## 3. Route families, expected statuses and expected answerers

Route classification is from marketplace **origin/main `78a453b4aebfede3f0f10e0f4e1c3fadce17c975`** (the TEST build commit): `apps/api/boundaries/service-route-map.json` = 2,333 routes, 1,128 marketplace, 410 provider, 795 shared, **72 provider rules**, **3 unresolved** `["bookings","bookings/:","providers/:"]`; `infra/kx-test-services/Caddyfile.services.snippet` routes `@provider_paths` → `platform-provider:4020`, `@provider_unresolved` (`/api/v1/bookings`, `/api/v1/bookings/*`, `/api/v1/providers/*`) → `platform-provider:4020`, and **every other path** → `platform-marketplace:4010`. The live Caddyfile must still be read read-only at preflight (G07-P5); if live routing differs, record it and resolve with the coordinator before injecting.

### 3.1 Expected matrix

| Family | Route candidates (via `https://api.test.kiorly.com`) | Auth | Route class (source) | Expected status with provider UP (pre-injection) | Expected status with provider STOPPED (injection) | Expected answerer with provider stopped |
|---|---|---|---|---|---|---|
| **A — provider-only** | `GET /api/v1/specialties` (cache-bust `?cb=`), `GET /api/v1/care-types` | public | provider rule (`^/api/v1/(…|specialties|care-types|…)(/.*)?$`); 21 Dec attribution confirmed provider answered | 200, 2813 B / 479 B (reference; re-baseline in window) | **honest 5xx (502/503/504 as observed) with non-empty error body; no 2xx, no fake 200, no business data** | **none** — `kx-test-platform-provider-1` state `Exited`; the gateway/edge returns 5xx because the provider upstream is gone. **No marketplace container may answer this path** (marketplace eth0 tx ≈ quiet drift on the burst; a marketplace/fallback answer is an answerer mismatch/finding). |
| A — provider-only (additional optional routes; include only if included in the locked route list) | `GET /api/v1/providers/{id}/view`, `GET /api/v1/providers/{id}/slots?typeId=...` (synthetic provider `cmwz8mp23000943l885zkhuqr`, typeId `cmwz8motm000343l8hkjeqsnp`), `GET /api/v1/search`, `GET /api/v1/me/care/bookings` | public / Bearer for `me/care/bookings` | provider rules (`providers/[^/]+/view`, `providers/[^/]+/slots`, `search`, `me/care/bookings`) | must return expected 2xx in pre-injection baseline or be excluded from PASS route list; record actual status/size | same honest 5xx rule as above | none (as above) |
| A — **NOT marketplace-owned** | `GET /api/v1/bookings?limit=1` (synthetic patient Bearer) | Bearer | **provider-routed** via `@provider_unresolved` (`bookings`, `bookings/:`) in marketplace main `78a453b4`; `/api/v1/providers/*` unresolved too | 200 observed 22 Dec 12:03:39Z, 9601 B, 8-item array, `Miss from cloudfront` | expected honest 5xx under the same provider-only rule **if** the locked route list includes it; if a 200 appears after provider stop it is a finding/FAIL, **never** evidence for the marketplace-owned 200 family | none — do not count as marketplace browse |
| **B — marketplace-owned browse** | `GET /api/v1/me/profile` (Bearer) | Bearer synthetic patient | not matched by any provider rule → marketplace default handler (fallthrough) | 200, 376 B observed 22 Dec 12:03:37Z, `Miss from cloudfront`; baseline body sha256 recorded | **200**, expected same status/body size/sha256 as in-window baseline (or documented dynamic field change), `x-cache: Miss from cloudfront` on cache-busted requests; no 5xx loop/fake data | **marketplace-owned container behind default handler** — plan names `kx-test-platform-api-1`; live preflight resolves actual container (marketplace main routes default to `platform-marketplace:4010`, i.e. `kx-test-platform-marketplace-1` if that is the deployed handler). eth0 tx of that container rises ≈ N × (body + headers); provider container state `Exited`. |
| B — marketplace-owned browse | `GET /api/v1/availability/decision?market=EG` (public) | none | marketplace `AvailabilityPublicController` `@Get('availability/decision')` (`apps/api/src/availability/availability.controller.ts` @ `78a453b4`); not a provider rule → default marketplace handler | 200, 170 B, `x-cache: Miss from cloudfront`, `cache-control: no-store`, observed `{market:"EG", state:"LIVE", bookingOpen:true, showProviderCount:true, indexable:true, existingRecordsAccessible:true}` at 12:03:38Z/12:03:52Z 22 Dec | **200**, `x-cache: Miss from cloudfront`, `cache-control: no-store`; values recorded and compared with in-window baseline (state is dynamic; earlier docs recorded `PRELAUNCH`/`bookingOpen:false` on 20–21 Dec — stale docs are not a baseline) | same marketplace-owned container; eth0 tx rises ≈ N × (170 B + headers) |
| **C — control (discrimination check)** | `GET /api/v1/health/ready?cb=…` | none | monolith/marketplace-only control path (not a provider route; 21 Dec attribution: api answered, 18 B) | 200, attributed to marketplace container (21 Dec: `kx-test-platform-api-1` tx +7,710 B over 10 requests) | 200, attributed to marketplace container via eth0; validates that the counter method detects the live marketplace answerer in the same window | marketplace container (same as Family B) |
| **Gated / not passable (record `BLOCKED` with gate id; never bypass)** | `GET /api/v1/public/provider-sites/robots.txt`; `POST /api/v1/bookings` channel `CLINIC_LINK`; provider sites / widget / onboarding; any MFA/TOTP-gated role | — | provider rule / marketplace guarded | observed/docs: 403 `FEATURE_DISABLED` `PROVIDER_SITES_ENABLED` `GLOBAL` (founder gate; flag OFF on TEST) | not exercised as passed; record `BLOCKED` with gate id/key and observed 403 if probed read-only | none — excluded from PASS family; if coordinator locks any as required → gate cannot PASS until founder records the gate |
| **Feature-gated browse candidates (observed 22 Dec; not 200 baseline probes)** | `GET /api/v1/me/organizer/overview` (403 `FEATURE_DISABLED` key `PATIENT_ORGANIZER_ENABLED`); `GET /api/v1/me/care/loops` (403 `FEATURE_DISABLED` key `kiorly.patient_care_hub`); `GET /api/v1/me/passport` (404 observed, not a route) | Bearer | marketplace fallthrough | recorded observed values only in baseline JSON; flags OFF on TEST — **do not flip** | excluded from G07 200 family; record gated `BLOCKED` if relevant | n/a |

### 3.2 Honest-unavailable definition (Family A during injection)

- **Status:** HTTP **5xx** (record the exact code seen per request; typical gateway results are 502 when upstream connection fails, or 503/504). A 2xx is a **FAIL** (fake 200 / marketplace fallback). A 4xx is also not the required "honest unavailable" state — record **FAIL** and escalate as a defect/finding. `3xx` to a success path is a **FAIL**.
- **Body:** non-empty **error** body, not business payload/fake data: e.g. `{"code":"...","message":"..."}` or the gateway's error text. Record `bodyBytes`, `bodySha256`, and a short error code/excerpt only if non-sensitive; do not paste full raw error pages/Caddy logs (they can embed `X-Origin-Secret`). An empty body or a 200-shaped payload fails the "error body / honest unavailable" criterion.
- **Consistency:** all N=10 cache-busted probes per provider-only route in the outage window must satisfy the rule (or the artifact records each observed status and marks any deviation not-ok). No fake 200, no stale cached data served as fresh; cache-busted `?cb=` requests must show `x-cache: Miss from cloudfront` to reach origin for attribution.

### 3.3 Marketplace-owned browse definition (Family B during injection)

- **Status:** HTTP **200** expected on every probe; record exact status/bodyBytes/bodySha256/Date/`x-cache`/`cf-cache-status`/`cache-control` for each. During injection the body must remain the real marketplace-owned response and must not be an error/placeholder/fake data. Compare with the in-window pre-injection baseline; for dynamic values (availability state, profile fields) compare status/shape and record value changes rather than requiring a literal hash match. If the hash changes unexpectedly, investigate and record.
- **Answerer:** marketplace-owned container as resolved in G07-P5. Plan wording expects `kx-test-platform-api-1`; if live default handler is `platform-marketplace:4010` and container `kx-test-platform-marketplace-1` is running, record that actual container as the expected answerer and flag the naming drift to the coordinator. Both marketplace containers (`kx-test-platform-api-1`, `kx-test-platform-marketplace-1`) should be included in preflight/attribution when present so the answerer is never guessed.

## 4. Injection and restore method (existing SSM method; NOT executed in this task)

All commands are **TEST only** on host `i-0823d9ef0bcda4a52` (account `990597228737`, region `eu-central-1`, label `kx-test-host-0`), using `AWS-RunShellScript` (POSIX `/bin/sh`, as used for G06 evidence). Record every `CommandId`, stdout, timestamp. Never run any of these without G07-P1…P11.

**Stop only `kx-test-platform-provider-1`:**

```sh
aws ssm send-command --region eu-central-1 --instance-ids i-0823d9ef0bcda4a52 \
  --document-name AWS-RunShellScript \
  --parameters '{"commands":["sudo docker stop kx-test-platform-provider-1"]}' \
  --comment "G07 drill - stop provider only (TEST, approved window)" \
  --query 'Command.CommandId' --output text

aws ssm get-command-invocation --region eu-central-1 --command-id <COMMAND_ID> \
  --instance-id i-0823d9ef0bcda4a52 --query 'StandardOutputContent' --output text
```

- Confirm via read-only SSM `docker ps -a --filter name=kx-test-platform-provider-1 --format '{{.Names}} {{.Status}} {{.Image}}'` (or equivalent) that **only** the provider is stopped (`Exited (...)`), while `kx-test-platform-api-1` and/or `kx-test-platform-marketplace-1` and caddy remain running. Record `stoppedAt` UTC and image IDs.
- Do not use `docker kill`/`rm`; do not stop marketplace/api/caddy/DB; `docker stop` is the documented G06 method (`sudo docker stop` in G06 evidence; use the live-verified form and record it).
- **While stopped, `docker exec kx-test-platform-provider-1 cat /proc/net/dev` will fail** (container not running). Do not treat that as a counter reading; record container state `Exited` and read the running marketplace container(s) counters around bursts. Record provider counters before stop and again after restart.

**Restore (immediately after probes; same SSM path):**

```sh
aws ssm send-command --region eu-central-1 --instance-ids i-0823d9ef0bcda4a52 \
  --document-name AWS-RunShellScript \
  --parameters '{"commands":["sudo docker start kx-test-platform-provider-1"]}' \
  --comment "G07 drill - restore provider (TEST)" \
  --query 'Command.CommandId' --output text
```

- Wait until provider is healthy/ready; verify container `Up`/healthy, provider-only routes return 200 again with pre-injection status/size/sha256, buildId unchanged, marketplace routes still 200, cleanup list complete. Record `restoredAt` UTC and restore CommandId.
- If restore fails or an unexpected host/build appears: stop probing, escalate to coordinator, record incident and **verdict not PASS**; do not retry-loop destructive actions or roll back schemas (plan row 10 held).

## 5. Attribution method — per-container eth0 counters

Primary method (documented in [`attribution-method-investigation.md`](./attribution-method-investigation.md), method **VERIFIED_TEST** read-only on 21 Dec 16:05–16:06Z; no per-request access log or attribution header exists):

1. **Read inside the container's network namespace** via SSM on the TEST host:
   ```sh
   docker exec kx-test-platform-provider-1 cat /proc/net/dev
   docker exec kx-test-platform-api-1 cat /proc/net/dev
   docker exec kx-test-platform-marketplace-1 cat /proc/net/dev   # if present; read both marketplace containers
   ```
   Use only the `eth0` line; **exclude `lo`** (compose healthchecks call loopback and never touch eth0). After stripping `eth0:`, field 1 = `rx_bytes`, field 9 = `tx_bytes`. POSIX parsing used in the reference script: `awk '/eth0:/{sub(/^[^:]*:/,""); print $1, $9}'`.
2. **Quiet baseline** (~5 s with no requests) before bursts; record both rx/tx. Background drift exists (DB/flag traffic, jobs) — compare against measured quiet drift.
3. **Bursts:** N=10 cache-busted GETs per route through `https://api.test.kiorly.com`: append `?cb=<unique>` (e.g. nanosecond timestamp + index) so every request reaches origin; **require `x-cache: Miss from cloudfront`** on every attributed request (a CloudFront `Hit` never reaches origin and cannot be attributed). Record per-request status/bytes/Date/x-cache; read both containers' eth0 counters immediately before and after each burst.
4. **Decision rule:** the answering container's **tx** rises by ≈ N × (response body + ~0.5–0.7 KB HTTP/TCP headers), while the other container stays within quiet baseline drift (≈0). Judge by target **tx magnitude plus the non-target container's zero delta**; do not require rx equality (rx carries DB/flag noise; care-types had rx +229 KB/10 requests while tx +25,691 B). If both move or neither moves, mark attribution inconclusive and re-run (quiet window).
5. **Control path:** `/api/v1/health/ready` (monolith/marketplace-only) must be attributed to the marketplace container via the same method; validates direction in the same window.
6. **During provider stop:** provider counters are not readable while `Exited`. Attribution of Family A 5xx uses **container state (`Exited`) + marketplace container eth0 tx delta ≈ quiet drift** across the Family A bursts, contrasted with the same marketplace container tx rising for Family B/control bursts in the same window. After restore, re-read provider eth0 and confirm provider-only bursts now raise provider tx while marketplace stays ≈0.
7. **Reference observations only (21 Dec 16:05–16:06Z, read-only, build 9417b708):** 10× specialties 200/2813 B → provider tx **+34,230 B**, api tx **0**; 10× care-types 200/479 B → provider tx **+25,691 B** (repeat +25,553), api tx **0**; control 10× health/ready 200/18 B → api tx **+7,710 B**, provider **0**; quiet baseline had provider +1,185 tx / api +4,928 tx drift over 5 s. These are reference numbers, **not** re-measured in this preview and not a substitute for in-window counters.

Reference POSIX script shape (for the SSM command; adapted from `attribution-method-investigation.md` §2):

```sh
#!/bin/sh
PROVIDER=kx-test-platform-provider-1
API=kx-test-platform-api-1
MKT=kx-test-platform-marketplace-1   # include if present
BASE=https://api.test.kiorly.com
snap() {
  for c in "$PROVIDER" "$API" "$MKT"; do
    docker ps --format '{{.Names}} {{.Status}}' | grep -q "^$c " || { echo "$c not running"; continue; }
    v=$(docker exec "$c" cat /proc/net/dev | awk '/eth0:/{sub(/^[^:]*:/,""); print $1, $9}')
    echo "$(date -u +%H:%M:%S) $c(rx tx)=[$v]"
  done
}
burst() { # $1=path-with-query-prefix, $2=count
  i=1
  while [ "$i" -le "$2" ]; do
    curl -s -o /dev/null -D /tmp/g07_attr_hdr -w "%{http_code} %{size_download} " \
      "${BASE}$1$( [ "${1#*\?}" = "$1" ] && echo '?' || echo '&' )cb=$(date +%s%N)-$i"
    grep -i '^x-cache:' /tmp/g07_attr_hdr | tr -d '\r'
    i=$((i+1))
  done
  rm -f /tmp/g07_attr_hdr
}
```

**Attribution caveats:** container logs are not request evidence (only boot-time `RouterExplorer` lines; no access log in provider/Caddy); do **not** use host `tcpdump` (AppArmor orphan caveat; captures plaintext headers incl. `X-Origin-Secret`); never paste raw Caddy error lines or captures. eth0 covers all traffic (DB, signed ports, background); use quiet baseline + control. Record raw before/after counters for both containers in the artifact.

## 6. Run sequence after trigger (summary)

0. **Preflight (read-only):** re-read origin/main, mailbox, ledger/manifest, build-id; confirm G07-P1…P11; record approval/window/stop-set references. Any missing → `BLOCKED`, stop.
1. **Pre-injection baseline (both up):** record buildId, `docker ps` names/images/status, live Caddy handler/upstreams, flags unchanged; capture per-family route status/size/sha256/Date/x-cache; eth0 quiet baseline + **bursts**: provider-only (expect provider tx rises, marketplace ≈0), marketplace browse + control (expect marketplace tx rises, provider ≈0). If provider-only is already answered by the marketplace (Caddy fallback or marketplace still owns the provider zone) → **drill invalid, BLOCKED**, do not inject. Refresh synthetic token immediately before run.
2. **Inject:** stop exactly `kx-test-platform-provider-1` via SSM; record CommandId, stoppedAt, observed state `Exited (...)`; verify marketplace/api + caddy running.
3. **Outage probes:** per route list (locked): N=10 cache-busted GETs for each Family A route (expect honest 5xx + error body; record exact status/bytes/sha256/Date/x-cache; snapshot running marketplace containers' eth0 before/after each burst; marketplace tx delta expected ≈ quiet drift; provider `Exited`); N=10 each Family B route + control (expect 200, same baseline expectations; record eth0 deltas showing marketplace answered). Optionally read gated routes read-only to record `BLOCKED` with gate id/key; never bypass flags/MFA.
4. **Restore:** start provider via SSM; record CommandId, restoredAt, wait until healthy (read-only health/status checks). Verify `docker ps` running, caddy/route intact.
5. **Post-restore verification:** provider-only routes 200 with same status/size/sha256, eth0 burst attributes provider (provider tx rises, marketplace ≈0); marketplace-owned browse 200 attributed marketplace; `/api/v1/health/ready` 200; build-id.json unchanged (40-hex/buildAt), image digests/startedAt recorded; cleanup list complete.
6. **Verdict + artifact:** write `_docs/separation-drills/evidence/G07-<utc>.json` with §7 fields; verdict per §8; propose gate row to coordinator. Do not flip spec status/gate yourself unless coordinator process directs; coordinator records.

## 7. Evidence JSON fields (required) and skeleton

Path in `kiorly-workspace`: `_docs/separation-drills/evidence/G07-<utc>.json` (this Clinic repo does not host the DS-1 evidence folder). Timestamps UTC. `buildId` 40-hex. **Template only — do not write to evidence/ without a real run.** `mayReportPass` (DS-1 runner) accepts PASS only from `kind === "REAL_TEST"`, `mockOnly !== true`, non-empty `artifact`. Follow G06/G07 evidence precedent and runbook fields; additive traceability fields are fine.

```json
{
  "gate": "G07",
  "title": "Provider Services down while Marketplace browses and shows honest unavailable states",
  "kind": "REAL_TEST",
  "mockOnly": false,
  "environment": "AWS TEST",
  "environmentDetail": {"accountId": "990597228737", "region": "eu-central-1", "instanceId": "i-0823d9ef0bcda4a52", "host": "kx-test-host-0"},
  "buildId": "<40-hex from build-id.json before>",
  "builtAt": "<builtAt>",
  "buildIdAfter": "<40-hex after restore; must equal buildId unless recorded change>",
  "startedAt": "<utc>",
  "finishedAt": "<utc>",
  "artifact": "_docs/separation-drills/evidence/G07-<utc>.json",
  "trigger": {"announcement": "SEPARATION VERIFIED on TEST | evidence", "reference": "<mailbox/evidence ref>", "providerZoneRemoved": "<ref/sha>", "providerRoutedOnTest": "<ref>"},
  "preflight": {"status": "READY", "evidence": "<preflight output ref>", "scopeLock": "<coordinator ref>", "window": "<start/end>", "approvedBy": "<coordinator ref>", "liveCaddyHandler": "<recorded>", "containers": [{"name": "...", "image": "...", "stateBefore": "Up", "stateDuring": "...", "stateAfter": "Up"}]},
  "injection": {"method": "AWS SSM AWS-RunShellScript", "instanceId": "i-0823d9ef0bcda4a52", "stopCommandId": "<id>", "stopCommand": "sudo docker stop kx-test-platform-provider-1", "stoppedAt": "<utc>", "stateObserved": "Exited (...)", "restoreCommandId": "<id>", "restoreCommand": "sudo docker start kx-test-platform-provider-1", "restoredAt": "<utc>"},
  "attribution": {"method": "per-container eth0 rx/tx counters via docker exec <container> cat /proc/net/dev through SSM; quiet baseline + N=10 cache-busted GET bursts with x-cache: Miss from cloudfront; control /api/v1/health/ready", "quietBaseline": [{"container": "...", "rxBefore": 0, "txBefore": 0, "rxAfter": 0, "txAfter": 0, "seconds": 5}], "bursts": [{"family": "provider-only|marketplace-owned|control", "route": "...", "requests": 10, "counterSnapshotBefore": {}, "counterSnapshotAfter": {}}]},
  "checks": [
    {"name": "<check>", "family": "provider-only|marketplace-owned|control|preflight|injection|restore", "request": "<method path>", "expected": "<status/class/answerer>", "observed": "<status, bytes, sha256, x-cache, date>", "answerer": "<provider|marketplace|none|n/a>", "attribution": "<tx delta values>", "ok": true}
  ],
  "skipped": [],
  "blockedGated": [{"flow": "<gated flow>", "gateId": "PROVIDER_SITES_ENABLED", "observed": "<403 FEATURE_DISABLED...>"}],
  "notExercised": ["<DS-1 broader items not in locked scope, e.g. read-model projections / booking-unavailable flow / growth/content/reviews / reconcile>"],
  "verdict": "PASS | FAIL | PARTIAL | BLOCKED",
  "cleanup": ["<restored container, timestamps, health/ready 200, buildId unchanged, flags unchanged, residue>"],
  "notes": "<scope lock, deviations, findings>"
}
```

Each `checks[]` entry must carry `name`, `request`, `observed`, `expected`, `ok` (DS-1 runbook); include status, body bytes, body sha256, cache header (`x-cache`/`cf-cache-status`) and Date/timestamp. Do not include tokens/OTP/refresh tokens/cookies/secrets/raw headers/Caddy error lines. Evidence labels: `REAL_TEST` artifact; `PARTIAL`/`FAIL`/`BLOCKED` verdicts never count as PASS.

## 8. PASS criteria and verdict rules

**PASS requires all of the following, with no skipped required checks:**

1. **Validity:** G07-P1…P11 all satisfied and referenced (trigger, provider zone removed/provider routed, preflight READY, 40-hex build, routed provider confirmed by pre-injection attribution, scope lock, window/stop-set approval). Artifact shape valid per §7/DS-1 (`kind: REAL_TEST`, `mockOnly !== true`, `environment: AWS TEST`, non-empty `artifact`, `buildId` 40-hex, `startedAt`/`finishedAt`, `checks[]` with name/request/observed/expected/ok, `verdict`, `cleanup[]`, `skipped: []`).
2. **Injection state:** `kx-test-platform-provider-1` is confirmed `Exited`; only that container was stopped; marketplace/api and caddy running; stop/restore CommandIds and times recorded.
3. **Provider-only honest unavailable:** every required Family A route, under provider stop, returns HTTP **5xx** with a **non-empty error body** and **no business data/fake 200** across all probes; no 2xx/3xx/4xx; record exact status, bytes, sha256, cache header, date. `x-cache: Miss from cloudfront` on attributed cache-busted probes. Marketplace container eth0 tx delta across provider-only bursts is ≈ quiet drift (no upstream answer); provider is `Exited`. Any 200/2xx/4xx, empty success-shaped body, or marketplace-fallback answer = **FAIL/finding**, never PASS (Caddy fallback 200 = finding/defect).
4. **Marketplace-owned browse 200:** every required Family B route keeps returning **HTTP 200** during provider stop, with expected body status/size/shape (hash matches in-window baseline unless documented dynamic change), `x-cache: Miss from cloudfront` for cache-busted probes; attributed to the marketplace container by eth0 tx ≈ N × (body + headers) while provider is `Exited`; control `/api/v1/health/ready` 200 attributed to marketplace; no 5xx/fake data.
5. **Restore complete:** provider running and healthy after SSM start; provider-only routes back to 200 with matching baseline status/size/sha256 and attributed to provider via post-restore eth0 burst; marketplace routes still 200; build-id unchanged before/after (or documented change with explanation; plan expects unchanged); container state/images recorded; cleanup lists commands/timestamps/residue; flags unchanged.
6. **Scope/honesty:** `skipped` empty; every founder-gated flow recorded `BLOCKED` with gate id/key (never exercised as passed/bypassed). If the coordinator locked the full DS-1 spec including read-model/booking-unavailable/recovery expectations, those unmet items make the result **PARTIAL/BLOCKED**, not PASS. Mock/local/fixture observations never count.
7. **Gate row:** coordinator records the gate row; worker does not self-PASS or flip the DS-1 spec unless the coordinator's process directs after a valid artifact exists.

**Verdict rules:** `PASS` only if every required check is `ok: true`; `FAIL` on any unexpected status/body/answerer (e.g., provider-only 200, 4xx, fallback answered by marketplace, marketplace browse non-200); `BLOCKED` if a precondition/trigger/scope/deploy prerequisite is missing before injection or provider is already misrouted — stop before injecting; `PARTIAL` if an incomplete in-window observation (window ended before full set) — never PASS. Restore failure or unexpected host/build → incident, verdict not PASS.

## 9. Hazards and rollback

| Hazard | Why it matters | Handling |
|---|---|---|
| **Pre-trigger run is invalid** | Before `PROVIDER ZONE REMOVED` + provider routed, marketplace still contains provider zone and answers provider routes itself → 200; drill proves nothing. | Do not run G07 now; only Start-now spec/baseline. G07 remains BLOCKED/not executed. |
| **Caddy fallback** | Old split `lb_policy first` / `lb_try_duration 2s` / `fail_duration 10s` can fall back from dead provider to `platform-api`/marketplace; a fallback 200 on a provider-only path is a **finding/FAIL, never PASS**. | Require routed-provider precondition; attribute via eth0 + container state; any Family A 2xx is FAIL/defect; do not retry to get a nicer status. |
| **Misclassified browse route (bookings)** | `/api/v1/bookings`, `/api/v1/bookings/*`, `/api/v1/providers/*` are `@provider_unresolved` → provider in marketplace main `78a453b4`; `/api/v1/me/care/bookings` is a provider rule too. Using bookings list as "marketplace-owned 200" would mis-test the drill. | Use `GET /api/v1/me/profile` and `GET /api/v1/availability/decision?market=EG` as marketplace-owned family; classify every route against the generated route map at the deployed build; record `bookings` only under provider-only if in locked scope. |
| **Container-name drift** | Plan names `kx-test-platform-api-1` as marketplace answerer; marketplace main Caddy snippet routes default handler to `platform-marketplace:4010` (`kx-test-platform-marketplace-1` if deployed). Live config may differ. | Preflight read-only `docker ps` + live Caddyfile; record actual expected marketplace container; read eth0 on all present marketplace containers; flag drift to coordinator before injecting. |
| **CloudFront cache Hit** | A cached response never reaches origin and cannot be attributed; stale 200 could mask outage. | Always cache-bust `?cb=`; require `x-cache: Miss from cloudfront` on attributed requests; note `cf-cache-status` was absent in observed responses (record null, do not invent). |
| **eth0 noise / background drift** | Counters include all traffic (DB/flag/signed ports); rx is noisy; jobs drift. | Quiet baseline ~5 s; N=10; judge target tx magnitude + non-target zero delta; control path; re-run if both/neither move; record raw counters. |
| **Stopped container has no readable eth0** | `docker exec` into `Exited` provider fails; cannot read provider counters during stop. | Record provider state `Exited`; read marketplace container counters before/after bursts; confirm zero/background marketplace tx on provider-only bursts; compare with control/browse bursts; post-restore re-read provider counters and attribute recovery burst. Do not invent zeros. |
| **Secret hygiene** | Raw Caddy error logs embed `X-Origin-Secret`; tcpdump captures plaintext headers; tokens/OTP must never appear in docs/evidence. | Never paste raw Caddy error lines/captures; prefer counters over tcpdump (AppArmor orphan); record only status/size/sha256/cache header/non-sensitive error code; redact tokens/OTP; synthetic patient only. |
| **Synthetic token expiry / MFA** | Access token ~15 min; login helper needs phone arg; TOTP role forbidden. | Refresh `node /tmp/g09-login.mjs +201000001001` right before probes; never print token; 401 `UNAUTHENTICATED` → re-auth, not outage signal; if TOTP required → BLOCKED, no bypass. |
| **Dynamic availability/profile values** | Live availability now `LIVE`/`bookingOpen:true` (12:03Z 22 Dec), whereas earlier docs recorded `PRELAUNCH`/false; state can change between windows. | Compare against in-window pre-injection baseline; record observed values; do not assert stale doc values; treat unexpected state change as observation/finding to verify, not silently pass. |
| **Feature/founder gates** | `PROVIDER_SITES_ENABLED`, `PATIENT_ORGANIZER_ENABLED`, `kiorly.patient_care_hub`, MFA/TOTP, LAUNCH_LOCKED, i18n flags are OFF/founder-controlled; enabling is forbidden. | Record gated flows `BLOCKED` with gate id/key/observed 403; excluded from pass family; never flip flags. |
| **Scope divergence DS-1 vs plan** | DS-1 g07.json requires read-model projections, booking/quote unavailable state, growth/content/reviews, reconcile; not in place / not demonstrated by route-family drill. | Coordinator locks operative scope before run; if DS-1 full scope required → `PARTIAL/BLOCKED` with unmet items recorded, never PASS. |
| **Restore failure / concurrent activity** | Transient outage; stop/restore mistakes or concurrent deploy corrupt state; one drill at a time; row 10 held. | Approved window; stop only provider; restore immediately; verify health/build/counters; if restore fails escalate coordinator, record incident/verdict not PASS; no destructive schema rollback, no retry loop. |

**Rollback:** restore with `sudo docker start kx-test-platform-provider-1` through the same SSM host; verify container running/healthy, provider-only routes 200 attributed provider, marketplace/control 200, flags unchanged, build-id unchanged; record cleanup and any residue. A failed restore leaves the gate not PASS.

## 10. What this document does NOT claim or authorise

- It does **not** execute G07, does **not** stop/start any container, does **not** call SSM or modify AWS, flags, config, data, marketplace/provider/package repos, or PR #465.
- It claims **no G07 PASS**, no gate change, no evidence artifact `G07-*.json` created; the only live observations are read-only builds/GET baseline values in the companion JSON. G07 remains **BLOCKED / NOT_STARTED** per recorded ledger until the coordinator posts the trigger and the after-SEPARATION-VERIFIED rows run.
- It does **not** resolve the DS-1 vs Phase 2 G07 scope wording or the live marketplace-container naming drift — both are preflight/coordinator items.
- It does not authorise production/Huawei/real data, real patients, payments/messages, MFA/TOTP gate bypass, or enabling any founder/LAUNCH_LOCKED flag.

## Sources

| Source | As-of / commit | Used for |
|---|---|---|
| [`phase2-plan-2026-12-21.md`](./phase2-plan-2026-12-21.md) §7 P4 L190–221 | plan as-of 2026-12-21T19:37Z | G07 definition, row 1/4 acceptance, trigger, gate ledger state, risks |
| [`phase2-p4-startnow-prep-2026-12-21.md`](./phase2-p4-startnow-prep-2026-12-21.md) §5.1, §4.3 | prep as-of 2026-12-22T02:32 GST | Route candidates, baseline requirements, Caddy fallback, recorded G07 state, SSM/eth0 references |
| [`phase2-p4-g08-g12-runbook-2026-12-21.md`](./phase2-p4-g08-g12-runbook-2026-12-21.md) | docs only, 21–22 Dec | Evidence conventions, preflight/attribution/hazard wording, "one drill at a time", honesty rule |
| [`attribution-method-investigation.md`](./attribution-method-investigation.md) | probes 2026-12-21 15:55–16:07Z; committed `140de04e` | eth0 method, script, observed reference counters, Caddy fallback, secret hygiene, SSM host/account/region |
| [`g06-business-addendum-2026-12-21.md`](./g06-business-addendum-2026-12-21.md), [`test-verification-matrix-2026-12-21.md`](./test-verification-matrix-2026-12-21.md) | 21 Dec 2026 | G06 reference routes/sizes, synthetic IDs, synthetic patient helper, attributed 200 provider routes |
| `kiorly-workspace` worktree `deepseek-drills-g07` @ `441fdb01`, `origin/main` `014e75f2`: `_docs/separation-drills/{README.md,TEST-RUNBOOK.md}`, `platform/test/separation-drills/specs/g07.json`, `evidence/G06-20261221T2135Z.json`, `evidence/G07-20261220T1640Z.json` | read-only 2026-12-22 | DS-1 G07 spec/blocker, evidence shape, `mayReportPass`, G07 PARTIAL precedent |
| `kiorly-marketplace` worktree `agent-psvc-s4`, origin/main = `78a453b4aebfede3f0f10e0f4e1c3fadce17c975` (TEST build; PR #466): `apps/api/boundaries/service-route-map.json`, `infra/kx-test-services/Caddyfile.services.snippet`, `apps/api/src/availability/availability.controller.ts` | read-only 2026-12-22 | Route classification (72 provider rules, unresolved bookings/providers; default handler `platform-marketplace:4010`), marketplace-owned `availability/decision` source |
| Live read-only TEST observations (this task): `https://admin.test.kiorly.com/build-id.json`; synthetic login `/tmp/g09-login.mjs +201000001001`; `https://api.test.kiorly.com` GETs | 2026-12-22T12:02:55Z–12:06:24Z | buildId `78a453b4…` (builtAt 2026-12-21T20:45:21.172Z); baseline statuses/sizes/cache headers/date recorded in [`phase2-p4-g07-browse-baseline-2026-12-22.json`](./phase2-p4-g07-browse-baseline-2026-12-22.json) |
