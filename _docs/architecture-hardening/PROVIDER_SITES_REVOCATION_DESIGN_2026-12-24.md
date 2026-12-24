# Provider Sites: revocation and invalidation design and measurement plan (W101, 24 Dec 2026)

Status: DESIGN ONLY (no code, no deploy). Evidence labels: CODE-READ = read in source on the date above; DESIGN = proposed here; UNVERIFIED = not measured. Public repo: no secrets, hosts, IPs or ids.
Binding input: founder decision 24 Dec 2026 (see `FOUNDER_DECISIONS` register): published immutable snapshots are conditionally approved. The 24 h stale window never overrides security, privacy, consent, suspension or domain ownership. P4 production cutover needs verified evidence and a security review.
Scope split: W100 builds the contracts and CI in `mshall/kiorly-provider-sites`; this document does not duplicate them. It supplies the requirements W100 contracts must carry (section 6 lists the contract hooks).

## 0. Targets (fixed by the founder)

| Class | Events | Target | Measured as |
|---|---|---|---|
| SEC (security) | emergency administrative takedown, website suspension, domain reassignment or detach, media consent withdrawal | **<= 10 s** from the authoritative commit to "no client can receive the revoked content, original media, derivative or cached copy" | max across all served nodes, see section 4 |
| CONTENT | publish, edit, unpublish by the owner, delete | **<= 60 s** normal propagation | p99 and max |
| ENT (entitlement) | subscription lapse or downgrade enforcement | **<= 60 s** | p99 and max |
| Fail-closed | revocation source unreachable, consent unknown, authorization unknown | answer generic not-found or unavailable, never content | drill pass/fail |
| Isolation | domain reassigned to another tenant | **zero** previous-tenant bytes, ever | drill pass/fail, count must be 0 |

## 1. Current state (CODE-READ, marketplace `apps/api/src`, provider service; provider-sites repo contracts not read here)

| Area | What exists | Gap against the targets |
|---|---|---|
| Snapshots | `ProviderSiteRevision` is immutable once PUBLISHED (repository-level `immutable`); `ProviderSiteLive` is the single live pointer; rollback creates a new revision; `publicProjection(siteId)` is an allowlisted projection that re-evaluates entitlements and media consent per call (`site-model.ts projectPublic`). | The re-evaluation happens in the origin projection only. Anything cached downstream is not re-evaluated. |
| Publish and unpublish | `unpublish` clears the live pointer first, then registry `UNPUBLISHED` (bumps `publicationVersion`, purges tags). Publish is a version bump plus purge. `SUSPENDED` is a platform-only action and blocks publish. | The purge call goes through `CachePurger`; the module wires `noopPurger` (`provider-domains.module.ts`). No real purger exists yet (F1). |
| Cache keys and tags | `cacheKey = ph1:host:siteId:publicationVersion:locale:pathHash`; every layer must key on it. `Cache-Tag: site:<id>,host:<host>`; `purgeTags` = site plus one tag per alias. | Good isolation primitive (tenant, host and version in the key). No domain epoch or consent version in the key. |
| Edge TTL | Rendered pages: `public, max-age=0, s-maxage=<PROVIDER_SITE_EDGE_CACHE_SECONDS, default 300, max 3600>, stale-while-revalidate=60`. Not-served, private and 302: `no-store`. | Default 300 s plus 60 s SWR = up to 360 s of stale public content after a lapse or consent withdrawal when a purge is missed or late. Violates both 10 s and 60 s unless purge is reliable (F2). |
| Ingress | Signed `x-kiorly-edge-*` headers; skew window `INGRESS_MAX_SKEW_S = 120`; unsigned = 421. Host resolution is fail-closed: unknown, reserved or ambiguous host = NOT_SERVED (404, 421, 503). | Skew 120 s is a replay window for a captured header; harmless for content but not for the 10 s class if headers were ever to carry authorization (they do not; keep it so). |
| Domains | State machine with SUSPENDED, DETACHED, QUARANTINED; slug quarantine 90 days; challenge HMAC binds tenant, host, operation, env, nonce, expiry; `sweep` detaches custom hosts after grace and restores the included primary, with purge. `applyEntitlement` suspends custom bindings with a grace and purges `entitlement-lost`. | Purge is tag based and asynchronous; no per-host domain epoch, so a reassigned host relies on purge plus the key containing `siteId` (correct) but nothing proves a cache node honoured it. |
| Media consent | `MediaRef.consentRef` required; consent is re-checked at publish, rollback and render through `MediaConsentPort` (default consents to nothing, so unbound products publish no media). Dental has a separate publication-right record, `withdrawalPlan` and a `MediaPurgePort` for derivatives and cache entries. | The model carries `mediaId` only: **no media URL scheme exists** (no signed URL, no gateway). Original-object and derivative access control is therefore undefined for the renderer (F3). Withdrawal is "next read", not a measured bound. |
| Entitlement | `ContextPort.publishContext` supplies entitled modules at publish and render. Domain entitlement lapse suspends custom hosts with grace. | Site-level content entitlement lapse has no push to the edge; it relies on the cache TTL. |
| Public content hygiene | Model refuses money, stock, diagnosis and secret-like keys and markup (`FORBIDDEN_FIELD`, `UNSAFE_MARKUP`); the SEO decision response carries `organizationId`, `branchId` and `siteId`. | The model carries `identity.organizationId` and opaque service, practitioner and branch ids; the SEO RENDER decision exposes tenant ids to the edge. These are internal ids and must not appear in public bytes (F4, section 2.7). |
| Cloud assumptions | Cache tags and `s-maxage` are CDN-neutral HTTP semantics. The deploy targets are AWS (TEST) and Huawei Cairo (production plan); no AWS-only API is used by this code. | Purge APIs differ per CDN; section 2.9 maps them. |

