# AH-C4: control-plane independence verification (flags, entitlements, snapshot)

Date 24 Dec 2026. Author: Claude W88. Scope: does Kiorly for Business keep working, with flags, entitlements and the control-plane snapshot behaving safely, when the Marketplace is down or was never deployed? Docs only. Nothing deployed, no flag read or flipped, no live or TEST measurement taken.

Evidence labels: CODE-READ (read at the commit named), MEASURED (none in this report), UNVERIFIED, ESTIMATE, PROPOSED.
Code read: Clinic `origin/main` `e816fb99`, Marketplace checkout `12116eb5`, Pharmacy `a5d8e19`, Lab `3bf53e8`. Builds on `AH-B8` and `designs/CONTROL_PLANE_SNAPSHOT_HARDENING_DESIGN_2026-12-23.md` (signature, anti-rollback, key rotation: not repeated here) and `AH-C2_PRODUCT_DB_INDEPENDENCE_AUDIT_2026-12-23.md` item 1.

## 1. Verdict

| Question | Answer | Label |
|---|---|---|
| Do Business products keep running with the Marketplace down? | Yes for the first 24 h (Clinic) and indefinitely for ordinary flags (Pharmacy, Lab); they run on a last-known-good (LKG) copy | CODE-READ |
| Does a cold start work with the origin unreachable? | Boots and serves. Ordinary flags: code default (ON). Launch-locked: closed. Never a boot loop | CODE-READ (Clinic); UNVERIFIED (Pharmacy, Lab null-snapshot default, see G7) |
| Is the snapshot origin independent of the Marketplace? | **No.** It is served by marketplace-zone code (`apps/api/src/control-plane`) inside the marketplace-role `platform-api` process. Independence holds only for the cache window | CODE-READ |
| Are entitlements independent? | **Yes.** Plan entitlements are read from the Clinic's own database (`PlanEntitlement`, `EntitlementsService`); the snapshot can only add an OFF on top | CODE-READ |
| Do gates stay locked on any failure path? | Yes: launch-locked and MFA-gated never open on cold, expired, invalid or failed-refresh paths in Clinic. Gap: Pharmacy and Lab accept unsigned or stale snapshots (G3, G4) | CODE-READ |
| Does anything flip a gate silently? | One path: a snapshot OFF whose `expiresAt` passed reverts to ON on the consumer clock (G5). Nothing else | CODE-READ |

## 2. Who serves the snapshot today

| Item | Fact | Source (CODE-READ) |
|---|---|---|
| Route | `GET /api/v1/control/v1/flags/snapshot?product=<p>` (ETag `"v<version>:<product>"`, `Cache-Control: no-cache`, poll 30 s) | Marketplace `control-plane/control-plane.controller.ts:74-84`, `flags.service.ts:445` |
| Process | Same NestJS process family as the Marketplace API (`platform-api`, marketplace role); no separate deployable | AH-C2 item 1, AH-F1 finding 3 |
| Auth | Per-product key plus HMAC-SHA256 request signature; replay nonces kept in an in-process `Map` (lost on restart, not shared across replicas) | `product-key.guard.ts:6-25` |
| Body | `{product, version, generatedAt, flags[], signature}`; signature is HMAC with the shared per-product secret, no key id, no validity window | `kiorly-flag-snapshot.ts` (Clinic), design C4-C5 |
| Consumers | Clinic (`KIORLY_CONTROL_PLANE_URL` / `KIORLY_FLAGS_URL`), Pharmacy and Lab (`KIORLY_FLAGS_URL`, `FLAGS_POLL_ENABLED=true` required), Dental calendar sync | Clinic `kiorly-flag-snapshot.service.ts:96-100`; Pharmacy `feature-flags.service.ts:41` |
| Push | `flag.changed` webhook (HMAC `ts.body`, 5 min skew, 500-id dedupe set in memory) triggers an immediate refresh; the poll stays the source of truth | `kiorly-flag-webhook.controller.ts` |

## 3. Client behaviour matrix

### 3.1 Clinic (reference implementation, `MarketplaceFlagSnapshotService` + `FeatureFlagsService`)

