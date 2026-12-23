# W15 design: tenant, market and region claims on signed ports, AuditLog market, outbox partitioning, RLS pilot (AH-C6)

Status: DESIGN ONLY (no product code changed). Author: Claude (wave-3 agent W15), 2026-12-23. Reviewer: DeepSeek (AH-C6 owner).
Inputs: `audits/AH-C6.md` (F1 to F7, gap rows 2, 6, 7, 9, 10, 11, 12), `audits/AH-C5.md`, `designs/OUTBOX_RELAY_LEASE_DESIGN_2026-12-23.md`. `audits/AH-B3.md` does not exist on main (404), so schema ownership comes from the schema files read below.
Labels: CODE-READ (file:line read today), DESIGN (proposal), UNVERIFIED (not read, not run). Nothing here is MEASURED.
Revisions: `bc:` = `mshall/kiorly-backend-components` main `32d4cfea`; `ps:` = `mshall/kiorly-provider-services` main `78f1f0f1`; `ct:` = `mshall/kiorly-contracts` main (`src/hmac.ts`). Marketplace was not re-read; its facts come from AH-C6 (rev `ae689c65`) and are marked "per audit".

## 1. Current behaviour (CODE-READ)
| # | Fact | Evidence |
|---|---|---|
| 1 | The signed canonical string is `timestamp \n nonce \n METHOD \n path-without-query \n sha256(body)`; HMAC-SHA256, base64url. It is a shared contract reproduced "byte for byte" with Clinic and covered by vectors. | `ct:src/hmac.ts:1-6, 35-44, 46-48` |
| 2 | Verifier reads only five `X-Kiorly-*` headers; any other header is ignored, so an extra header is wire-compatible with every deployed callee. | `ct:src/hmac.ts:13-19, 133-151` |
| 3 | Port key id is `svc:<caller>`; the caller name is the only identity. No tenant, market or cell is in the signature or any header. The idempotency header is the only extra. | `bc:src/service-ports/port-signing.ts:12-18, 23-29` |
| 4 | Callee order: port known and SERVED, signature (401), optional caller allow-list (403 `CALLER_NOT_ALLOWED`), nonce claim (409), idempotency key, handler. Handler context is `{port, op, idempotencyKey, remote}`; no claims. | `bc:src/service-ports/port-server.ts:24-38` |
| 5 | One peer URL per callee zone and one pair secret (`portSecrets(env)[0]`); the previous secret is accepted only when verifying. | `bc:src/service-ports/port-config.ts:37-38`, `http-port-transport.ts:30` |
| 6 | A 4xx is definitive and does not count against the breaker; 5xx, 429, timeout do. Nonce and timestamp are fresh per attempt. | `bc:src/service-ports/http-port-transport.ts:40, 46-47` |
| 7 | Provider `AuditLog`: id, actor, action, resource, resourceId, metadata, createdAt; no market, org or cell. Indexes `(resource,resourceId)`, `(createdAt)`. Marketplace identical per audit. | `ps:apps/api/prisma/schema.prisma:106-117`; audit F4 |
| 8 | The audit hash chain reads fixed fields only (`id, actor, action, resource, resourceId, metadata, createdAt`), so a new column does not change any existing chain hash, and is also not covered by it. | `bc:src/ops/audit-integrity.service.ts:27` |
| 9 | Writers use `prisma.auditLog.create` directly (example `audit-integrity.service.ts:45`; also `src/auth/auth-denial-audit.ts`, `src/comms/comms-audit.ts` exist). Total write-site count NOT measured. | `bc` tree; UNVERIFIED count |
| 10 | `OutboxEvent`: id, type, aggregateType, aggregateId, target, payload, status, attempts, nextAttemptAt, lastError, dedupeKey (unique), createdAt, sentAt; no market or org. `enqueue` takes `{type, aggregateType, aggregateId, payload, target, dedupeKey}`. `processBatch` orders by `aggregateId, createdAt`, `take 50`, sequential. | `ps:schema.prisma:3176-3192`; `bc:src/outbox/outbox.service.ts:10-17, 38-47, 49-63` |
| 11 | `PrismaService` extends `PrismaClient` with one pool (default 10); one `DATABASE_URL`; no per-request session settings. | `bc:src/prisma/prisma.service.ts:9-12`; `client-factory.ts:10-15` |
| 12 | Zero `CREATE POLICY` / `ROW LEVEL SECURITY` in provider, marketplace, components (audit F4). Tenant key names vary (`organizationId`, `orgId`, `clinicId`, `tenantId`, counts in audit F4). | audit F4 |
| 13 | `dataCell` is configuration metadata only; no runtime consumer; cells in `platform/data-cells.json` (`frankfurt`, `cairo` = AWS me-south-1). | audit F1 |
| 14 | Pilot-table facts: `ClinicSiteBooking` has `organizationId`, `siteId`, no `market`, PHI-adjacent fields (`ownerSub`, `contactPhoneHash`, `guestSessionHash`); all access is through one store class. 8 lines call `clinicSiteBooking.*`; `listOpen(limit)` reads all tenants (`where open`); `getQuote(quoteId)` and `getBooking` look up by a global id. | `ps:schema.prisma` model `ClinicSiteBooking`; `ps:apps/api/src/provider-site-clinic/prisma-store.ts:25-54` |
| 15 | The existing outbox lease design adds `claimedBy/claimToken/leaseExpiresAt` and a `SKIP LOCKED` claim; this design builds on it and does not duplicate it. | `designs/OUTBOX_RELAY_LEASE_DESIGN_2026-12-23.md` section 3.1 |