Findings: F1 no real purger wired; F2 default edge TTL 300 s plus SWR; F3 no media access path or bound; F4 internal ids reachable in public projection and SEO decision; F5 no revocation epoch or signed channel; F6 no emergency-takedown operator action with audit and a measured time; F7 no consent-version binding in cache or media keys; F8 no measurement harness.

## 2. Design

### 2.1 Principle: two channels
The content channel (snapshots, cached for speed, 24 h stale tolerated only for CONTENT availability) never decides authorization. A separate **revocation channel** is consulted by every serving node on every request, with a bounded cache, and wins over any cached content. Stale content can be served only while a fresh revocation heartbeat proves nothing relevant was revoked.

### 2.2 Revocation state (signed, monotonic, versioned)
Authoritative store: one table `site_revocation_state` (append-only log plus current-state view), written in the **same database transaction** as the business change (suspend, unpublish, consent withdrawal, host reassignment, takedown, entitlement change). Entries:
- `siteEpoch[siteId]` integer, bumped on any SEC or ENT event for that site.
- `domainEpoch[host]` integer, bumped on attach, detach, reassignment, suspension, quarantine.
- `consent[consentRef] = {version, state}`; withdrawal bumps version and sets WITHDRAWN.
- `takedown[siteId|host|orgTenant]` with class and reason code (no free text, no personal data).
- `globalEpoch` for platform-wide kill switch (rare).

Signed document `RevocationDoc v1`: `{v, seq, prevHash, issuedAt, validUntil, stateRoot, shard, keyId}` + signature (Ed25519; key held in the cloud KMS/HSM of the deployment; key rotation by `keyId`, two keys valid during rotation, private key never on renderers). `seq` is strictly monotonic; renderers refuse a lower `seq` (rollback attack) and refetch the full state on a gap. `stateRoot` is a hash over the complete current state of the shard, so a renderer that missed an event detects it (digest mismatch triggers full fetch) rather than silently serving. State is sharded by hash(siteId) to bound size (O(active tenants)); entries are state, not events, so compaction needs no replay window.

**Heartbeat (dead-man switch):** the signer issues a fresh signed doc every 2 s even if nothing changed. `validUntil = issuedAt + 8 s`. A renderer treats the revocation state as authoritative only while `now <= validUntil + 2 s` (skew budget). After that it is **fail-closed** for SEC and CONTENT-with-stale classes (2.4). This bounds exposure to <= 10 s even under network partition or a dead source, without needing the revocation to arrive.