| State | Trigger | Ordinary flags | Launch-locked flags | MFA-gated flags | Label |
|---|---|---|---|---|---|
| UNMANAGED | no control-plane URL, no snapshot | code defaults and `UNMANAGED_DEFAULT_ON`; launch-locked open only in a declared test env or by a signed launch state (Ed25519, build SHA bound, G01-G20 PASS, founder approval) | as left | never opened by the launch state (`isMfaGatedFlag`) | CODE-READ |
| COLD | URL set, no snapshot and no usable cache | layer values null, so code default ON; no OFF can be known | closed: `gateSatisfied` is false and the unmanaged unlock is skipped because `managed` is true | closed | CODE-READ, covered by `ff-lkg-cache.node.test.ts` ("managed cold start...") |
| FRESH (age <= 10 min) | normal | snapshot values | `snap.gateSatisfied` | gate from snapshot only | CODE-READ |
| STALE (10 min to 24 h) | poll failing | last-known, served from memory; on-call alert `FLAG_SNAPSHOT_STALE` every 30 min; breaker probes every 5 min after 3 failures | last-known gate state | last-known | CODE-READ |
| EXPIRED (> 24 h, `KIORLY_FLAGS_MAX_STALE_MS`; `0` disables the bound) | origin down > 24 h | last-known OFFs persist | forced closed (`holdsLaunchLockedOff`) | forced closed | CODE-READ |
| Restart during outage | DB row `KiorlyFlagSnapshot` | restored by `loadPersisted()` after signature check; a cache that fails the check is ignored (start COLD) | as COLD or last state | as COLD or last state | CODE-READ |
| Bad body / signature | shape or HMAC fails | previous snapshot kept, error counted | unchanged | unchanged | CODE-READ |

Startup never awaits the origin: `onModuleInit` loads the DB copy and fires `refresh("startup")` without `await` (and skips polling entirely when `NODE_ENV=test`). A dead origin cannot block boot or readiness. CODE-READ.

Web client: `useEffectiveFlags` calls the Clinic API only (never the control plane) with `staleTime` 30 s; `isFlagOn` treats a not-yet-loaded or unknown flag as ON, and the API enforces with 403 `FEATURE_DISABLED`. So the UI never talks to the Marketplace for flags and cannot widen access. CODE-READ.

Admin and writes: `assertNotManaged()` rejects local platform/market flag writes with 409 `FLAG_MANAGED_BY_KIORLY` while managed; this is intended, but it means that during a long outage there is no local kill switch other than the org-scope switch (G6). CODE-READ.

### 3.2 Pharmacy and Lab (separate, older implementation)

| Behaviour | Pharmacy | Lab | Label |
|---|---|---|---|
| Poll enabled | only when `FLAGS_POLL_ENABLED=true` (off by default) | same pattern | CODE-READ (Pharmacy), UNVERIFIED (Lab, stub evaluator header) |
| Persisted copy | `FlagSnapshotCache`, restored at boot **without** signature re-check | restored at boot | CODE-READ |
| Staleness bound | none: last good copy served indefinitely | none seen | CODE-READ |
| Stale alert / cache-state metric | none | none seen | CODE-READ |
| Signature | `if (body.signature && !verifySnapshot(...))`: an unsigned body is accepted | UNVERIFIED | CODE-READ |
| Null snapshot | delegates to contracts `evaluateFlag(null, ...)` with code defaults; behaviour for launch-locked defined in the contracts package, not re-read here | same | UNVERIFIED |

### 3.3 Entitlements

`EntitlementsService.resolve(tenantId)` reads `PlanEntitlement` and per-tenant overrides from the Clinic database. `MobileEntitlementService` requires the plan entitlement first, then applies only snapshot OFFs. The Marketplace is not on this path; the billing-projection controller is an outbound read the Marketplace Control Center makes of the Clinic (signed partner read), not a dependency of Clinic evaluation. A Marketplace outage therefore cannot revoke or grant an entitlement. CODE-READ.

### 3.4 Control Center boundary

The Control Center (owner: DeepSeek) is the human write surface and signer; this task did not edit it. Clinic only consumes its signed output and exposes read-only status (`/admin` returns `{managed, snapshot meta}`). The trust boundary stays: products hold the verification secret, never an admin credential; MFA-gated flags are changed only by a human step-up in the Control Center. Target design below keeps that boundary. CODE-READ.

## 4. Gaps (ranked)

