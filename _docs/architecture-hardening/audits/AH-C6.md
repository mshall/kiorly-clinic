# AH-C6: Tenant and regional isolation review (directive section 17)

Read-only. Evidence labels: CODE-READ (repo@origin/main, file:line), MEASURED (command, number), UNVERIFIED.
Revisions read via `git show/grep origin/main` in existing checkouts (no fetch, no API-heavy use, 3 `gh api` tree/commit calls only):
marketplace `ae689c65` (= GitHub main at read time, MEASURED via `gh api .../commits/main`), backend-components `4de02872` (= GitHub main), provider-services local origin ref `addcd9cb` (GitHub main was `0c70268f` at read time, so provider reads may be up to a few commits stale; UNVERIFIED delta).
Local main checkouts are stale (marketplace local HEAD `12116eb5`); not used.

## Scope
Tenant context and region/market context: how established, propagated over signed service ports, into DB queries, caches, jobs; quotas / noisy neighbour; regional config and residency; hard-coded region/provider assumptions; cross-border replication paths. Not covered: dependency graph (AH-B1), handles (AH-B4), UI (AH-B9), schema ownership (AH-B3), build (AH-B6), baseline (AH-B7). Aesthetics excluded. Nothing was run; no experiment executed.

## Findings (ranked)

### F1 (P0 gap): "region" is not a runtime concept; the data cell is configuration metadata only
- `dataCell` appears only in config/onboarding code: `apps/api/src/growth/markets/config-bundle.ts:19,27`, `onboarding-steps.ts:64-66`, `market-onboarding.service.ts:86-98`, default `growth-defaults.ts:144` (`dataCell: 'frankfurt'`). No consumer routes DB, storage, queue or peer URL by cell (grep `\.dataCell|dataCell\b` over apps excluding web/ops: only those files). CODE-READ.
- ADR-055 states it itself: "a second cell and cross-cell routing do not exist" (`Docs/adr/ADR-055-market-by-configuration.md`, status Proposed, unsigned). CODE-READ.
- `platform/data-cells.json`: cells `frankfurt` (AWS eu-central-1) and `cairo` (AWS **me-south-1**, status `prepared-not-deployed`); `marketProductionBinding` = EG -> frankfurt, path A, legal gate "pdpc ... cross-border-transfer-licence-or-gov-approval-frankfurt-before-live-phi". CODE-READ.
- DIRECTIVE section 17 says Egypt production = Huawei Cairo, UAE = AWS, KSA = approved provider. Repo reality: Egypt data is bound to AWS Frankfurt; "cairo" cell is an AWS region (me-south-1 is Bahrain, not Cairo; naming is misleading), no Huawei, UAE or KSA cell exists. LLM_HANDOFF.md:215 says Egypt-on-Huawei "is a decision, not provisioned; region availability, residency and approvals unverified". CODE-READ + UNVERIFIED (Huawei).
- The data-cell loader reads a file by relative cwd path or falls back to an embedded list (`data-cells.ts:10-18`); the embedded fallback silently reports Frankfurt-only (`deployed: ['frankfurt']`). A deployment without the file does not fail, it degrades to the embedded answer. CODE-READ.

### F2 (P0 gap): one global database and one global peer per service = single failure and residency domain for all markets
- Provider service has one `DATABASE_URL` (`apps/api/src/provider-bootstrap.ts:15`, `apps/api/prisma.config.ts:8`); marketplace likewise. All markets share one schema (provider 287 models, marketplace 590 models, MEASURED `grep -c '^model '`). Market is a column, not a placement: 49 `market` columns in the provider schema (many `@default("EG")`), 141 market-ish lines in marketplace schema (MEASURED). CODE-READ.
- Service ports: one URL per callee zone `SEPARATION_PEER_<ZONE>_URL` and a single pair secret `portSecrets(env)[0]` (backend-components `src/service-ports/port-config.ts:37-38`, `http-port-transport.ts:30`). No per-region peer selection, no per-region secret. CODE-READ.
- Consequence: a region-specific deploy, rollback or failure cannot be isolated by construction; a second region would need a second full stack plus routing that does not exist. IaC covers only AWS Frankfurt (`infra/tofu/live/{prod,staging}/frankfurt/*`; modules only under `modules/aws/`; no Huawei module in marketplace; `README.md:10` precondition provider region == data-cells.json). CODE-READ. (Workspace repo may hold a Huawei module per LLM_HANDOFF; not read, UNVERIFIED.)