### 2.3 Distribution: push plus poll, no single transport
- Push: signer publishes to a broker topic (managed pub/sub of the deployment, or an SSE/long-poll endpoint of the revocation service); renderers and edge workers subscribe.
- Poll fallback: every node polls the shard documents every 2 s with `If-None-Match`; response `Cache-Control: max-age=1` (never longer than 2 s; never behind a purge-dependent cache).
- Serving: the revocation endpoints are tiny, replicated across two availability zones/regions, and served from the origin or object store with no CDN in between that could exceed the 2 s TTL.
- Budget for SEC (10 s): commit to signer <= 1 s; push delivery p99 <= 2 s; poll fallback <= 2 s + 2 s; verify and apply <= 100 ms; remaining margin >= 3 s.

### 2.4 Request-time checks (renderer and every cache tier)
On every request, before any body bytes, the renderer (and the edge worker where the CDN supports one) checks, in this order:
1. Heartbeat fresh (2.2), else fail-closed (503 generic, `no-store`) for SEC; for CONTENT the stale window applies only if heartbeat is fresh.
2. `takedown` for site, host, org tenant, and `globalEpoch`.
3. Host to site binding and `domainEpoch[host]` equals the epoch the cached object was rendered under.
4. `siteEpoch[siteId]` >= the epoch embedded in the snapshot object.
5. Every media reference in the page has `consent[ref].state = ACTIVE` and version equal to the version embedded in the snapshot; otherwise that media is dropped from the render (or the page is not served if the media is mandatory).
6. Entitlement state for the site (ENT).
Check cost: in-memory map lookups on the cached state; no network call per request. A cached rendered page carries `siteEpoch`, `domainEpoch` and consent versions in its key metadata; a mismatch is a miss.

**CDN behaviour (cloud-agnostic).** HTML and any response embedding private-by-revocation content: `Cache-Control: no-cache` (store, but revalidate every time) plus a strong ETag, with `s-maxage=0` and `stale-while-revalidate=0` and `stale-if-error=0` for SEC classes. The CDN revalidates to the regional renderer on every request; the renderer runs the checks above and answers 304 or a fresh body or the generic not-found. This makes the 10 s bound independent of purge success. Purge is retained as an optimisation and as the CONTENT path (<= 60 s), never as the only control. Content-hashed static assets (CSS, JS, fonts, icons with no tenant data) keep long immutable caching. If a CDN cannot revalidate cheaply, edge compute (see 2.9) checks the epoch map instead.
The default `PROVIDER_SITE_EDGE_CACHE_SECONDS=300` is replaced for HTML by revalidate-always; a configured nonzero `s-maxage` is allowed only for CONTENT-class responses on a node with a fresh heartbeat and must be <= 30 s.

### 2.5 Stale window rule (the 24 h tolerance)
- Content origin down (database, snapshot store): nodes may serve the last snapshot for up to 24 h **only while the revocation heartbeat is fresh** and checks 2 to 6 pass. Heartbeat stale: fail-closed immediately (<= 10 s), regardless of snapshot age.
- Bounded grace per class: SEC grace = 0 beyond `validUntil + skew` (10 s total); ENT grace <= 60 s total; CONTENT: not applicable (stale served only under a fresh heartbeat).
- Consent unknown, authorization unknown, tenant binding ambiguous: fail-closed.

### 2.6 Media
- Originals live in a private bucket/container; no public ACL; derivatives (thumbnails, WebP, crops, video posters) generated into a separate derivative namespace keyed by `consentRef` + `consentVersion` + `contentHash`.
- Public access only through a **media gateway** that issues and verifies short-lived signed URLs: `{siteId, mediaId, derivative, consentRef, consentVersion, siteEpoch, exp <= 60 s}` signed with a media key (separate from the revocation key). The gateway runs the same request-time checks (2.4 items 1 to 5) on every request, including range requests; CDN caching of media is `no-cache` with ETag revalidation to the gateway (bytes may be cached at the edge but never served without revalidation).
- Withdrawal: transaction bumps `consent[ref].version` and sets WITHDRAWN (SEC, <= 10 s: gateway refuses). Asynchronously (target <= 5 min, tracked) a deletion job removes derivatives, the CDN object by tag/key, and queues original removal or lock per legal retention; failures page and retry; the 10 s guarantee does not depend on that job. The dental `MediaPurgePort` is the existing seam; generalise it, do not copy it.
- A signed URL minted before withdrawal stops working at the gateway check, not at URL expiry.