| # | Rank | Gap | Impact when the origin is down or absent | Label |
|---|---|---|---|---|
| G1 | **P0** | The snapshot has no independent origin: it lives in the marketplace-role process. "Marketplace never deployed" means no origin at all: Clinic runs permanently COLD (ordinary ON by default, launch-locked closed, no OFF can ever arrive) and Pharmacy/Lab have nothing to poll | Business products cannot receive a gate opening or a kill switch; the 24 h bound closes already-launched launch-locked features | CODE-READ |
| G2 | **P0** | EXPIRED closes every launch-locked flag including ones whose gate was already satisfied for a launched feature: a 24 h+ outage turns launched features OFF in Clinic. Safe but an availability cliff, and the Marketplace outage alone causes it | Launched features dark after 24 h; no per-flag distinction | CODE-READ |
| G3 | **P1** | Pharmacy accepts an unsigned snapshot body (`body.signature &&`) and restores the persisted copy without verification; Lab likely the same | A MITM or misrouted origin can set gates and OFFs; gate-open could be injected | CODE-READ (Pharmacy), UNVERIFIED (Lab) |
| G4 | **P1** | Pharmacy and Lab have no staleness bound, stale alert or cache state, and no default-closed for launch-locked on EXPIRED | An outage is invisible; last-known gate-open persists forever | CODE-READ |
| G5 | **P1** | Consumer-side `expiresAt` revert: an OFF whose `expiresAt` passed is ignored by the client clock (Clinic `layerValues` `live`), so a kill switch silently turns ON again when offline, with no newer signed snapshot | Silent reversal of a kill switch during an outage | CODE-READ (design C10-C11) |
| G6 | **P1** | During an outage there is no local operator kill switch for platform or market scope (`assertNotManaged`), and an OFF set at the origin after the last fetch cannot arrive | Cannot stop a bad feature without the origin | CODE-READ |
| G7 | **P1** | COLD is asymmetric: Clinic opens ordinary flags (code default ON), the provider consumer design says COLD fails closed for all flags; Pharmacy and Lab null-snapshot defaults are unread | Inconsistent behaviour across products on the same outage | CODE-READ (Clinic, design C9); UNVERIFIED (Pharmacy, Lab) |
| G8 | **P1** | Replay nonce store is in-process; `generatedAt` is last change time, so a 304 or old body cannot prove freshness; no anti-rollback; HMAC shared secret with no key id | Stale or rolled-back state can be re-served; rotation is a flag day | CODE-READ (see W9 design D1-D5) |
| G9 | **P2** | `loadPersisted` skips signature verification when `KIORLY_FLAGS_SECRET` is unset (`secret && !verify`), so in production a tampered DB row would be trusted | Needs DB write access; low | CODE-READ |
| G10 | **P2** | Webhook dedupe set is per process (memory); the `seen` set resets on restart | Duplicate refreshes only; harmless | CODE-READ |
| G11 | **P2** | No measured evidence yet that a Marketplace-stopped Clinic restart behaves as read (MD-02 of AH-C2 not run) | Confidence, not behaviour | UNVERIFIED |

## 5. Recommended target