## 2. Goals and non-goals
Goals: (a) the callee knows, and can verify, which tenant, market and cell a call acts for; (b) audit rows can be sliced and shipped per market; (c) one tenant or market cannot starve the outbox; (d) a database-level tenant guard is proven on one table with an instant rollback. All additive, default behaviour unchanged, every step reversible.
Non-goals: a second cell or cell routing (ADR-055 decision, founder), per-cell databases (AH-C2, blocked), new quotas, changing the canonical string, touching Clinic (`kiorly-clinic`) signing.

## 3. Claims on signed ports (DESIGN)
### 3.1 Vocabulary
`mkt` ISO country code (`EG`, `SA`, `AE`), `org` organizationId (the tenant), `cell` data-cell id from `data-cells.json` (the region claim: cloud region is derived from the cell, never sent). Optional `sys:true` marks a system call (job, sweeper) with no tenant. `v:1`. No user id, no PII.

### 3.2 Wire format (backward compatible by construction)
- Do NOT change `kiorlyCanonicalString` (fact 1). Add two headers: `X-Kiorly-Claims` = base64url(canonicalJson(claims)) (max 512 bytes) and `X-Kiorly-Claims-Sig` = base64url HMAC(secret, `canonical + "\n" + sha256hex(claimsHeaderValue)`), where `canonical` is the exact string already signed. The claims are thereby bound to timestamp, nonce, method, path and body hash; a replay with other claims fails.
- Old callee ignores both headers (fact 2). Old caller sends none: the new callee treats the call as `claims: absent`.
- `ct` change is a MINOR: new `signClaims/verifyClaims` helpers plus vectors; existing vectors untouched.

### 3.3 Negotiation and modes
- Callee env `SEPARATION_PORT_CLAIMS=off|observe|enforce` (default `observe` after Phase 1; invalid value is a start-up error like `KIORLY_PORT_TRANSPORT`, `port-config.ts:24`).
- Callee advertises `X-Kiorly-Port-Claims: 1;mode=<mode>` on EVERY response of `port-server.ts` (401, 404, 409, 200), so a caller learns it even from a failure.
- Caller env `SEPARATION_PORT_CLAIMS_SEND=true|false` (default true after Phase 1: sending is harmless). It caches the advertised mode per callee zone in a map beside `breakers` (`http-port-transport.ts:18`). If the cached mode is `enforce` and no claims are in scope, the caller fails fast with `PortError(400, 'PORT_CLAIMS_REQUIRED')` instead of spending retries and breaker credit (4xx is definitive, fact 6).
- Callee `enforce` without valid claims: `400 CLAIMS_REQUIRED`; bad claims signature: `401 BAD_CLAIMS_SIGNATURE`; policy violation: `403 CLAIM_NOT_ALLOWED`. `observe` accepts, never rejects, and records a metric `port_claims{result=absent|valid|invalid|violation}` plus a log line without values.
- Mixed-version matrix (all must pass, section 6): old/new caller x old/new callee x off/observe/enforce.