### 2.7 Public snapshot hygiene (privacy)
- Snapshots contain only public marketing content. No patient data, booking or appointment records, clinical records, credentials, tokens, internal row ids, organisation or facility internal ids, staff ids, or consent record contents.
- Public references are per-site pseudonymous `publicRef` values (HMAC of internal id with a per-site secret), produced by the projection step; the model keeps internal ids private. The SEO RENDER decision and edge headers carry `publicRef`/tenant tag only.
- Publish gate: a **snapshot linter** (allowlist schema, deny patterns for id shapes, emails, phone numbers outside the declared contact block, URLs with tokens, and markers of medical content) blocks publish; the same linter runs in CI over fixtures and as a nightly scan of live snapshots.
- Safe-to-cache means: nothing in the bytes becomes sensitive by being retained; revocation protects consent and ownership, not secrecy of data that should never be there.

### 2.8 Domain reassignment
- Cache key and edge metadata: `tenantTag` (public tenant tag), `host`, `siteId`, `publicationVersion`, `domainEpoch`, locale, path hash. Reassignment bumps `domainEpoch` (SEC): the old key can never match; the host resolves NOT_SERVED (generic 404, `no-store`) until the new binding is ACTIVE and verified; first response after attach for the new tenant is rendered under the new epoch.
- Detach: host leaves the serving table in the same transaction as the epoch bump. Quarantine (existing state) keeps the host unserved. TLS certificates are per tenant and revoked or not renewed on detach; the CDN keeps no certificate-to-tenant mapping that survives detach.
- Response carries `X-Kiorly-Tenant-Tag` (public tag) so black-box tests can prove which tenant produced the bytes.

### 2.9 Cloud mapping (do not assume AWS)

| Need | AWS (TEST today) | Huawei Cairo (production plan) | Neutral fallback |
|---|---|---|---|
| CDN with revalidation, cache key including host and tenant tag | CloudFront (cache policy, ETag revalidation, origin shield optional) | Huawei Cloud CDN (cache rules, origin pull, revalidation; header-based cache key support to be verified, UNVERIFIED) | self-run caching reverse proxy at the regional edge (Varnish/nginx class) |
| Tag/key purge | CloudFront invalidation (path based; no tag purge, so keys must be versioned; do not rely on it) | CDN refresh/preheat API (URL/directory based; UNVERIFIED rate and latency) | surrogate-key purge on the self-run proxy |
| Edge check (epoch map) | CloudFront Functions or edge functions | Huawei edge compute availability UNVERIFIED | check at the regional renderer only (revalidate-always path) |
| Push channel | managed pub/sub topics | managed message service | SSE or long-poll endpoint of the revocation service |
| Signing key | KMS asymmetric key | KMS/DEW equivalent | HSM or sealed key service |
| Object store + signed media | S3 private bucket + gateway | OBS private bucket + gateway | any S3-compatible store behind the gateway |
Rule: nothing in the design requires a vendor feature that is not available on both targets; where a feature is missing the renderer-side check is the control. Vendor purge latency is measured, never assumed.

### 2.10 Emergency administrative takedown
Operator action `POST /ops/provider-sites/takedown` (platform staff only, step-up MFA, two-person approval optional for non-emergency, single-person with after-the-fact review for emergency): scope = site, host or tenant; reason code from a closed list; writes `takedown` state and `globalEpoch/siteEpoch` bump in one transaction, an **append-only audit entry** (actor, role, scope, reason code, time, request id; no free text with personal data), and starts the `T_takedown` timer; the response returns only the commit time. Release is a separate action with higher approval, never automatic. Runbook step: operator confirms with the black-box probe (`/ops` shows measured propagation). Everything is logged to the existing audit chain.

### 2.11 Entitlement lapse
Lapse of the subscription entitlement bumps `siteEpoch` (ENT) and flips the site to LAPSED: public content answers the generic "not available" page (no tenant content), custom domains follow the existing grace (SUSPENDED then DETACHED by `sweep`), the owner is notified. Re-entitlement is a normal publish-free restore (the immutable snapshot is served again once the epoch state is ACTIVE). Never extends to patient records: obligations and data stay untouched, as in the current engine.