### F3 (P0 gap): signed port envelope carries no tenant/market/region claim
- Signature covers caller (`svc:<name>`), timestamp, nonce, method, path, body hash (`port-signing.ts:12-18,35`); optional idempotency header. Tenant/market only travel inside the body, are not bound to the key id, and the callee cannot enforce "caller X may act only for market Y / org Z". Optional caller allow-list exists (`SEPARATION_PORT_ALLOWED_CALLERS`, `port-config.ts:40`) but is by caller name only and defaults to any holder of the pair secret. Wire contract doc has no tenant/market/region language (grep of `docs/PROVIDER_PORTS_WIRE_CONTRACT.md`: none; 36 lines). CODE-READ.
- Handles take `market` as an explicit argument (`publicDecision(market, ...)`, `assertBookingOpen(market, ...)`, provider `marketplace-handles.ts:9-10`), i.e. caller-asserted. CODE-READ.

### F4 (P0 gap): tenant isolation is application-level only; no database enforcement and no ambient context
- Zero `CREATE POLICY` / `ROW LEVEL SECURITY` in all three repos (MEASURED: `git grep -l -i` count 0 each). No per-tenant schema (`?schema=public`). CODE-READ.
- No request-scoped context object: AsyncLocalStorage/nestjs-cls hits: marketplace 2 files, provider 0, backend-components 2 (MEASURED counts; content not inspected, relevance UNVERIFIED). Tenant/market is passed as a parameter or recomputed per service. CODE-READ.
- Positive: provider authorises org-scoped actions through a central `identity.authorize(prisma, sub, permission, { organizationId })` (e.g. `professional/organization.service.ts:20-21,36`), deny-by-default pattern with `ORGANIZATION_SCOPE_FORBIDDEN`. Positive: shared kernel `assignment-scoped-query.ts` builds OR-of-complete-tuples query filters with dimensions product|country|organization|tenant|... and fails closed on dimensions without a column (`tupleEnforceable`, backend-components). CODE-READ.
- Gap: adoption of that kernel for row queries is thin: marketplace imports it in 3 non-test files (1 real query use: `growth/provider-acquisition/provider-acquisition-scope.ts`, 2 only use `isAssignmentEffective`); provider 0 files (MEASURED `git grep -l`; provider may use a vendored copy, UNVERIFIED). Provider tenant filters are hand-written `where: { organizationId }` per service. Consistency across ~hundreds of queries is unproven (no scan done; a lint/scan would be the evidence).
- Tenant columns are inconsistent: provider schema has `clinicId` x22, `organizationId` x23, `orgId` x6, `tenantId` x8, `market` x49 (MEASURED regex count of field names). No single tenant key name.
- Audit rows (`AuditLog`) have no tenant, market or region column in either schema (provider schema:106, marketplace schema:110; fields actor, action, resource, resourceId, metadata, createdAt). A "regional audit log" per directive cannot be sliced or shipped by region without parsing `metadata`. CODE-READ.

### F5 (P1 gap): caches are mostly per-instance and keyed by kind+market, not tenant; no tenant-aware cache contract
- `GrowthConfigService` cache key `${kind}|${market}` (`growth-config.service.ts:116-122`): market-aware, in-memory per process, TTL-bound. Good for market; no tenant dimension (config scopes are GLOBAL|MARKET|ORG; ORG not in the cache key shown). CODE-READ (ORG-scope cache leak not tested, UNVERIFIED).
- `DegradedCache` (provider directory fallback, `marketplace-search/degraded-cache.ts`): in-memory, key = query string, 200 entries, 6 h TTL; public directory data only. Not a tenant leak by content, but not region-aware (one stale answer across markets if the query lacks `market`; `market` is in the allowed query keys, `marketplace-search.service.ts:5`, so likely in key; key construction not read, UNVERIFIED).
- No shared cache (Redis) found in the three repos' code paths read. UNVERIFIED for infra.