### 3.4 Authorisation (what makes the claim more than a label)
- Policy on the callee: `SEPARATION_PORT_CLAIM_POLICY` (JSON by caller name): `{"marketplace":{"cells":["frankfurt"],"markets":["EG","SA","AE"],"system":["notify.send"]}}`. A claim outside the caller's row is `403 CLAIM_NOT_ALLOWED`. Unset policy = any claim from an authenticated caller (today's trust level, plus the claim is now visible).
- Cross-check with the body: handles take `market` as an argument (audit F3; provider `marketplace-handles.ts:9-10`). If the body has `market` or `organizationId` and it differs from the claim: `403 CLAIM_MISMATCH`. This turns a caller-asserted argument into a verified one without changing input types.
- The callee's own cell comes from its config (`data-cells.json` entry for this deployment). Claim `cell` != own cell: `409 WRONG_CELL` (never silently served). With one cell today this is always equal; it becomes the first routing guard when a second cell exists.
- Phase 6 (later, needs a second cell): per-cell pair secret `SEPARATION_PORT_SECRET__<CELL>` and peer URL `SEPARATION_PEER_<ZONE>_URL__<CELL>`; key id stays `svc:<caller>`; the secret chosen by claim `cell` binds the cell cryptographically. Rotation reuses the `_PREVIOUS` pattern (`port-config.ts:38`).

