# AH-V11b: existing observability and engineering-dashboard inventory (23 Dec 2026)

## Scope
Directive section 23 (observability and governance), Addendum 01 sections 20 (runtime bottleneck prevention), 22 (engineering observability dashboard), 23 (daily report). Read-only. Sources: `origin/main` of kiorly-clinic (git show/grep after one `git fetch`), `gh api` raw reads of kiorly-backend-components and kiorly-workspace (~16 GitHub API calls; `gh search code` returned unparsable output, so I did not use it), and a local checkout of kiorly-marketplace (HEAD 12116eb5, 20 Dec, STALE). Marketplace and provider-services current main was not grepped for request-level headers: UNVERIFIED for those two. Baseline numbers are not repeated here (see `_docs/ci-speed/`). No DeepSeek rows duplicated (B1, B4, B7, B9, B3, B6).

## Findings (ranked)

1. **No request-level correlation id or trace propagation exists in Clinic code.** CODE-READ: grep of `apps/api/src` and `infra` on origin/main for `x-request-id`, `x-correlation-id`, `traceparent` finds only push-payload keys. The only `correlationId` hits are domain ids (`integration-webhook.service.ts:286` sets `correlationId: deliveryId`; inbound dead-letter, consent events). Marketplace local checkout (stale): 123 `correlationId` occurrences, all in provider-site journey services (domain journey ids, e.g. `journey-core.ts`), no header propagation. Consequence: "tracing, correlation ids, cross-service latency" (directive 23) is MISSING end to end, and this matters most for the new marketplace to provider-services hop.
2. **OpenTelemetry/Sentry is a stub.** CODE-READ `apps/api/src/observability/telemetry.bootstrap.ts`: reads `SENTRY_DSN` / `OTEL_EXPORTER_OTLP_ENDPOINT` and only writes a log line plus an `unhandledRejection` handler. No SDK, no spans, no `prom-client`, no `@opentelemetry` dependency found in Clinic (grep, origin/main). Do not count OTel as existing.
3. **Process-local SLO and burn-rate view exists, off by default.** CODE-READ `observability/slo/{slo.controller,slo.service,slo-definitions,api-stats}.ts`: per-route-class availability and latency objectives, 5m/30m/1h burn windows, Prometheus text at `GET /platform/observability/slo/metrics`; platform super-admin only; 404 unless `SLO_STATS_ENABLED=true`; one hour of in-memory data, per process (lost on restart, not aggregated across instances). Targets are labelled engineering proposals. Reusable shape for error budgets and SLOs.
4. **CloudWatch/SNS alarms are the real infra monitoring (Clinic only).** CODE-READ `infra/tofu/modules/aws/observability/main.tf`: SNS topic, alarms for App Runner 5xx/p95/at-max, RDS CPU/storage/connections, Lambda errors, a `aws_cloudwatch_dashboard`, AWS Budgets (line 315). `safety-alerts/main.tf`: log metric filter and alarms (latency, failed, undelivered, job runner errors). `container-service/main.tf:97` attaches X-Ray IAM policy only (no evidence X-Ray is used). Kiorly Clinic only: CODE-READ shows no equivalent module read for marketplace/provider (UNVERIFIED there). Product repos on kx-test use compose with Caddy plus container healthchecks and a shared logging anchor (workspace `infra/tofu/deploy/compose/docker-compose.yml`); no Prometheus/Grafana/Loki there (grep, CODE-READ).
5. **Health endpoints exist and are safe by design.** CODE-READ backend-components `src/health/health.controller.ts` (`/health/live`, `/health/ready`, `/health/providers`, detail internal-only via `hasInternalHealthAccess`), `src/service-profile/service-health.ts` (`/health/service`, peer state informational only, `ready` never reads the peer, so a dead peer cannot make a service unready). Good fit for failure-isolation evidence; there is no aggregator that polls both services and records history.
6. **Circuit breaker, outbox and queue health exist as code, not as a visible metric.** CODE-READ backend-components `service-ports/circuit-breaker.ts` (closed/open/half-open, in-process), `pay/psp-breaker.ts`, `outbox/outbox.service.ts` (8 attempts, exponential backoff capped 300 s, DEAD state), `enterprise-ops/platform-health-ops.ts` (outbox pending/failed/dead to NORMAL/WATCH/ELEVATED). Clinic `operational-alerts.ts` lists 8 alert ids including `OUTBOX_PENDING_LAG`, `FLAG_SNAPSHOT_STALE` (this covers "configuration snapshot age" for flags), `INTEGRATION_FAILURE_SPIKE`; `ObservabilityHealthService` ticks hourly. Breaker state and retry counts are not exported anywhere (no gauge); UNVERIFIED whether any dashboard shows them.
7. **Control Center has runtime-health views, none for engineering.** CODE-READ marketplace `apps/ops/src/pages/ControlCenterHealthPage.tsx` (R-19: reads `/health/ready`, `/admin/outbox`, `/admin/integrations-center`; no new system of record), plus ControlCenterQueues, Executive, Reporting, UnitEconomics, ProductAdoption, Flags, PayOps pages (253 files in `apps/ops/src/pages`). backend-components `src/ops/{internal-dashboards,executive-dashboard,ops-queue-board,audit-integrity}.*`, `src/status/*` (public status), `pay/pay-metrics-scrape.controller.ts` (metrics scrape for payments). These are customer/business-facing or operator runtime views; nothing shows CI, agents, PRs or runners. `ShallControlCenter` on disk is the founder's personal remote-control app (apps `local-runtime`, `remote-relay`), not the Kiorly Control Center (CODE-READ directory listing); do not integrate with it.
8. **Engineering data today lives in markdown plus ad-hoc JSON, no time series.** MEASURED/CODE-READ:
   - `_docs/ci-speed/CI_SPEED_LOG.md` (50 lines, 1 dated entry, 23 Dec 00:27Z): hand-written markdown table per day, P50/P95/max/runner min/queue/failed/reruns per repo and side (main/PR). Not machine-readable; the file itself notes baseline used p90 and counted cancelled runs, this log uses P95 and excludes them, so series are not comparable across the two.
   - `CI_BASELINE_2026-12-22.evidence.json` and `BASELINE_MARKETPLACE_PROVIDER_2026-12-23.evidence.json`: per-snapshot JSON (keys `meta`, `repos`, `marketplace_two_service`; per repo `ci_main`, `ci_pr`, `job_stats_*`, `all_workflow_*`, run ids). A good source schema, but one file per snapshot, not appendable.
   - workspace `scripts/ci-metrics.mjs` and `_docs/ci-metrics/CI_METRICS_2026-12-21.md`: single-purpose `gh run list --limit 80` per repo (median, p95 including queue, duplicate heads). Old repo list (six repos), different definition of duration.
   - workspace `scripts/dup-watch.mjs`, `.github/actions/dup-watch`, `.dup-watch.baseline.json` (counts-only caps committed; full detail kept in `_private-findings/dup-watch/`, never in a repo), daily job `kiorly-dup-watch-daily` (07:17), mailbox FYI only on change.
   - Scheduler: `kiorly-ci-speed-daily-review` (daily ~04:24, lastRun 23 Dec 00:24Z), `kiorly-dup-watch-daily`, `kiorly-passport-queue-runner`, `kiorly-separation-coordinator-runner` (all local scheduled-tasks; run only while the app is open and the computer awake).
   - Agent coordination: `_docs/agent-mailbox/COORDINATION_BOARD.md` (hand-regenerated by the coordinator, owner column and STALE marks), claims table in `_docs/LLM_HANDOFF.md` section 0b, mailbox files plus `scripts/mailbox-notify.sh` (one metadata-only comment on issue #418) and `scripts/mailbox-watch.sh --once` (cursor in `~/.kiorly-mailbox/<agent>.cursor`, outside repos). Mailbox filenames carry UTC timestamp, sender, receiver and type, so message counts and response time are derivable by script; claim ages are in a markdown table (parsable).
   - kiorly board (`data/questions.json`, per memory): not located in any repo I read: UNVERIFIED.
9. **Other existing signals usable for the dashboard:** `public-sites-uptime.yml` (workspace; every 15 min, gated off by `PUBLIC_SITES_LIVE`), `drain-superseded-ci.yml` (marketplace; superseded run cancellation), `infra-plan.yml`/`drift.yml` (drift status), `scripts/cicd-post-deploy-smoke.sh` (clinic), `perf/k6` and `perf/lighthouse` (clinic; load/perf scripts, results not published anywhere I saw), `Docs/QA_OBSERVABILITY.md` (states dashboards are "panel definitions + query hints, not in-app UI").

## Capability matrix (directive 23, addendum 22 and 20)
Legend: EXISTS / PARTIAL / MISSING. "Runtime svc" = would adding it force a new always-on service. Cost is incremental.

| Capability | Status | Where (evidence) | Cheapest way | Cost | Mandatory runtime svc |
|---|---|---|---|---|---|
| Dependency visualization | PARTIAL | DeepSeek AH-B1 (not mine) | render B1 output as Mermaid/HTML in report | 0 | no |
| Tracing / correlation ids | MISSING | grep: only domain ids; `telemetry.bootstrap.ts` stub | tiny shared middleware in backend-components (generate/forward `x-request-id` + W3C `traceparent`, add to log lines); no collector needed | small code, 0 infra | no |
| Cross-service latency | PARTIAL | SLO stats per process (flag off); CloudWatch p95 alarm (Clinic only) | enable `SLO_STATS_ENABLED` on TEST, scrape `/slo/metrics` from the daily job | 0 | no |
| Per-service and dependency health | PARTIAL | `/health/live,ready,service` exist; no history | daily/ 15-min `gh` workflow `curl`s health URLs (TEST) and appends status | 0 (Actions minutes) | no |
| Circuit-breaker state, retries | PARTIAL | `circuit-breaker.ts`, `outbox.service.ts` in code; not exported | add breaker/outbox gauges to the existing health JSON or SLO metrics | small | no |
| Queue health | PARTIAL | outbox stats at `/admin/outbox`, `OUTBOX_PENDING_LAG` alert | read the same admin endpoint from the daily job (needs a service token: do not store in docs) | 0 | no |
| DB consumption | PARTIAL | CloudWatch RDS alarms (Clinic) | CloudWatch GetMetricData in daily job if an AWS read role exists (UNVERIFIED); else skip | 0 | no |
| Release version visibility | PARTIAL | `scripts/write-build-id.mjs` (web), deploy workflows | read deployed build id from `/health` or a `version` field; append per day | 0 | no |
| Configuration snapshot age | PARTIAL | alert `FLAG_SNAPSHOT_STALE`; flag LKG cache PRs (lab #38, pharmacy #48) | surface the same value in health JSON | small | no |
| Error budgets / SLOs | PARTIAL | `slo-definitions.ts` (proposals, unvalidated) | publish current burn from `/slo` into daily row | 0 | no |
| Tenant aggregates | MISSING (engineering) | tenant data exists only in product DBs | out of scope for engineering view; privacy risk, keep out of CI artifacts | n/a | no |
| Regional health | MISSING | `platform/data-cells.json` defines cells; no probes | add per-region health URL list to the probe job when regions exist | 0 | no |
| Deploy and rollback evidence | PARTIAL | deploy workflows run history; mailbox FYIs; CI log text | `gh run list --workflow deploy*` into daily row (deploy count, failures, last success sha) | 0 | no |
| CI by repo, P50/P95, queue, runner minutes, failed/rerun | EXISTS (manual) | `CI_SPEED_LOG.md`, evidence JSON | make the daily job write a JSON row (schema below) | 0 | no |
| Slowest 10 workflows/suites/shards | PARTIAL | one-off in evidence JSON (`job_stats_*`) | same job, top-N from jobs endpoint | ~1 API call per sampled run | no |
| Push-to-merge-ready, PR congestion | MISSING | log says "not measured (needs PR timeline data)" | `gh pr list --json createdAt,mergedAt,statusCheckRollup` per repo | ~1 call/repo | no |
| Flaky tests (owner, first/last seen) | MISSING | only "duplicate heads" proxy in `ci-metrics.mjs` | derive from runs with attempt>1 plus failing job/step names into `flaky.json` | 0 | no |
| Cache effectiveness, duplicate builds, artifact reuse | PARTIAL | cache-hit noted by hand for two-service-prepare | parse step names/outputs from job logs (heavier) or have workflows emit a `cache_hit` annotation | medium | no |
| Superseded-run savings | PARTIAL | `drain-superseded-ci.yml`; cancelled counts in runs | count cancelled runs and their runner minutes | 0 | no |
| Agent waiting / blocked time, active agents | PARTIAL | mailbox files, claims table, COORDINATION_BOARD | script over `_docs/agent-mailbox` filenames and claims table (counts, ages, STALE); blocked time stays a manual field | 0 | no |
| Architecture violations | PARTIAL | `architecture.yml` (workspace), dup-watch caps, naming gate | run existing checks and record counts only | 0 | no |
| Dependency health | MISSING | no Renovate/Dependabot evidence read; UNVERIFIED | `npm outdated --json`/`npm audit --json` counts in a scheduled run, counts only | 0 | no |
| Runtime performance (endpoint, N+1) | PARTIAL | k6/lighthouse scripts in clinic; SLO view | schedule k6 smoke on TEST weekly, store summary numbers | 0 to small | no |
| Spend, capacity forecast | MISSING | AWS Budgets (Clinic infra); GitHub Free minutes not tracked | `gh api /users/mshall/settings/billing/actions` (if token scope allows, UNVERIFIED); model separate from measurements | 0 | no |
| Control Center integration (no mandatory dependency) | PARTIAL | ControlCenterHealthPage pattern (read-only aggregation, unavailable sources labelled) | optional: later add one read-only page that reads the committed JSON; engineering view must work without it | small, later | no (must stay optional) |
| No sensitive data in logs/traces/CI artifacts | PARTIAL | `/health/providers` never returns values; gitleaks workflows; privacy rules in AGENTS | add a deny-list assert in the report generator (no tokens, emails, tenant ids) | 0 | no |

No capability above needs a new mandatory runtime service if the daily job and static report are used.

## Recommended cheapest consolidated view
Extend the existing `kiorly-ci-speed-daily-review` (no second scheduler, per addendum 23). Each run, after measuring:
1. Append ONE JSON object per day to a counts-only, no-secret file `_docs/ci-speed/metrics/daily.jsonl` in kiorly-clinic (or the workspace repo; both are public: counts only, no tenant, run log text or names of people).
2. Regenerate a static `_docs/ci-speed/DASHBOARD.md` (and optional single-file `DASHBOARD.html` with inline SVG sparklines) from the last N rows: today vs previous day, 7-day median, original baseline (rows with `kind:"baseline"`), and targets; Arabic headings with English component names per addendum 23. Put it in `[skip ci]` commits.
3. Optionally publish the same HTML as a private artifact (claude-artifacts) for the founder, since the repos are public and per-run ids and failure names may be sensitive. Decide with the founder which of the two.
4. Keep the existing markdown log as the human narrative; the JSONL is the source of truth for trends. Raw `gh` evidence JSON stays per-snapshot under `_docs/ci-speed/evidence/` or `_private-findings`.
Why: zero new services, zero new spend, reuses `gh` auth the job already has, comparable rows, diff-reviewable in git. Costs: about 1 API call per sampled run for job stats, so bound sampling (n<=20 main, n<=10 PR, as the log already does) and cache per run id.

## Proposed minimal schema for `daily.jsonl` (one line per UTC day per `scope`)
```
{
 "v": 1,
 "date": "2026-12-23",              // UTC day, key with scope
 "kind": "daily|baseline",          // baseline rows are frozen (2026-12-22 and 2026-12-23 snapshots) and never rewritten
 "snapshot_utc": "2026-12-23T00:27Z",
 "method": {"tool":"gh x.y","duration":"run startedAt..updatedAt, latest attempt","percentile":"R-7","excludes":["cancelled"],"queue":"job created..started"},
 "ci": [                           // one object per repo x side
  {"repo":"marketplace","side":"main|pr","workflow":"ci","n":19,
   "p50_min":36.1,"p95_min":63.2,"max_min":71.7,
   "runner_min_p50":119.9,"queue_p50_min":0.12,"queue_p95_min":1.24,
   "failed":6,"cancelled":1,"reruns":1,"superseded_runner_min":null,
   "sample_ok": true}             // false when n<10: report must print "insufficient sample", no percentages
 ],
 "slowest": {"jobs":[{"repo":"..","job":"api-integration (4)","min":10.1}], "shards":[...]},
 "merge_flow": {"repo":"marketplace","pr_to_merge_ready_p50_min":null,"open_prs":0,"stale_prs_gt3d":0},
 "deploy": [{"repo":"clinic","workflow":"deploy","runs":3,"failed":0,"last_success_sha":"abcd123"}],
 "flaky": [{"id":"sig-hash","repo":"..","name":"..","count":2,"first_seen":"..","last_seen":"..","owner":null,"status":"open"}],
 "health": [{"service":"marketplace","env":"test","live":"ok","ready":"ok","peer":"ok","version":"sha"}],
 "arch": {"dup_watch_families":0,"naming_gate_fail":0,"new_cross_repo_imports":0},
 "agents": {"mailbox_msgs_24h":0,"open_claims":0,"stale_claims":0,"blocked_agents":0},
 "capacity": {"peak_concurrent_jobs":19,"github_free_job_limit":20,"limit_hit":true,"source":"MEASURED|MODEL"},
 "evidence": ["run:51202745982","file:_docs/ci-speed/evidence/2026-12-23.json"],
 "labels": {"estimates":[], "unverified":[]}
}
```
Rules: baseline rows tag every number with the definition used (p90 vs P95, cancelled in/out) so a comparison is only drawn between rows with the same `method`; "7-day" = median of the last 7 daily rows, shown only if >=5 exist; flag >10% sustained degradation only when 3 consecutive daily rows exceed baseline and `n>=10` (addendum 11); one row per day is idempotent (job overwrites today's line, never earlier ones). Never store run log text, user names, emails, tokens, tenant ids or patient data.

## Risks
- Public repos: failure names, run ids and org metrics in public docs; keep counts-only or use the private artifact path (AGENTS public-repos rule).
- Two definitions of duration (p90 incl. cancelled vs P95 excl.; `ci-metrics.mjs` includes queue) will silently corrupt trends if rows are mixed.
- The daily job runs only while the app is open and the computer awake; a gap day must write `"missing": true`, not be interpolated.
- GitHub API rate limit is shared by 20 agents; the job must cap calls and cache per run id.
- Process-local SLO stats vanish on restart and are per instance; do not present them as service-wide error budgets. All SLO targets are unvalidated proposals.
- Instrumenting correlation ids touches every service: do it once in backend-components (shared-components rule), and do not log request bodies.
- Health probes from CI must not use real credentials; only public `/health/live` and `/health/ready` (minimal status), never `/health/providers`.

## Recommended next actions
| # | Action | Owner (proposed) | Priority |
|---|---|---|---|
| 1 | Freeze the 22 and 23 Dec baselines as `kind:"baseline"` rows with explicit `method`; agree one duration definition | claude (coordinator, owns ci-speed log) | P0 |
| 2 | Add JSONL append + static DASHBOARD.md/HTML generation to the existing daily job; first fields: ci, slowest, deploy, flaky (from attempt>1), agents (mailbox/claims counts) | claude (cost/capacity/dashboard per tracker V11) | P1 |
| 3 | Add merge-flow measurement (PR created to merged / checks green) and superseded-run minutes | deepseek (data collection) | P1 |
| 4 | Shared correlation-id/traceparent middleware + log field in kiorly-backend-components, then adopt in marketplace and provider-services (needed by tracing and by failure-isolation evidence) | architecture owner for backend-components | P1 (P0 if cross-service latency evidence is required for the separation sign-off) |
| 5 | Probe job: `/health/live`+`/health/ready` for TEST services into `health` field; enable `SLO_STATS_ENABLED` on TEST for a measured week | claude / TEST deploy owner (needs founder TEST authorisation already given for TEST) | P1 |
| 6 | Export breaker state, outbox pending/dead and flag snapshot age as gauges in the existing SLO metrics output | backend-components owner | P2 |
| 7 | Optional later: read-only Control Center page that renders the committed JSON (pattern of ControlCenterHealthPage); keep optional | Control Center lane | P3 |
| 8 | Dependency-health counts (npm outdated/audit) and k6 smoke summaries on a weekly schedule | deepseek (repo health) | P2 |

## Open questions
1. Repos are public: publish the dashboard in-repo (counts-only) or as a private artifact only? (founder)
2. Is there an AWS read role the daily job may use for CloudWatch/Budgets, or do we stay on GitHub-only data? (UNVERIFIED)
3. Does marketplace/provider-services main contain any request-id middleware or tofu monitoring? I only had a stale (20 Dec) marketplace checkout and no provider-services read.
4. Where does the "kiorly board" data (`data/questions.json`) live today? Not found.
5. Does the GitHub token used by the job have the billing scope to read Actions minutes? (UNVERIFIED)
6. Should the dashboard cover only Clinic+Marketplace+Provider first, or all 12 repos in the CI log from day one?
