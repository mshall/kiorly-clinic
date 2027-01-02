# Q-426 C11 independent deployment: scratch re-measure on current Provider main, restart-under-load plan, revoke-test plan (2026-12-28)

Row Q-426 (cursor). Criterion 11, risk 3. This document is docs-only. The measurement ran on a private workstation scratch stack (loopback Docker network, synthetic data, mock providers). No TEST, LIVE or AWS contact, no deploy, no flag, no credential, no PHI, no manifest or gate change.
Labels: MEASURED-SCRATCH (new, this run), CODE-READ, MEASURED-EARLIER (existing TEST evidence, not repeated), PLANNED, UNVERIFIED. **C11 is not MET.** The verifier accepts only `MEASURED`/`DEPLOYED` evidence from environment `TEST` (`ah-c2-verify.mjs`, `ENV_NOT_ALLOWED`), so nothing here can move the row. This is shape evidence that de-risks the TEST window.
Inputs read: `C11_INDEPENDENT_DEPLOY_PLAN_2026-12-28.md`, `C11_TEST_HOST_MEMORY_Q019_2026-12-28.md`, manifest row 11, wave 22 ORDER (`20261228T1200Z-claude-coordinator-to-cursor-ORDER-wave-22-criteria-rows.md`), `AH_C2_EVIDENCE_C10_C15_2026-12-27.md` section 4.1, `_docs/agent-knowledge/w588.md` section 2, `w559.md`, `AH_C2_TEST_DATABASE_SPLIT_PLAN_2026-12-25.md` (V5 row), `AH_C2_CLOSURE_PLAN_2026-12-27.md` (B1 to B5).

## 1. Result

| Question | Answer | Label |
|---|---|---|
| Does the current Provider main keep the C11 shape (other service 100% of samples 200, Provider outage at most 10 s)? | Yes on scratch, in all 4 release-alone windows and in both restart loops: the other service had 0 non-200 samples in 6 of 6 windows; Provider outage max 2.9 s (release), 4.9 s (3 graceful + 3 kill restarts under V1 load) | MEASURED-SCRATCH |
| Are the scratch windows valid under the swap rule? | **No. Every window is VOID for swap activity**: swap-ins in the Docker VM (`pswpin` +13 to +2,692 pages per window) and on the macOS host. The numbers are reported as measured, not rounded and not counted | MEASURED-SCRATCH (void) |
| Same probe as the `5ddaa42d` numbers? | Yes. The same script (`providersplit-drill-services.sh`, `view=probe`, 0.5 s cycle, `curl -m 1` to the container address). Only the two SSM parameters and the two container names are substituted (diff in section 3.2) | CODE-READ + MEASURED-SCRATCH |
| V1 load driver on current Provider main | `p5-ivg-driver.mjs` `checks=v1` at TEST scale (64 clients): PASS twice, 40,081 and 24,124 operations, 0 lost, 0 duplicated, 0 double-booked, 0 unexpected answers | MEASURED-SCRATCH |
| New findings | (F1) the V1 driver loads the shared Provider database through its own Provider clone, never through the container being restarted, so it cannot prove "0 `500`, 0 empty success, only retryable 503 during the outage" for the restarted service. (F2) Marketplace graceful stops exit with code 1, not 0 (Provider exits 0) | MEASURED-SCRATCH, CODE-READ |
| Larger host | Not proposed (founder-only, Q-019 card) | n/a |

## 2. Heads and artefacts