## 3. Threat model and abuse cases

| ID | Abuse or failure | Control | Test |
|---|---|---|---|
| T1 | Consent withdrawn but image still reachable by cached URL or CDN copy | gateway revalidation, consent version in signed URL and key, derivative purge | D-CONSENT, E2E-3 |
| T2 | Suspended or taken-down site stays visible at edge | revalidate-always HTML, heartbeat fail-closed | D-TAKEDOWN |
| T3 | Replay or rollback of an old revocation doc to hide a revocation | `seq` monotonic, `prevHash`, `validUntil` | D-REPLAY |
| T4 | Forged revocation doc to take down a tenant (DoS) | Ed25519 signature, KMS key, key id rotation, signer isolation | D-FORGE |
| T5 | Attacker blocks revocation channel hoping renderers keep serving | heartbeat dead-man: fail-closed after 10 s | D-PARTITION |
| T6 | Domain reassigned, new tenant receives the old tenant's content from cache | tenant tag and domain epoch in key, NOT_SERVED between bindings | D-REASSIGN (count must be 0) |
| T7 | Dangling DNS / subdomain takeover | challenge bound to tenant, host, op, env; quarantine; detach removes serving entry | D-DANGLING |
| T8 | Cache poisoning via Host or X-Forwarded headers | only signed ingress headers; key built server-side | D-POISON |
| T9 | Private data enters a snapshot | allowlist schema, linter, nightly scan, publish gate | L-SNAPSHOT |
| T10 | Operator abuse of takedown (targeting a competitor) | step-up MFA, closed reason codes, audit, review queue, release separate | review in P4 |
| T11 | Revocation shard grows and becomes slow or inconsistent | state-based entries, sharding, `stateRoot`, size budget alarm | L-SIZE |
| T12 | Clock skew makes `validUntil` unsafe | monotonic server time at signer, renderer skew budget 2 s, NTP alarm; reject docs too far in the future | D-SKEW |
| T13 | Heartbeat outage takes all sites down (availability) | two signers, two zones, `validUntil` 8 s over 2 s cadence (3 missed beats), alarm at 1 missed, static maintenance page | D-SIGNER-FAILOVER |
| T14 | Stolen signed media URL shared | exp <= 60 s, bound to siteId and consent version, gateway checks | E2E-3 |
| T15 | Entitlement lapse ignored by cached HTML | ENT epoch check, revalidate | D-ENT |
Out of scope and stated plainly: copies a visitor already saved, third-party scrapers and web archives (mitigated by takedown requests, not by this system); browser back-cache is limited by `no-cache` on HTML.

## 4. Measurement plan

### 4.1 Harness (lives in `mshall/kiorly-provider-sites`; plan only here)
- **Probe fleet:** N probers per region and per node class (edge, renderer, media gateway) issuing a request per site every 500 ms (SEC canaries) and every 5 s (CONTENT canaries) for synthetic tenants (fixtures only; never real tenants).
- **Event injector:** executes each revocation event through the real authoritative path (API call, not DB poke) and records `t0` = commit time from the database (server clock, UTC, single source) and the signed doc `seq`.
- **Observer:** for each probe, records `{event, node, t_first_denied, t_last_served}`; propagation time per node = `t_first_denied - t0`; **leak = any 2xx content response with `t > t0 + target`**; a node counts as converged only after 20 consecutive denials.
- **Byte checks:** every served body carries a tenant tag, snapshot id and epoch in a test-only header; body hash compared to the expected fixture to detect wrong-tenant or stale bytes.
- **Clock discipline:** all timestamps from one reference clock via signed time beacons; probers report offset; samples with offset > 200 ms are discarded and counted.

### 4.2 Scenarios (each run >= 200 events per class; synthetic tenants)