1. **A platform-served snapshot.** A small `control-plane` service owned by the platform (the Control Center signer's neighbour, not the Marketplace), reading flag state from `kiorly_platform` (AH-C2) and serving the same route and schema-1 body byte-for-byte. The Marketplace becomes one consumer among the rest. The Marketplace process keeps serving schema 1 behind a compatibility route during transition; the consumer URL is configuration only (`KIORLY_CONTROL_PLANE_URL`), so cutover is a deploy-config flip and rollback is flipping it back.
2. **Signed, versioned, cacheable payload** (schema 2 from the W9 design, additive and negotiated): asymmetric signature with key id and pinned public keys, strictly increasing `(epoch, version)`, `issuedAt/notBefore/notAfter`, ETag plus `Cache-Control: public, max-age=30, stale-while-revalidate=300, stale-if-error=86400` so a CDN or edge cache can answer when the origin is down, a static object copy (read-only mirror) as fallback origin, and a second configured URL for consumers (`KIORLY_CONTROL_PLANE_FALLBACK_URL`).
3. **Fail-safe semantics, same on every consumer, from one shared library** (`kiorly-backend-components`, not copied per product):

   | Class | Cold | Stale before `notAfter` | Expired |
   |---|---|---|---|
   | ordinary (enabled by default) | code default ON | last-known | last-known; OFF stays OFF |
   | launch-locked, gate already satisfied | CLOSED | last-known | **last-known up to a per-class bound (72 h, PROPOSED, founder gate D4 in the W9 design), then CLOSED** |
   | launch-locked, gate not satisfied; MFA-gated; readiness; real-channel | CLOSED | last-known | CLOSED, never opened by any local or time-based path |

   Never silently flip a gate: only a newer verified snapshot, or the signed launch-state file (Clinic live pilot), can open a locked flag. A kill switch persists until a newer verified snapshot lifts it (fixes G5).
4. **Break-glass local OFF** (names only, operator set, audited): `KIORLY_FLAGS_LOCAL_OFF` narrows, never widens (fixes G6).
5. **Entitlements stay local** (no change); add a regression test so no entitlement read ever calls the control plane.
6. **Control Center stays read-only to products** and separately owned; this plan changes only the serving and consuming sides.

## 6. Acceptance tests

All run on TEST only after the owner approves; code-level versions run in CI with fixtures (no flag read or flipped on live).

| ID | Test | Pass condition |
|---|---|---|
| AT-1 | Marketplace stopped, Clinic restarted (cold with DB cache) | Ready; `cacheState` restored; launch-locked and MFA-gated unchanged |
| AT-2 | Marketplace never deployed, empty cache | Ready; ordinary ON by default; every launch-locked and MFA-gated flag closed; no boot loop; stale alert fires after 10 min |
| AT-3 | Origin down > bound | Class table of section 5 holds; ordinary flags and OFFs persist; recovery restores within one poll |
| AT-4 | Unsigned, wrong-signature, wrong-product, older-version body (all consumers incl. Pharmacy, Lab) | Rejected, last-known kept, counter incremented |
| AT-5 | Kill switch with `expiresAt` passed while offline | Still OFF until a newer snapshot |
| AT-6 | Entitlement read with control plane unreachable (network blocked) | Resolves from DB, no outbound call |
| AT-7 | Platform-served snapshot byte-compatible with schema 1; consumer pointed at it | Identical evaluation for the full flag catalogue (diff of effective flags, zero changes) |
| AT-8 | Primary and fallback URL: primary down | Consumer uses the fallback; FRESH state; signature verified identically |
| AT-9 | MFA-gated flag under every state | Never effective without a human step-up recorded in the snapshot |

## 7. Plan: small reversible PRs

| PR | Change | Repo | Owner (proposed) | Reversible by |
|---|---|---|---|---|
| 1 | Docs: this report, TRACKER row | Clinic | claude W88 | revert |
| 2 | Pharmacy/Lab: require a valid signature, verify persisted copy, add max-stale bound and `cacheState` meta (port Clinic logic) behind the shared lib once published; fixes G3, G4, G7 | pharmacy, lab | pharmacy/lab owners (DeepSeek) | config default stays fail-static until flag on |
| 3 | `kiorly-backend-components`: shared `flag-snapshot-consumer` (cache states, class table, anti-rollback, fallback URL) and fixture tests AT-4, AT-5 | backend-components | claude | revert, products still use own code |
| 4 | Clinic: adopt the shared consumer; remove consumer-side `expiresAt` revert; per-class expired bound (G2, G5, G9) | Clinic | claude | feature on a config flag |
| 5 | Platform control-plane service serving schema 1 from `kiorly_platform`; AT-7 diff test; Marketplace route kept | platform, marketplace | DeepSeek (service), claude (contract) | consumers' URL back to the Marketplace |
| 6 | Schema 2 signer and verifier (W9 design phases), fallback origin and cache headers | contracts, platform | claude / DeepSeek | negotiated header; v1 unchanged |
| 7 | TEST drill AT-1 to AT-3, AT-8 with evidence | TEST | coordinator approval needed | stop only |

Order: 2, 3, 4 (consumer safety, no infrastructure), then 5 (origin move), then 6. PR 5 depends on the AH-C2 platform database; do not start before it exists on TEST.

## 8. What this report does not claim

No TEST or live measurement was taken (all MD tests are UNVERIFIED). Lab and Pharmacy were read at the commits above only. The Control Center was not read or edited. The contracts `evaluateFlag(null)` default and the key-rotation design are referenced from the W9 design, not re-derived. Founder gates (D1 signature design, D2 cold behaviour of ordinary flags, D4 validity windows) remain open in the W9 design.