### F6 (P1 gap): no per-tenant quota or noisy-neighbour control; outbox is a single global queue
- Rate limiting exists only on public/partner endpoints, keyed by client hash or IP hash (`growth-limiter.ts:33` key `growth:<bucket>:<ipHash>`; `widget-limiter.ts:32`; partner onboarding; KPI). Shared Postgres `RateLimitBucket` table, fixed windows (backend-components `src/common/rate-limit.ts:19-31`). No global APP_GUARD throttler in provider (`APP_GUARD` only in widget module) or marketplace (only `SiteRoleGuard`). No per-tenant/per-market API quota. CODE-READ. Assistant has per-phone and global concurrency (`assistant.config.ts:20,41`: 30/h per number, concurrency 50), global, not per tenant. CODE-READ.
- Rate-limit counters live in the primary DB (hot-path write per hit): a flood from one tenant contends on the same DB as everyone (design, not yet measured). UNVERIFIED impact.
- Outbox (`src/outbox/outbox.service.ts:49-54`): `findMany` status PENDING|FAILED, `orderBy [aggregateId asc, createdAt asc]`, `take 50`, polled every 5 s, delivered sequentially in the loop, no tenant/market column on `OutboxEvent` (provider schema:3162). Observations: (a) head-of-line: ordering by aggregateId is not fair across tenants, one tenant with many due rows can occupy successive batches; (b) a slow target (timeouts) serialises the whole batch; (c) no row claim (`SKIP LOCKED`/lease) visible in the read, so two API instances could deliver the same row twice (mitigated only by idempotency keys, `dedupeKey` unique on enqueue). CODE-READ for absence in lines 49-64; effect UNVERIFIED (no run).
- Port breaker is per port name per process (`http-port-transport.ts:18-24`), not per tenant/market; a bad market/tenant payload that causes 5xx trips the breaker for all tenants of that port (4xx do not, `:47`). CODE-READ.
- Timers: `setInterval` jobs in services (`booking.service.ts:110,112` hold expiry, nightly reconcile at UTC hour 2) run per instance, iterate all tenants/markets; no per-market scheduling or timezone (nightly is UTC, not market-local). CODE-READ.

### F7 (P1): hard-coded region/provider assumptions
- `@default("EG")` on many provider-schema `market` columns (e.g. schema lines 39, 364, 482, 539, 612, 706 ...) and marketplace (`Docs`: `market String @default("EG")` at schema lines ~360, 490, 546). A write without market silently lands as Egypt: a wrong-region failure mode, not a loud one. CODE-READ.
- Market code guard exists: unit test `no-market-literals.unit.spec.ts` forbids EG|SA|AE literals outside two allow-listed files in growth, public-site, widget, engagement, market, ai-gateway/assistant roots only; other roots unguarded. ADR-055 itself lists remaining EG consumers (reward currency strings, assistant money formatting, marketing quiet hours, preference-centre default). CODE-READ.
- AWS-specific: tofu modules AWS-only; ACM, WAF, KMS(DNSSEC) in us-east-1 (`dns-certs/main.tf:1,89`; `live/*/main.tf:27-30`): edge/certs/WAF control plane outside the data cell (global by AWS design; CloudFront serves from global edges, so cached public content is not region-pinned). Secret refs already accept `aws-sm:` and `huawei-csms:` (`growth/admin/config-guardrails.ts:73`): partial cloud abstraction. CODE-READ.
- Amazon Location, SES modules are regional and note the cell region (`modules/aws/location/main.tf:11-12`). CODE-READ.