| Cond | Scenario |
|---|---|
| N (normal) | publish, edit, unpublish, delete, suspend, takedown, consent withdraw, host reassign, entitlement lapse under steady load (target request rate 50 rps per synthetic site) |
| O (outage) | content origin down (24 h stale path), revocation source down, one signer down, one zone down, broker down (poll only), CDN purge API down/throttled |
| D (delayed events) | broker delays 5 s / 30 s / out-of-order / duplicated; DB replica lag 10 s; signer paused for 1 to 3 heartbeats |
| P (network failure) | partition renderer from revocation source (renderer keeps serving), packet loss 10 to 30 %, DNS failure to the source, TLS handshake failure, slow responses (2 to 6 s) |
Each scenario is repeated per cloud target (AWS TEST, Huawei Cairo when available) and per CDN mode (revalidate-always, edge-check where available).

### 4.3 Metrics and exact definitions
For each event class and condition: count, p50, p95, p99, max of `propagation = t_first_denied - t0` (ms) per node and aggregated over nodes; also `leak_count`, `leak_bytes`, `max_exposure_ms` (largest `t_last_served - t0`), `fail_closed_ratio` (outage/partition runs), `heartbeat_age_p99/max` on renderers, `purge_latency` (vendor, measured separately and not relied on), `false_deny_count` (availability cost), `signer_failover_ms`, `revocation_doc_size` and `apply_ms`. Report max, never only means. A run with fewer than 200 samples per cell is `INSUFFICIENT`, not pass.

### 4.4 Automated failure drills (CI nightly on TEST, on demand before P4)
D-CONSENT, D-TAKEDOWN, D-SUSPEND, D-REASSIGN (alternate two tenants on one host 500 times, assert zero cross-tenant bytes), D-PARTITION, D-SIGNER-FAILOVER, D-REPLAY, D-FORGE, D-SKEW, D-POISON, D-DANGLING, D-ENT, D-STALE-OVERRIDE (origin down, 24 h snapshot present, revoke, assert denial), D-PURGE-DOWN (purge API disabled, assert targets still met), L-SNAPSHOT, L-SIZE. E2E checks: E2E-1 owner unpublish to anonymous 404 across all aliases; E2E-2 platform suspension; E2E-3 consent withdrawal across original, derivative, signed URL, CDN copy, rendered page; E2E-4 domain reassignment across two tenants; E2E-5 takedown with audit entry present; E2E-6 entitlement lapse and restore.

### 4.5 Evidence file format
`evidence/revocation/<yyyymmddThhmmZ>-<class>-<condition>.json` (committed to the product repo for summaries; raw samples attached to the CI run, not committed), schema `kiorly.revocation-evidence.v1`:
`{schema, runId, commit, environment(TEST|PROD_CANARY), cloud, cdnMode, class, condition, samples, window{start,end}, clock{source,maxOffsetMs,discarded}, metrics{p50,p95,p99,max,leakCount,leakBytes,maxExposureMs,failClosedRatio,falseDenyCount}, targetMs, verdict(PASS|FAIL|INSUFFICIENT), failures[{node,eventRef,reason}], artifacts[]}` with a content hash and signature from the CI identity. No ids from real tenants, hosts or IPs; synthetic labels only. A nightly summary table is generated from these files into the readiness matrix. An evidence file never upgrades a label above what its environment supports (TEST evidence is VERIFIED ON TEST, not production).

## 5. Acceptance criteria

| # | Criterion | Pass rule |
|---|---|---|
| A1 | SEC propagation (suspend, takedown, consent withdrawal, reassign/detach), normal | p99 <= 5 s, **max <= 10 s**, leak_count 0, >= 200 events per class |
| A2 | SEC under delayed events and DB lag | max <= 10 s or fail-closed; leak_count 0 |
| A3 | SEC under revocation-source outage and partition | no content served later than 10 s after `t0` or after the last valid heartbeat + 2 s; fail_closed_ratio 100 % after the bound |
| A4 | CONTENT propagation (publish, edit, unpublish, delete) | p99 <= 30 s, **max <= 60 s** normal; under purge-API outage still <= 60 s (revalidate path) |
| A5 | ENT propagation | max <= 60 s; no tenant content after |
| A6 | Domain reassignment | zero previous-tenant bytes in 500 alternations and in every drill; response tenant tag always the current tenant |
| A7 | Media | original, derivative, signed URL, range request and CDN copy denied <= 10 s after withdrawal; derivative deletion completes <= 5 min; no media URL answers 200 after the epoch |
| A8 | 24 h stale window | with origin down, content served only with a fresh heartbeat; revocation during the outage denies <= 10 s (D-STALE-OVERRIDE) |
| A9 | Fail-closed | consent unknown, auth unknown, ambiguous host, stale heartbeat, bad signature, sequence regression: always deny, `no-store` |
| A10 | Revocation channel integrity | forged, replayed and rolled-back docs rejected 100 %; key rotation drill passes without a denial spike |
| A11 | Snapshot hygiene | linter finds 0 forbidden classes in all live snapshots; any hit blocks publish and pages |
| A12 | Takedown path | operator action audited (actor, scope, reason code, time), step-up enforced, release separately approved; measured propagation recorded |
| A13 | Availability cost | false_deny_count 0 in steady state; signer failover <= 4 s with no site denied |
| A14 | Independent review | security review recorded and findings closed or risk-accepted by the founder before P4 |