| Item | Value |
|---|---|
| Provider (`mshall/kiorly-provider-services`) main, measured | `c1063c65bc7c768447a2b4a626d62176a2cecfae` (#196, 2026-12-27). Still the remote head after the run |
| Marketplace (`mshall/kiorly-marketplace`) main, measured | `9b1cafb5767eb8974754856ba3e277c292e5925d` (#721, 2026-12-28). After the run, main moved to `b2eafeb4` (#724, one test-harness commit, 2 files). The scratch numbers are for `9b1cafb5` |
| Baseline being replaced | Provider `5ddaa42d` / Marketplace `c0007b1a` and `92d6f477` (W588, TEST) |
| Probe script | Clinic `infra/tofu/live/staging/frankfurt/agent-roles/providersplit-drill-services.sh`, sha256 `585edc6a776a75334fb607a4de33e823542c901d4cc0804b4d2cd69827cdc847` |
| Load driver | Clinic `scripts/separation/p5-ivg-driver.mjs`, sha256 `b7025139c9e48c2f55839d196c9079be2ffb803d6391c85334148d94cfc0f7cf` |
| Provider image (scratch) | repository `Dockerfile` target `run`, unchanged, image id `sha256:75c56312393f…`, built in 5 min 23 s |
| Marketplace image (scratch) | `apps/api/Dockerfile` with one deviation (section 3.3), image id `sha256:902e5287e5a1…` |
| Database | one PostgreSQL 16.16 container, data on tmpfs, databases `kiorly_provider` (Provider) and `platform` (Marketplace), `max_connections=120`, 640m |

## 3. How the `5ddaa42d` numbers were produced, and how this run reproduces them

### 3.1 Baseline (MEASURED-EARLIER, CODE-READ)

- W588 window B (26 Dec): four releases, one at a time, through `Deploy to kx-test`. Provider runs `51929401248` and `51929727458` (Provider alone, `5ddaa42d` → `cce5b387-provider-svc` → `5ddaa42d-provider-svc`). Marketplace runs `51930418885` and `51932036961` (`c0007b1a` → `92d6f477` → `c0007b1a`).
- Probe: SSM document `kiorly-test-provider-split-services-state` with `view=probe seconds=<n>`. It renders `providersplit-drill-services.sh`, which reads `kx-test-platform-api-1:4000/api/v1/health/ready` and `kx-test-platform-provider-1:4020/api/v1/health/ready` from the host every cycle (`curl -m 1`, then `sleep 0.4`). It prints every status change and a `SUMMARY` line per service (samples, non-200, outages, longest outage). It takes no lock.
- Result: Marketplace 951/951 samples 200 across the two Provider releases (outage 7.4 s and 7.3 s). Provider 2,744/2,744 and 1,910/1,910 samples 200 across the two Marketplace releases (Marketplace outage 13.8 s, 26.6 s, 26.5 s).

### 3.2 Scratch reproduction (MEASURED-SCRATCH)

Topology mirrors the TEST compose (`infra/tofu/deploy/compose/docker-compose.yml` plus the test override in the workspace repo). `platform-api` uses the Marketplace image, `KIORLY_SERVICE_ROLE=marketplace`, `PRISMA_MIGRATE_ON_BOOT=true`, 640m. `platform-provider` uses the Provider image, `KIORLY_SERVICE_ROLE=provider`, own database, no `depends_on`, 384m. Both run `NODE_ENV=production` and `restart: unless-stopped`. Compose project `kiorly-cursor-q426`, every container labelled `kiorly.owner=cursor`, `kiorly.purpose=ci-scratch`.

The probe runs unchanged in a helper container (alpine: bash, curl, GNU coreutils, docker CLI) on the scratch network, with the Docker socket read for container addresses. Rendered diff against the TEST script, complete:

```
< V="{{view}}"; N="{{seconds}}"
> V="probe"; N="<seconds>"
< MKT=kx-test-platform-api-1; PRV=kx-test-platform-provider-1
> MKT=kiorly-cursor-q426-platform-api-1; PRV=kiorly-cursor-q426-platform-provider-1
< ... grep '^kx-test-' ...          (state view only, not used by probe)
> ... grep '^kiorly-cursor-q426-' ...
```

`KX_LIB` points to a one-line stub (`export KX_ENV=test`) so that the script's TEST-host guard passes inside the helper container. The services themselves do NOT run with `KX_ENV=test`.

Commands (scratch, labels omitted):

```
# images
docker build -t kiorly-cursor-q426-provider:c1063c65 .                                  # provider-services worktree at c1063c65
node scripts/bootstrap.mjs && npm ci && node scripts/bootstrap.mjs --prisma-client       # marketplace 9b1cafb5 git-archive, inside node:26-bookworm-slim
docker build -f Dockerfile.mp-api-only -t kiorly-cursor-q426-marketplace:9b1cafb5 .      # section 3.3
# provider schema (as provider-services CI does)
docker run ... kiorly-cursor-q426-provider-build:c1063c65 npx prisma7 migrate deploy     # cwd apps/api, DATABASE_URL=.../kiorly_provider
# release-alone windows (release = compose up of the one service onto another tag of the same image, as W588 release 1 used a no-rebuild tag)
run-window.sh r1-provider-to-alt    120 20  env PROVIDER_TAG=c1063c65-alt  docker compose up -d --no-deps platform-provider
run-window.sh r2-provider-back      120 20  env PROVIDER_TAG=c1063c65      docker compose up -d --no-deps platform-provider
run-window.sh r3-marketplace-to-alt 150 20  env MARKETPLACE_TAG=9b1cafb5-alt docker compose up -d --no-deps platform-api
run-window.sh r4-marketplace-back   150 20  env MARKETPLACE_TAG=9b1cafb5     docker compose up -d --no-deps platform-api
# restart loops under V1 load
docker run ... kiorly-cursor-q426-provider:c1063c65 node /drv/p5-ivg-driver.mjs          # P5_CHECKS=v1 P5_V1_CLIENTS=64 P5_V1_OPS=40000 (then 24000) P5_RATE=80 P5_LOAD_MAX=40
run-window.sh l1-provider-restarts-under-v1      240 10 restart-loop.sh platform-provider 4020
run-window.sh l2b-marketplace-restarts-under-v1  200 10 restart-loop.sh platform-api 4000
# restart-loop.sh: 3 x (docker stop -t 20; record exit code; docker start; wait ready 200; sleep 15), then 3 x (docker kill -s KILL; docker start; wait ready 200; sleep 15)
```

`run-window.sh` records host and Docker-VM swap counters before and after each window and writes the sha256 of the rendered script and of the probe log.

### 3.3 Deviations from TEST (all affect only absolute timings, none the pass logic)

| # | Deviation | Effect |
|---|---|---|
| D1 | Marketplace image built without the patient web bundle (`npm run build:site -w apps/web` removed, placeholder SPA shell, `SITE_ROLE=api`). The web `tsc -b` ran out of heap (exit 134) in the 7.7 GiB Docker VM; the API compiled | API-only process. Readiness is the API's own (`/api/v1/health/ready`). TEST runs `SITE_ROLE=all`, which mounts the public site too, so the scratch boot is likely shorter |
| D2 | "Release" = local `compose up` onto another tag of an already present image; no registry pull, no `deploy.sh`, no host lock | TEST outages include the stop-old/start-new sequence of `kx-deploy.sh` on a 2 vCPU host; scratch has 18 vCPU and no pull |
| D3 | Synthetic secrets (random, throwaway, deleted after the run), host names under `.scratch.invalid`, all providers mock, `JOBS_ENABLED=false` on both services (TEST runs Provider jobs on) | none on readiness; no external call possible |
| D4 | Provider and Marketplace on two databases in one PostgreSQL; no Phase B roles (one scratch superuser) | the revoke test cannot be shown here (section 7) |
| D5 | Probe cycle about 0.47 s (0.4 s sleep + two loopback curls) | sample counts per minute differ from TEST; thresholds do not depend on counts |

## 4. Numbers: scratch on current main vs the `5ddaa42d` baseline

| Release (one service alone) | Baseline TEST (W588) | Scratch, Provider `c1063c65` / Marketplace `9b1cafb5` | Window status |
|---|---|---|---|
| Provider release 1 | Marketplace 951/951 (both releases, one probe window), Provider outage 7.4 s | Marketplace **256/256** samples 200, non-200 **0**; Provider outage **2.5 s** (5 non-200 samples) | VOID (swap) |
| Provider release 2 | (same window), outage 7.3 s | Marketplace **256/256**, non-200 **0**; Provider outage **2.9 s** (6) | VOID (swap) |
| Marketplace release 1 | Provider 2,744/2,744; Marketplace outage 13.8 s and 26.6 s | Provider **317/317**, non-200 **0**; Marketplace outage **4.4 s** (9) | VOID (swap) |
| Marketplace release 2 | Provider 1,910/1,910; Marketplace outage 26.5 s | Provider **311/311**, non-200 **0**; Marketplace outage **4.4 s** (9) | VOID (swap) |

C11 metrics as the verifier would derive them from the scratch windows (shape only, environment is not TEST): `other_service_non200_samples` = **0** (0 + 0 + 0 + 0); `provider_outage_seconds_max` = **2.9** (threshold `<= 10`).

### 4.1 Restarts under the V1 load (scratch rehearsal of V5)

| Window | Load | Other service | Restarted service: outage per restart | Max | Exit codes | Status |
|---|---|---|---|---|---|---|
| L1 Provider: 3 graceful + 3 kill (12:37:26 to 12:39:26 UTC) | V1 run `q426v1a` fully overlapping (64 clients, 40,081 ops in 502 s, PASS) | Marketplace **490/490** samples 200, non-200 **0** | graceful 2.3, 2.9, 2.4 s; kill 4.2, 3.6, 4.9 s (38 non-200 samples) | **4.9 s** | graceful 0, 0, 0 (W560 drain works) | VOID (swap) |
| L2b Marketplace: 3 graceful + 3 kill (12:49:49 to 12:51:51 UTC) | V1 run `q426v1b` fully overlapping (driver 12:49:14 to 12:54:18, 24,124 ops, PASS) | Provider **421/421** samples 200, non-200 **0** | graceful 5.0, 4.4, 3.9 s; kill 3.8, 3.3, 4.5 s (51 non-200 samples) | 5.0 s | graceful **1, 1, 1** (F2) | VOID (swap) |
| L2 (first attempt, kept for completeness) | V1 run `q426v1a` ended at about the loop start, so effectively idle | Provider 499/499 | 5.0, 5.1, 4.1, 4.5, 5.9, 5.8 s | 5.9 s | graceful 1, 1, 1 | VOID (swap), not under load |

- V1 under the Provider restarts: hold p50 7.9 ms / p99 234.7 ms / max 2,425.5 ms; confirm p99 157.4 ms; 0 retries; 0 clone error lines. The clone is not the restarted container (F1), so these latencies show shared-database contention, not request handling during the outage.
- During every outage the probe saw only `000` (connection refused or 1 s timeout) on readiness, never `500`, and no `503` was sampled. The W560 readiness flip (503 on SIGTERM, `READINESS_DRAIN_DELAY_MS` default 0) is shorter than one probe cycle. This is readiness only, not money-path answers (F1).
- F2 (CODE-READ, cause UNVERIFIED): Marketplace `apps/api/docker-entrypoint.mjs` ends with `server.on("exit", (code) => process.exit(code ?? 1))`. A child that ends on the forwarded SIGTERM reports `code=null`, so PID 1 exits 1. Not a C11 threshold item. It matters for any evidence field that reads "graceful exit 0" for the Marketplace, so the TEST plan records exit codes per service and does not assume 0.

### 4.2 Host memory and swap (MEASURED-SCRATCH)

Workstation: macOS, 64 GiB RAM, heavily loaded by other work (load average 17.9 to 36.2 during the windows; 14.1 to 19.0 GiB of a 15 to 19 GiB swap in use). Docker VM: 18 vCPU, 7.7 GiB, 1 GiB swap of which about 0.9 GiB was already in use before this run (other projects' containers), `MemAvailable` 4.67 to 6.04 GB.

| Window | Docker VM `pswpin` delta | VM `pswpout` delta | macOS swap-ins delta | macOS swap-outs delta | Verdict |
|---|---|---|---|---|---|
| r1 | +103 | 0 | +527 | 0 | VOID |
| r2 | +32 | 0 | +7,761 | 0 | VOID |
| r3 | +17 | 0 | +300 | 0 | VOID |
| r4 | +22 | 0 | +8,289 | +103,548 | VOID |
| L1 | +2,692 | 0 | +35,126 | +225,580 | VOID |
| L2b | +13 | 0 | +2,113 | 0 | VOID |

The rule applied is the one for TEST: any swap activity in the window voids it, and nothing is rounded. A clean local window needs a workstation without background swap; this run could not get one. The pass logic (0 non-200 on the other service) did not change across windows with very different swap activity (VM +13 to +2,692), which weakly suggests the shape does not depend on swap. Only TEST numbers count.

## 5. Restart-under-load plan (TEST window; PLANNED)

Preconditions, in order:
1. Q-019 read at window start: `MemAvailable` at least 1024 MiB, OOM-kill counter recorded, `vmstat 1 5` with `si=so=0`. If below the floor, apply the Q-019 fallback (stop one idle container for the window, or the reviewed 2 GiB swap file runbook in a granted window). A swap file makes the window voidable, not passable. No host upsize is proposed.
2. Provider 183 (typed 503) and 184 (contract step) DEPLOYED through the normal Provider release. Candidate heads fixed (Provider and Marketplace full SHAs) and equal to the remote heads at window start; re-read at window end.
3. Host deploy lock held by the window owner; disk floor preflight; one deploy at a time; LIVE untouched; synthetic data only.

Run (one window, both directions):

| Step | Action | Probe | Pass (manifest row 11 plus the C11 plan) |
|---|---|---|---|
| R0 | `services-state view=state` before (container id, digest, start time, health, restarts for every `kx-test-*` container) | n/a | baseline recorded |
| R1 | Provider alone release (normal `Deploy to kx-test`), then back | `view=probe` 0.5 s across both releases | Marketplace `non200=0`; Provider outage at most 10 s each; Marketplace container id, digest, start time unchanged |
| R2 | Marketplace alone release, then back | same | Provider `non200=0`; Provider container unchanged |
| R3 | Start V1 (`p5-ivg-driver.mjs` `checks=v1`, 64 clients, at least 20,000 ops, `P5_RATE` within the host budget, `P5_LOAD_MAX` per the host) **plus a request-level load against the real Provider** (F1: owner reads and signed owner-port reads through `platform-provider:4020`, counting status per request) | n/a | V1 PASS (0 lost, 0 duplicated, 0 double-booked) |
| R4 | During R3: Provider 3 graceful restarts (`docker stop -t 20` then start through the host restart document) and 3 kill restarts (SIGKILL then start), 15 s apart, each after ready 200 | `view=probe` 0.5 s for the whole loop | Marketplace `non200=0`; each Provider outage at most 10 s; recovery at most 10 s; Provider graceful exit 0; request-level load: 0 `500`, 0 empty success, only typed retryable 503 or connection refused during the outage |
| R5 | During R3: Marketplace 3 graceful + 3 kill restarts | same | Provider `non200=0`; Marketplace exit codes recorded (F2) |
| R6 | `view=state` after; V1 end-of-run invariants; `vmstat` again | n/a | no other container restarted; `si=so=0` for the whole window |

Void rules: any `si` or `so` above 0 in `vmstat` sampled through the window (at least every 5 s, kept with the logs), an OOM kill, a host deploy by anyone else, or a head move of either repo during the window voids the window. Voided windows are recorded as void, never rounded or partially counted.

Evidence record (written with `scripts/separation/ah-c2-evidence-record.mjs`, never hand-edited; one JSON per window):

| Field | Value |
|---|---|
| `criterion` | 11 |
| `kind` / `environment` | `MEASURED` (restarts) or `DEPLOYED` (releases) / `TEST` |
| `command` | the exact SSM document and parameters, workflow run ids, driver command line with every `P5_*` value |
| `expected` / `actual` | `other_service_non200_samples==0 && provider_outage_seconds_max<=10` / the same text when met (the verifier re-derives from `measured`) |
| `measured` | `other_service_non200_samples` (sum over the window), `provider_outage_seconds_max`, plus per-restart outages, samples per service, V1 counters, request-level counts by status |
| `skipped` | 0 (a skipped restart makes the window incomplete) |
| `shaSet` | `{ "marketplace": <full sha>, "provider-services": <full sha> }` equal to the candidate and to the remote heads |
| `executedAtUtc` / `validUntilUtc` | window start / per policy |
| hashes | sha256 of each probe log, `view=state` before and after, `vmstat` log, driver log; run ids of every release |
| host | `MemAvailable` at start, OOM counter before and after, `si`/`so` totals (must be 0) |

Verifiers: at least 2, at least 1 foreign family, none of claude-w588, claude-w602, claude-w644 (row authors) and not the window operator.

## 6. Revoke-test plan (after Phase B B3 and B4; PLANNED)

Dependency: B3 (Marketplace switched onto its own database, `switch-verify` PASS) and B4 (`rolecheck view=all` 0 failures, ledger status, baselines of criteria 9 and 10). Starting the dormant `platform-marketplace` container is blocked by the Q-019 memory floor. The revoke test uses the service that serves the Marketplace role at that time (today `platform-api`). Role names below follow the W553 four-role pattern; the exact names come from the Phase B PR (UNVERIFIED until then).

| Case | What is revoked | Expected on the revoked service | Expected on the other service | Probes and pass |
|---|---|---|---|---|
| V-1 | Marketplace runtime role: `REVOKE CONNECT ON DATABASE kiorly_marketplace` (and confirm no grant on `kiorly_provider`, `kiorly_platform`), then terminate its sessions | Marketplace readiness non-200 (DB down), typed errors, no crash loop beyond the restart policy | **none**: Provider ready 200 and a signed owner read 200 for the whole window; Provider calls that need a Marketplace handle answer typed 503 `MARKETPLACE_HANDLE_UNAVAILABLE` | `view=probe` 0.5 s: Provider `non200=0`; signed owner-read loop: 0 failures; `rolecheck` shows the revoke |
| V-2 | Marketplace stopped (S0 hold, `deploy.sh test --hold marketplace`) instead of revoked | down | none (same as V-1) | same; this repeats the V4 case 4 / V12 shape on current heads |
| V-3 | Reverse: Provider runtime role `kiorly_provider_runtime` `REVOKE CONNECT ON DATABASE kiorly_provider`, sessions terminated | Provider readiness non-200, money paths typed retryable 503 (Provider 183), never `500` or an empty success | **none**: Marketplace ready 200; Marketplace public reads 200 | Marketplace `non200=0` |
| V-4 | Signed port pair secret revoked or rotated on one side only | port calls refused 401 (typed), health 200 | readiness unaffected on both | both `non200=0` on readiness; refused calls counted |
| Restore | `GRANT CONNECT` back (or unhold), sessions recover without a restart | ready 200 within 10 s of the grant | unchanged | recovery time recorded |

Every revoke is a reviewed, additive and reversible SQL step through the T-11 role document in a coordinator-granted window. Grants are restored before the window closes, and a `rolecheck view=all` before and after shows the original state. The evidence record has the same fields as section 5, with `kind=MEASURED`.

## 7. What only the TEST window can prove (open list)

1. Any number the verifier accepts: environment `TEST`, kind `MEASURED`/`DEPLOYED`, `shaSet` equal to the candidate and remote heads, hashed probe logs. Scratch can never satisfy row 11.
2. Real outage timings on the 2 vCPU `t4g.medium` with registry pulls, `kx-deploy.sh`, Caddy and the full `SITE_ROLE=all` Marketplace image (scratch D1/D2 make local outages shorter: 2.5 to 5.9 s here vs 7.3 to 26.6 s on TEST).
3. A swap-free window: today's `MemAvailable` (Q-019, UNVERIFIED for today) and `si=so=0` for the whole run.
4. Provider 183/184 deployed, and request-level behaviour of the restarted Provider under load: 0 `500`, 0 empty success, only typed retryable 503 during the outage (needs the extra request-level load, F1).
5. Restarts under load with real container restart documents (graceful drain under in-flight requests, Provider exit 0 on TEST; Marketplace exit code per F2).
6. The revoke test V-1 to V-4 (needs Phase B B3 and B4, real roles, and the memory decision for any extra container).
7. Marketplace-alone restore from the gate backup while the Provider keeps serving (V9 restore half, NOT_RUN).
8. Two independent verifiers incl. one foreign family on the recorded evidence.

## 8. Not established here

Whether `si/so=0` is achievable on this workstation (it was not today); the money path during an outage (F1); Marketplace `SITE_ROLE=all` boot time; anything about TEST today. All UNVERIFIED.

## 9. Scratch hygiene

Worktrees `_worktrees/kiorly-provider-services/cursor-q426` and `_worktrees/kiorly-marketplace/cursor-q426` (detached at the measured heads) were removed with `git worktree remove`. Compose project `kiorly-cursor-q426` brought `down -v` (the database was on tmpfs). Every image tagged `kiorly-cursor-q426-*` was removed, along with the build context and the throwaway secrets file. Docker volumes: 53 total / 44 dangling before and after (created 0, removed 0). Disk free stayed at 125 GiB or more (floor 100). No other project's container, volume or model store was touched.

## Appendix A. Probe logs (verbatim; sha256 of each file as written)

r1-provider-to-alt.log, sha256 `20974436449eb2dfc6f4f381feea2fbba9faef635688bcb38fa72ee04527fc01`
```
view=probe seconds=120 interval=0.5 start_utc=2026-12-28T12:26:43.206Z
12:26:43.2 marketplace_api=200
12:26:43.2 provider=200
12:27:03.5 provider=000
12:27:06.0 provider=200
  provider outage_s=2.5
end_utc=2026-12-28T12:28:43.016Z
SUMMARY marketplace_api samples=256 ok=256 non200=0 outages=0 longest_outage_s=0 still_down=no
SUMMARY provider samples=256 ok=251 non200=5 outages=1 longest_outage_s=2.5 still_down=no
```

r2-provider-back.log, sha256 `1e72a6837bbc2611beeab3341713b6bd4d6b62173467ea9fd0fbd22bd5081e08`
```
view=probe seconds=120 interval=0.5 start_utc=2026-12-28T12:28:53.985Z
12:28:53.9 marketplace_api=200
12:28:53.9 provider=200
12:29:14.4 provider=000
12:29:17.2 provider=200
  provider outage_s=2.9
end_utc=2026-12-28T12:30:53.224Z
SUMMARY marketplace_api samples=256 ok=256 non200=0 outages=0 longest_outage_s=0 still_down=no
SUMMARY provider samples=256 ok=250 non200=6 outages=1 longest_outage_s=2.9 still_down=no
```

r3-marketplace-to-alt.log, sha256 `96e24847ec9d8954e70a5c66804fd227ce3fb83796e7e720d2943574fd35b739`
```
view=probe seconds=150 interval=0.5 start_utc=2026-12-28T12:31:04.099Z
12:31:04.1 marketplace_api=200
12:31:04.1 provider=200
12:31:24.3 marketplace_api=000
12:31:28.7 marketplace_api=200
  marketplace_api outage_s=4.4
end_utc=2026-12-28T12:33:34.059Z
SUMMARY marketplace_api samples=317 ok=308 non200=9 outages=1 longest_outage_s=4.4 still_down=no
SUMMARY provider samples=317 ok=317 non200=0 outages=0 longest_outage_s=0 still_down=no
```

r4-marketplace-back.log, sha256 `7039890109e44803e316d95062888c47a8c4e5651cf47dc8adab4ab174e34c8b`
```
view=probe seconds=150 interval=0.5 start_utc=2026-12-28T12:33:44.997Z
12:33:45.0 marketplace_api=200
12:33:45.0 provider=200
12:34:05.5 marketplace_api=000
12:34:09.9 marketplace_api=200
  marketplace_api outage_s=4.4
end_utc=2026-12-28T12:36:15.397Z
SUMMARY marketplace_api samples=311 ok=302 non200=9 outages=1 longest_outage_s=4.4 still_down=no
SUMMARY provider samples=311 ok=311 non200=0 outages=0 longest_outage_s=0 still_down=no
```

l1-provider-restarts-under-v1.log, sha256 `1e3eca1565e65f7e4e712858d99d6e7c5407605db25119435c1cff1a4d85bb78`
```
view=probe seconds=240 interval=0.5 start_utc=2026-12-28T12:37:16.743Z
12:37:16.7 marketplace_api=200
12:37:16.7 provider=200
12:37:27.1 provider=000
12:37:29.4 provider=200
  provider outage_s=2.3
12:37:45.1 provider=000
12:37:48.1 provider=200
  provider outage_s=2.9
12:38:04.2 provider=000
12:38:06.6 provider=200
  provider outage_s=2.4
12:38:22.9 provider=000
12:38:27.1 provider=200
  provider outage_s=4.2
12:38:42.3 provider=000
12:38:46.0 provider=200
  provider outage_s=3.6
12:39:04.8 provider=000
12:39:09.6 provider=200
  provider outage_s=4.9
end_utc=2026-12-28T12:41:16.367Z
SUMMARY marketplace_api samples=490 ok=490 non200=0 outages=0 longest_outage_s=0 still_down=no
SUMMARY provider samples=490 ok=452 non200=38 outages=6 longest_outage_s=4.9 still_down=no
```

l2b-marketplace-restarts-under-v1.log, sha256 `025cb30ddb8ebef84bea91b5f995e719bad84029339e3a5b24e5993b61da92a1`
```
view=probe seconds=200 interval=0.5 start_utc=2026-12-28T12:49:40.202Z
12:49:40.2 marketplace_api=200
12:49:40.2 provider=200
12:49:50.0 marketplace_api=000
12:49:55.0 marketplace_api=200
  marketplace_api outage_s=5.0
12:50:10.1 marketplace_api=000
12:50:14.5 marketplace_api=200
  marketplace_api outage_s=4.4
12:50:30.9 marketplace_api=000
12:50:34.7 marketplace_api=200
  marketplace_api outage_s=3.9
12:50:51.1 marketplace_api=000
12:50:54.9 marketplace_api=200
  marketplace_api outage_s=3.8
12:51:11.2 marketplace_api=000
12:51:14.5 marketplace_api=200
  marketplace_api outage_s=3.3
12:51:30.1 marketplace_api=000
12:51:34.6 marketplace_api=200
  marketplace_api outage_s=4.5
end_utc=2026-12-28T12:53:00.509Z
SUMMARY marketplace_api samples=421 ok=370 non200=51 outages=6 longest_outage_s=5.0 still_down=no
SUMMARY provider samples=421 ok=421 non200=0 outages=0 longest_outage_s=0 still_down=no
```

The first L2 attempt (idle) has log sha256 `627f44d757196efe62819a21fbab53aa875368703b0f1a37111e577c7c7647ef`; its summary lines are in section 4.1.