### F8 (P1 observation): cross-border data paths (no automatic replication found in repo IaC read)
- No RDS read replica / cross-region backup copy / S3 CRR in `modules/aws/database` and `object-storage` (grep for replicat|replica|destination|cross: none apart from CORS referrer policy). `multi_az` is a variable; backups stay in-region by default. CODE-READ (absence).
- Real cross-border risk is not storage replication but (a) the single-cell design itself: Egypt data in Frankfurt is a cross-border transfer by construction, gated only by a legal note (`legalGate` string in data-cells.json), not a technical control; (b) third-party processors: WhatsApp, PSP, SMS/email, AI model provider (assistant `model.mode: 'mock'` by default, `assistant.config.ts:41`), maps. Their processing regions are not recorded per market in code. UNVERIFIED.
- Observability/alerts (`growth-alarms`) and CI logs: whether logs contain regional identifiers or leave the region not examined. UNVERIFIED.

### F9 (P2): cross-market config sharing by default
- A MARKET scope without its own version falls back to GLOBAL (`growth-config.service.ts:375-379` comment/logic) and new markets default to the single Frankfurt cell ("sameCellMarkets" computed, `market-onboarding.service.ts:97-98`): by design for onboarding, but it means a configuration change at GLOBAL scope hits every market at once (no regional rollout stage). CODE-READ.
- `ORG` scope flags exist ("organisation belongs to its country for life", LLM_HANDOFF.md:474) which helps tenant-to-country affinity but there is no DB constraint tying org rows to market. CODE-READ (doc) / UNVERIFIED (constraint).

## Gap table vs directive section 17
| # | Section 17 requirement | Current state (evidence) | Status |
|---|---|---|---|
| 1 | Cloud-provider abstraction where useful | Secret refs accept aws-sm/huawei-csms (config-guardrails.ts:73); IaC AWS-only in marketplace (modules/aws only); ADR-059 aws\|huawei switch in workspace (UNVERIFIED) | PARTIAL |
| 2 | Regional deployment independence | One stack, Frankfurt only; no second cell; ADR-055 says no cross-cell routing | GAP |
| 3 | Regional config | MARKET_PROFILE config scope + versioned maker-checker (ADR-055, unsigned); GLOBAL fallback | PARTIAL (Proposed ADR) |
| 4 | Regional integrations / flags | Flags have MARKET scope and `market.<cc>.live` locked flag; peer URLs and secrets global | PARTIAL |
| 5 | DB placement and data residency | One DB per service in Frankfurt; `dataCell` metadata not enforced at runtime; EG bound to Frankfurt pending legal gate | GAP |
| 6 | Regional failure isolation | Single DB/peer/secret/breaker per service; no per-region failure domain | GAP |
| 7 | Tenant isolation | App-level only; central authorize in provider; scoped-query kernel with thin adoption; 0 RLS; inconsistent tenant key names | PARTIAL |
| 8 | Tenant-aware caching | Config cache keyed kind+market; other caches per-instance in-memory; no tenant-keyed contract | PARTIAL / UNVERIFIED |
| 9 | Tenant-aware jobs | Outbox global, no tenant/market column, no fairness; cron-like timers global | GAP |
| 10 | Message routing and authorization | Signed ports authenticate caller name only; tenant/market not bound; caller allow-list optional | GAP |
| 11 | Regional audit logs | AuditLog has no market/tenant/region column; hash-chain checkpoint exists (AuditChainCheckpoint) | GAP |
| 12 | Quotas, noisy-neighbour | Public-endpoint IP/client limiters only; no per-tenant quota; breaker per port global | GAP |
| 13 | Independent scaling | Per-service scaling exists (two services); per-region/per-tenant none | PARTIAL |
| 14 | Region-specific deploy and rollback | Only `live/{prod,staging}/frankfurt`; no regional pipeline | GAP |
| 15 | Region failure must not interrupt other regions | Cannot be true today: single region | GAP (trivially, no second region) |
| 16 | No automatic cross-border replication of sensitive data | No replication resources found in AWS modules read; but Egypt-in-Frankfurt is a standing cross-border placement gated by legal note only | PARTIAL / legal UNVERIFIED |
| 17 | Country assumptions documented separately | Assumptions scattered (ADR-055, data-cells.json, HANDOFF); no single register | GAP (docs) |