## 6. Small PR plan, owners, phases

Phase names follow the programme brief: P0 contracts and CI, P1 core services, P2 renderer, P3 tenant and domain, P4 production cutover, P5 onboarding, P6 verticals, P7 scale. (UNVERIFIED mapping if W100 numbers them differently; the PR order below does not depend on the numbers.) All code PRs land in `mshall/kiorly-provider-sites`, reviewed independently; W100 owns contracts and CI there, this plan only adds hooks.

| PR | Content | Owner | Reviewer | Phase | Depends on |
|---|---|---|---|---|---|
| R0 | This document; contract hooks list for W100 (`RevocationDoc v1` schema, epoch fields in snapshot metadata and cache key, `publicRef`, evidence schema) | claude (W101) | deepseek | P0 | none |
| R1 | Contract tests in W100's CI: schema, canonical encoding, signature vectors, `seq` rules | W100 | claude | P0 | R0 |
| R2 | Snapshot hygiene: schema allowlist, `publicRef` projection, linter, CI fixtures | deepseek | claude | P1 | R1 |
| R3 | Revocation state store + signer + heartbeat + shard docs + replay/forge tests | deepseek | claude (security) | P1 | R1 |
| R4 | Renderer revocation client: cache <= 5 s, push + poll, fail-closed, 24 h stale rule, epoch in key | deepseek | claude | P2 | R3 |
| R5 | CDN integration: revalidate-always policy, per-cloud purge adapters, edge-check where available; replaces noop purger (F1, F2) | deepseek (infra owner) | claude | P2 | R4 |
| R6 | Media gateway: private store, derivatives namespace, signed URLs bound to consent version, withdrawal job (F3, F7) | product lane owners + deepseek | claude | P2/P6 | R3 |
| R7 | Domain epoch and reassignment path, NOT_SERVED between bindings, tenant tag header (F6 domain part) | deepseek | claude | P3 | R4 |
| R8 | Emergency takedown operator action + audit + release approval | deepseek | claude (security) | P3 | R3 |
| R9 | Entitlement lapse hook (`siteEpoch`, LAPSED page, restore) | commercial lane owner | claude | P3 | R4 |
| R10 | Measurement harness, probes, event injector, evidence writer, drills D-* | claude (W101 follow-up) | deepseek | P3 | R4, R5 |
| R11 | Nightly TEST drills + evidence into readiness matrix; Huawei Cairo CDN capability probes | claude | deepseek | P3/P4 | R10 |
| R12 | Independent security review, A1 to A14 evidence pack, founder gate | claude (coordinator) + external reviewer if approved | founder | **P4** | R2 to R11 |
| R13 | Production canary with real CDN, then scale tests (50x synthetic sites) | deepseek | claude | P4/P7 | R12 |

P4 production cutover is blocked until A1 to A14 have VERIFIED ON TEST evidence and R12 is recorded. The founder gate for any production launch authorization stays with the founder; this document grants none.

## 7. Open questions (routine ones decided here, others listed)
- Decided here: revalidate-always for HTML; heartbeat 2 s / validity 8 s / skew 2 s; signed media URL <= 60 s; Ed25519 via KMS; state-based shards.
- Needs measurement: Huawei Cairo CDN revalidation cost, edge compute availability, refresh API latency (UNVERIFIED).
- Founder-level (register candidates): accepting fail-closed availability cost during signer outage (T13); retention rule for withdrawn originals (legal vs deletion).