### 3.5 Where claims come from (no per-call plumbing)
- New `RequestScope` (AsyncLocalStorage) in components `src/common/request-scope.ts`: `{org?, mkt?, cell, sys?}`. Set by the auth guard (org from the authorised principal, `mkt` from the org's market or request), by the outbox dispatcher (from the row, section 5) and by job wrappers (`sys:true`). Port clients read it in `HttpPortTransport.call` when building headers (`http-port-transport.ts:40`). Whether AsyncLocalStorage already exists in marketplace/components (2 files each, audit F4) is UNVERIFIED: reuse it if it is a request context.
- Callee: `port-server.ts:38` passes `claims` in the handler context and runs the handler inside `RequestScope.run(claims)`, so audit writes and RLS (section 4, 7) see the same scope on both sides.
- No scope and not `sys`: observe logs `absent`; enforce rejects. Background code must declare `sys:true` explicitly, which makes system access greppable.

## 4. AuditLog market field (DESIGN)
- Additive nullable columns on `AuditLog` (provider and marketplace schemas): `market TEXT`, `orgId TEXT`, `cell TEXT`; indexes `(market, createdAt)` and `(orgId, createdAt)`. No default, no backfill in the first migration (a default of `EG` would repeat audit F7: wrong silently).
- Fill at write time without touching every call site: a Prisma client extension (`$extends` query hook on `auditLog.create/createMany`) copies missing fields from `RequestScope`. The extension is applied in `PrismaService` (fact 11); a static test lists any `auditLog.create` outside `PrismaService` clients (fact 9 count becomes MEASURED by that test).
- Chain: existing hashes unchanged (fact 8). The new columns are NOT inside the chain hash. If auditors need them tamper-evident, bump the `auditChain` row mapping to a v2 that includes them, sealed from a checkpoint forward (needs the shared `@kiorly/engines` change; open question 4).
- Regional slicing: export/ship by `market`; rows with NULL are "pre-claims" and listed separately. Optional backfill job reads `metadata.market` when present, off by default, per-batch, idempotent.

## 5. Outbox partitioning by market (DESIGN, depends on the lease design)
- Additive columns on `OutboxEvent`: `market TEXT`, `orgId TEXT`; index `(status, market, nextAttemptAt)`. `EnqueueInput` gets optional `market`, `orgId`, defaulting from `RequestScope` (`outbox.service.ts:10-17, 41`). Existing rows and callers keep working (NULL = partition `_`).
- Fair claim: inside the lease claim statement, replace `ORDER BY createdAt LIMIT n` by a per-partition window: `ROW_NUMBER() OVER (PARTITION BY coalesce(market,'_'), coalesce(orgId,'_') ORDER BY createdAt) AS rn` ... `WHERE rn <= $perPartition`, `perPartition = max(1, ceil(limit / activePartitions))`, then `ORDER BY rn, createdAt LIMIT $limit`. A tenant with 20,000 rows gets at most its share of each batch (audit F6 hypothesis, section 17 gap 9). Closes the head-of-line effect of `orderBy aggregateId` (fact 10); the `aggregateId` ordering was never a per-aggregate guarantee (lease design non-goals).
- Dedicated relays (needed before cells): env `OUTBOX_MARKETS=EG,SA` (empty = all) and `OUTBOX_INCLUDE_UNPARTITIONED=true|false`, so a relay per market/cell can run later without code change; exactly one relay set must include NULL rows (else they strand).
- Dispatch sets `RequestScope` from the row before calling the handler, so any port call made by a handler carries the row's claims.
- Per-target breaker scope and quotas (audit F6) stay out of this document.
- Rollback: relay ignores the new columns when `OUTBOX_PARTITIONING=off` (plain lease claim); columns can stay.

## 6. Tests (all new, none run yet)
| Layer | Test |
|---|---|
| contracts | claims vectors (fixed secret, fixed claims) in `ct`, existing hmac vectors unchanged; tamper `mkt`, `org`, path, body each gives `bad_signature`; claims > 512 bytes rejected |
| port unit (`bc`) | mixed-version matrix: old caller x new callee in off/observe/enforce; new caller x old callee (extra header ignored; use the real current `port-server`); enforce without claims = 400 `CLAIMS_REQUIRED`; mismatch with body market = 403; wrong cell = 409; policy deny = 403; replay with changed claims = 401; retries re-sign claims with fresh nonce; 4xx does not trip the breaker |
| compat gate | the D2 mixed-version check (W17) extended with a claims row |
| audit | write inside scope fills `market/orgId/cell`; write without scope leaves NULL; `verify` over a log of old and new rows passes unchanged; static test: no `auditLog.create` outside the extended client |
| outbox | fairness: tenant A 1,000 due rows, B 5 rows; B's 5 are claimed in the first batch (at `limit` 50) with partitioning on, not with it off; `OUTBOX_MARKETS` relay claims only its markets; NULL rows claimed by the designated relay only; scope is set during the handler |
| RLS (provider integration, private DB, non-owner role) | see section 7 test list |
| cross-service (private TEST stack only after the TEST lock) | marketplace to provider with claims in observe, then enforce; no cross-tenant data in any response (reuse audit Scenario H) |

## 7. RLS pilot plan: `ClinicSiteBooking` (provider DB)
Why this table (fact 14): tenant column exists and is the only dimension; one store class (8 call lines) means the context can be set in one place; PHI-adjacent so the value is real; one known cross-tenant reader (`listOpen`) forces the system-bypass design to be proven; no `market` column, so the pilot tests tenant isolation, not market.
### 7.1 Mechanism
- Migration `P5a` (additive): `ALTER TABLE "ClinicSiteBooking" ENABLE ROW LEVEL SECURITY; ... FORCE ROW LEVEL SECURITY;` (FORCE is required: the app connects as the table owner, fact 11). Policy `site_booking_tenant FOR ALL USING (cond) WITH CHECK (cond)`.
- Stage A policy (fail-open on unset, strict on mismatch): `cond = current_setting('kiorly.sys', true) = 'on' OR current_setting('kiorly.org', true) IS NULL OR current_setting('kiorly.org', true) = '' OR "organizationId" = current_setting('kiorly.org', true)`. It cannot break an unaware code path and already blocks a wrong-org read.
- Stage B policy (fail-closed): drop the two `IS NULL/''` branches in one transaction (`DROP POLICY; CREATE POLICY`), only after Stage A telemetry shows zero unset-context queries for 7 days AND a CI count.
- App side: `PrismaClinicSiteStore` runs each call in a short transaction that executes `SELECT set_config('kiorly.org', $1, true)` (transaction-local, so pooled connections never leak a tenant) or `kiorly.sys` for system paths. A single helper `withTenant(db, scope, fn)` in components. Switch `PROVIDER_RLS_CLINIC_SITE_BOOKING=off|on` (default off). Extra round trip cost: UNVERIFIED, measure in the private stack (budget: p95 +5 ms).
- Hard cases to solve before Stage B: `listOpen` (`prisma-store.ts:54`) uses `sys` (declared `sys:true` job); `getQuote(quoteId)` (`:30`) and `getBooking` by `requestId` (`:42`) run without an org: resolve org from the site first (`siteId` is known at `:42`) or use `sys` with an explicit allow-list comment. Guest public flows must be traced before Stage B (UNVERIFIED).
### 7.2 Tests
1. Role: integration DB with a non-superuser app role; owner role used for migrations only. 2. Org A cannot read, update or delete org B rows (0 rows); insert with wrong `organizationId` fails (`WITH CHECK`). 3. Unset context: Stage A returns rows, Stage B returns none. 4. `listOpen` under `sys` returns all, without it none (Stage B). 5. Pool reuse: two sequential calls for A then B on one connection show no leak (`set_config` local). 6. Plans: `EXPLAIN` of the five hot queries uses the same indexes (`@@unique([siteId,requestKey])`, `[open,updatedAt]`) and the p95 delta is recorded as MEASURED. 7. Existing provider-site-clinic suites pass unchanged with the switch ON.
### 7.3 Rollback
Instant, no data change: `ALTER TABLE "ClinicSiteBooking" DISABLE ROW LEVEL SECURITY;` then the switch OFF (order matters: disable first when in Stage B, otherwise a fail-closed policy hides rows from an app that stopped setting context). A reverse migration file `P5a_down.sql` ships with the PR. Policies stay defined (harmless while disabled). Success criteria to extend to a second table: 30 days of Stage B in TEST without a single hidden-row incident, p95 delta within budget, and a written inventory of the other tables with their cross-tenant readers.

## 8. Migration phases (all additive, each its own small PR, each reversible)
| Phase | Change | Gate to continue | Rollback |
|---|---|---|---|
| P0 | Decide cell model and ADR-055 status (founder); agree claim vocabulary with the AH-C6 owner | decision recorded | n/a |
| P1 | `ct` MINOR (claims helpers, vectors); `bc` parses claims in `observe`, sends them, advertises mode; `RequestScope`; wire-contract doc section | matrix tests green in both services | `SEPARATION_PORT_CLAIMS=off` |
| P2 | Columns: `AuditLog.market/orgId/cell`, `OutboxEvent.market/orgId` in provider and marketplace (provider split migrations folder is owned by the W13 cleanup PR; schedule after it merges) | `prisma validate`, naming and route gates, migration applies on empty and populated copy | columns unused; drop later only by a new migration |
| P3 | Write-through: audit extension, enqueue default from scope | 7 days observe metrics: `absent` < 1% of non-system calls | revert component version |
| P4 | Partitioned fair claim (after the lease PR) and `enforce` on the private TEST stack | fairness test, Scenario H re-run (MEASURED) | `OUTBOX_PARTITIONING=off`, `SEPARATION_PORT_CLAIMS=observe` |
| P5 | RLS pilot Stage A, then B (section 7) | section 7.3 criteria | `DISABLE ROW LEVEL SECURITY` |
| P6 | Second cell only: per-cell secret and peer URL, `WRONG_CELL` becomes live | founder and counsel gates (residency); AH-C2 | keep single cell config |
Flags policy: `enforce` and Stage B are security switches (exempt from "enabled by default"); any MFA or launch-locked gate stays with the founder. No step needs a deploy to live or Dr Ahmed's data.

## 9. Risks
1. Claims are asserted by the caller and trusted by the callee once signed: a compromised marketplace holding the pair secret can claim any `mkt/org` in its policy row. Mitigation is the policy table now and per-cell secrets in P6; it is not a defence against a stolen secret.
2. Adding `RequestScope` incorrectly (lost context across `setInterval`, `Promise` pools) would produce `absent` claims and NULL audit columns; observe mode and the scope-set tests exist for this.
3. Fail-closed RLS hides rows from any path that does not set context (jobs, guests); mitigated by Stage A and the inventory in 7.1, but unknown readers remain until traced (UNVERIFIED).
4. `set_config` per operation adds a transaction round trip on a 10-connection pool (fact 11): pool pressure (UNVERIFIED, measure).
5. Audit columns outside the chain can be altered without detection until chain v2.
6. Partitioning with few markets (one today: EG default) gives no benefit until a second market exists; per-org partition still helps noisy tenants.
7. Marketplace was not re-read; its schema may differ from the audit snapshot. Provider migration folder is shared with W13.
8. `cairo` in `data-cells.json` is AWS me-south-1 (audit F1): a claim `cell:cairo` could be mistaken for in-country Egypt in audit exports. Rename or add a cell before any export is labelled by cell.

## 10. Open questions (owner)
1. Founder/CTO: cell model (per-market full stack or per-cell database) and signing of ADR-055: decides P6 and whether `cell` is a claim or derived.
2. Does the org to market mapping exist as authoritative data ("organisation belongs to its country for life", audit F9), or must the auth guard derive `mkt` per request?
3. Is the 512-byte claims limit enough once `sys` and later fields are added; should unknown claim fields be rejected in enforce?
4. Include `market/orgId/cell` in the audit chain (engine v2, shared with Pharmacy and Lab) or keep them as unsealed indexes?
5. Which other cross-tenant readers exist for `ClinicSiteBooking`'s guest flows (quote lookup by global id)? Needs a trace before Stage B.
6. Marketplace scope: apply the same RLS pilot there or only provider first (AH-C6 owner).
7. Should Clinic (`kiorly-clinic`) links (`kiorly.client.ts`, per-clinic breaker) get claims too? Out of scope here; the signing scheme differs (`X-Kiorly-Client-Key`).
8. Metrics sink and cardinality for `port_claims` (per org labels are too high-cardinality; per market only).