## Proposed synthetic experiments (NOT run)

### Scenario H: tenant overload (noisy neighbour)
Environment: private TEST two-service stack (marketplace + provider, own DB), synthetic tenants only, no PHI, no deploy to shared TEST without coordinator slot; use `tools/synthetic` conventions if suitable.
1. Baseline: 5 synthetic tenants (orgs) across markets EG and one synthetic `ZY`, steady 10 req/s mixed read/booking-intent; record p50/p95/p99, error rate, DB CPU/connections, outbox lag (oldest PENDING age), breaker state per port. 10 min.
2. Overload T1: tenant A raises to 50x on (a) public search, (b) booking intent creation, (c) widget endpoints, (d) enqueue 20k outbox rows with a slow/failing target. Hold 10 min, ramp up and down.
3. Measure on tenants B-E: latency/error delta vs baseline, outbox lag for B-E rows, RateLimitBucket table write rate and lock waits, breaker open events, connection-pool saturation.
4. Variants: A's outbox target returns 5xx (does port breaker open for all tenants?); A sends oversized bodies; two API instances running (duplicate outbox deliveries count).
Pass criteria (proposed, to be agreed): B-E p95 degrades < 20% and error rate < 0.1%; B-E outbox lag < 30 s while A backlog exists; no cross-tenant data in any response; breaker opens only for the failing target scope. Evidence output: JSON metrics + SQL snapshots; label results MEASURED only if executed.
Hypotheses to confirm or refute (currently UNVERIFIED): outbox head-of-line blocking; port breaker shared across tenants; rate-limit table contention; no per-tenant fairness.

### Scenario I: region failure
There is one deployed region, so a true multi-region test cannot run today. Staged plan:
1. Paper/tabletop (no infra): enumerate dependencies per market (DB, S3, KMS, SES, peers, secrets, WAF/ACM in us-east-1, third-party processors) and mark which are region-bound; output = dependency-per-market table.
2. Single-stack fault injection in private TEST: (a) stop provider service: verify marketplace degraded modes (`503 OWNER_PORT_UNAVAILABLE`, DegradedCache, outbox queueing) and recovery time; (b) block marketplace -> provider network path for 10 min then restore: measure outbox backlog drain time and duplicate effects (idempotency keys); (c) simulate DB failover/connection drop; (d) revoke the peer secret and verify fail-closed.
3. Two-cell simulation (after a second cell stack exists in TEST, e.g. two compose stacks named `cell-a`/`cell-b`, each with own DB and own peer URL/secret): fail cell-a completely; verify cell-b markets unaffected (error rate, latency), no cross-cell traffic (network policy/log evidence), global control-plane dependencies (flags, config GLOBAL scope, shared CDN) behaviour with cell-a down.
4. Residency assertion test: tag synthetic records per cell and scan cell-b storage/logs/backups/queues for cell-a markers (expect zero), including observability sinks.
Pass criteria (proposed): cell-b unaffected; cell-a recovery within agreed RTO; zero cross-cell markers.

## Country-specific assumptions and open regulatory dependencies (kept separate; ALL UNVERIFIED unless noted)
Assumptions recorded in code/docs (CODE-READ that the assumption is written, not that it is correct):
- Egypt: production data currently bound to AWS Frankfurt, path A; cross-border transfer needs "PDPC controller-processor and cross-border transfer licence or government approval" before live PHI (data-cells.json legalGate). Founder direction elsewhere: Egypt production on Huawei Cloud Egypt, unprovisioned, "region availability, residency and approvals unverified" (LLM_HANDOFF.md:215).
- The "cairo" cell in data-cells.json is AWS `me-south-1` (UNVERIFIED that it represents in-country Egypt; me-south-1 is Bahrain, so it would not satisfy an Egypt in-country requirement).
- UAE (AWS) and KSA (approved provider): no cell, IaC, config or counsel conclusions found in the three repos (grep of infra and apps). Market profiles for SA and AE exist in code (EG, SA, AE literals allow-listed) for currency/timezone only.
- ADR-055 open item H-14: real second market, regulation, consent regime, residency and cell are founder/counsel decisions.
Open regulatory dependencies (names are topics to confirm with counsel, not claims about content of law): Egypt personal-data law and cross-border licence; health-data localisation rules in Egypt, UAE (federal and emirate health-data rules) and KSA (health-data localisation, regulator approval for approved cloud providers); processor locations for WhatsApp, PSP, SMS, email, AI model provider; log and backup location rules; breach-notification timelines per country; regulator approval for Huawei Cloud Egypt hosting. None verified here.

## Risks
1. Launching a second market before runtime residency enforcement exists would place that market's data in Frankfurt by default (new markets map to the one cell, `market-onboarding.service.ts:97-98`).
2. Application-only tenant isolation: a single missing `where` clause leaks across tenants and nothing at DB level catches it (no RLS).
3. Noisy neighbour on outbox/breaker/rate-limit DB table could degrade all tenants (hypotheses, unmeasured).
4. `@default("EG")` silently mislabels rows from other markets.
5. Documentation drift: Frankfurt vs Huawei Cairo vs "cairo = me-south-1" naming may cause wrong legal/ops assumptions.
6. Provider repo read was at local origin ref `addcd9cb`, GitHub main `0c70268f`: later provider commits not reflected.

## Recommended next actions (proposed owner, priority)
| Pri | Action | Owner |
|---|---|---|
| P0 | Decide region/cell model (per-market full stack vs per-cell DB) and write the ADR; sign or supersede ADR-055; add the Huawei/UAE/KSA cells to data-cells.json with correct provider and region names (rename `cairo` or add `huawei-cairo`) | Founder + CTO/architecture lead, counsel for legal gate |
| P0 | Add tenant/market/cell claims to the port envelope (signed header or key-id scoped: `svc:<caller>` plus `x-kiorly-market`, allowed-cell per secret), callee verifies against its own cell; per-cell peer URL and secret | backend-components owner + provider-services owner |
| P0 | Tenant-isolation test gate: static scan listing Prisma queries on tenant-keyed models without a scoping predicate; cross-tenant negative tests per module; evaluate Postgres RLS for highest-risk tables (patient/booking/records) as defence in depth | provider-services and marketplace owners |
| P1 | Add tenant/market columns (additive) to `AuditLog` and `OutboxEvent`; fair, claim-based outbox dispatch (per-tenant round-robin, lease/`SKIP LOCKED`) | backend-components owner |
| P1 | Per-tenant and per-market quotas (API, outbox enqueue, widget) and per-target breaker scope | backend-components owner |
| P1 | Run Scenarios H (now) and I steps 1-2 (now), step 3-4 after a second cell exists; record results as MEASURED | Coordinator-assigned QA/perf agent |
| P1 | Replace `@default("EG")` with required value or explicit default policy (additive migration plan) | provider-services/marketplace schema owners |
| P2 | Single "country assumptions and regulatory dependencies" register separate from architecture docs | Founder/counsel with docs agent |
| P2 | Extend `no-market-literals` guard to remaining roots; document processor locations per market | marketplace owner |

## Open questions
1. Is "cairo" in data-cells.json intended to be the Huawei Cairo cell? It is defined as AWS me-south-1.
2. Does the provider service use a vendored `assignment-scoped-query` (0 direct imports found)? Same for AsyncLocalStorage hits in marketplace/backend-components (2 files each, not inspected).
3. Are there shared caches (Redis) or queue infrastructure outside the repos read (workspace IaC)?
4. Which Postgres instance topology will each region use (one DB per cell vs shared)? Needed before the port envelope design.
5. Where do WhatsApp/PSP/SMS/AI provider traffic and logs terminate per market?
6. Should GLOBAL-scope configuration changes be staged per market (canary by region)?
