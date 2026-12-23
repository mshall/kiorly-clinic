# W9 design: control-plane flag snapshot hardening (finding AH-B8)

Date 23 Dec 2026. Author: claude (wave-2 design agent). Status: DESIGN ONLY, nothing built, nothing run, no flag read or flipped. Evidence label for every statement about the future: PROPOSED. Report this refines: `audits/AH-B8.md`. Tracker rows: AH-B8 (this), AH-C4 (verification, uses section 9).

Code read at current main on 23 Dec 2026 via `gh api` (no local checkout of these repos): BC = `mshall/kiorly-backend-components` @ `4de02872`, PS = `mshall/kiorly-provider-services` @ `0c70268f`, CT = `mshall/kiorly-contracts` @ `f9563e87`. Every "CODE-READ" below is `repo path:line` at those SHAs. "UNVERIFIED" = not readable from these repos.

## 1. Decisions needed (recommendation first)

| # | Decision | Recommendation | Why |
|---|---|---|---|
| D1 | Snapshot signature: keep shared-secret HMAC or move to asymmetric | Ed25519 (or ECDSA P-256 if the cloud KMS cannot sign Ed25519: UNVERIFIED) signing by the Control Center, products hold PUBLIC keys only; keep HMAC-v1 served in parallel for old consumers until sunset | A consumer that holds the secret can forge its own snapshot (BC `flags.service.ts:422-423`, CT `hmac.ts:281-285`) |
| D2 | Cold start policy for ordinary flags | Catalogue code default (ON), not closed; closed only for the classes in section 5 | Founder rule: enabled by default; an outage must not stop business operations (AH-B8 F4) |
| D3 | Region meaning | `region` = deployment region of the serving stack (config constant), `market` = country of the organisation; both scopes exist | `region` does not exist today (BC `flags.service.ts:418` carries global/markets/orgs only) |
| D4 | Hard validity default | `notAfter = issuedAt + 72 h`, per-class override (section 5); consumer soft stale alert stays 10 min | Covers a weekend outage; launch-locked still bounded tighter (24 h) |
| D5 | Expired per-flag OFF on a stale consumer | Never reverts to ON on the consumer clock; only a newer verified snapshot may lift it | CT `flags.ts:111-122` reverts silently today |

Founder gates: D1 (security design), D2 (behaviour of every ordinary flag in an outage), D4. Everything else is engineering.

## 2. Current state (CODE-READ)

| # | Fact | Source |
|---|---|---|
| C1 | Provider routes with `@RequiresFlag` are evaluated by the local `FlagsService` (provider DB, 1 s cache) through `FlagGuard`, not by the snapshot consumer | BC `control-plane.module.ts:15` (APP_GUARD), `flag.guard.ts:16`, `flags.service.ts:71-80`; PS `app.module.ts:14` (ControlPlaneModule) and `:8` (ProviderFlagSnapshotModule only polls) |
| C2 | The consumer is documented as not wired: "remaining provider / package-lane wiring"; evidence FIXTURE_TESTED only | PS `docs/PROVIDER_FLAG_SNAPSHOT_LKG.md` "Limits" |
| C3 | Consumer boot: `loadPersisted()` then `startPolling()` unless `NODE_ENV=test`; exports `FLAG_SNAPSHOT_CONSUMER` for health only | PS `provider-flag-snapshot.module.ts:22-27,49` |
| C4 | Signature = HMAC-SHA256 over `canonicalJson(body minus signature)` with the per-product shared secret; no key id, no algorithm field | CT `hmac.ts:281-292`; BC `flags.service.ts:421-423` |
| C5 | Body is `{product, version, generatedAt, flags}`; `generatedAt` is `controlState.updatedAt` (last change), so it cannot prove freshness; no `notBefore/notAfter`, no issuer, no epoch | BC `flags.service.ts:420-421`; CT `flags.ts:16-22` |
| C6 | No monotonic check: `doRefresh` validates shape, verifies HMAC, calls `setCurrent`; `loadPersisted` likewise. An older validly signed body installs | PS `flag-snapshot-consumer.ts:260-289,423-431`; `flag-snapshot.ts:27-44` (version only checked `>= 0`) |
| C7 | A 304 re-anchors `fetchedAt` with no signed proof of freshness (any party answering 304 to a request carrying a known ETag keeps the cache "fresh") | PS `flag-snapshot-consumer.ts:408-413` |
| C8 | Persisted file: HMAC covers `payload` only; `fetchedAt`, `etag` are outside it; the code says so | PS `flag-snapshot-consumer.ts:285-288`; `flag-snapshot-store.ts:15-25` |
| C9 | Cache states: COLD (managed, nothing usable) fails closed for ALL flags; EXPIRED (> `KIORLY_FLAGS_MAX_STALE_MS`, default 24 h) keeps ordinary flags last-known and forces launch-locked OFF; `0` disables the bound | PS `flag-snapshot-consumer.ts:213-220,315-321,507-510,522-527` |
| C10 | Evaluator ignores an OFF whose `expiresAt` passed (flag reverts to ON by the consumer clock); `missing key` = enabled, except launch-locked = closed | CT `flags.ts:108-124,136-139` |
| C11 | Server sweep also flips expired OFFs to ON and bumps the version, so the signer already applies expiry; the consumer-side re-check is redundant and unsafe offline | BC `flags.service.ts:372-385` |
| C12 | Wire format scopes: global, markets, orgs. D-37 layers (environment, product, plan, branch, role, user) are never serialised | CT `flags.ts:12`; BC `flags.service.ts:106-110,418`; `flag-evaluator.ts:19-22` |
| C13 | Market comes from the request header `X-Kiorly-Market`, default `EG`; `orgId` is NOT passed by the guard, so org-scope OFFs and org-scoped editions do not apply at guard level | BC `flag.guard.ts:16` |
| C14 | Catalogue classes today: Module 146, Launch-locked 109, Integration 20, Commercial 10, AI 8 (293 keys). There is no kill-switch / readiness / MFA class value | CT `flags/catalogue.json` (counted 23 Dec); `flags.ts:5-14` |
| C15 | Safety controls are never flags (ADR-025), enforced by a CI forbidden-token list | CT `flags/safety-never-flags.json` |
| C16 | Admin writes are `@SuperAdminOnly @StepUp` (MFA step-up is a request guard, not a flag value) | BC `control-plane.controller.ts:130-256` (as read by AH-B8) |
| C17 | No rollback-to-version: reversal is a new change plus `FlagAudit` rows; history of past snapshot bodies is not stored | BC `flags.service.ts:351-364`; controller endpoint list |
| C18 | Snapshot endpoint nonce replay guard is an in-process `Map` | BC `product-key.guard.ts:7,21-26` |
| C19 | Snapshot request signature already has a 5 min skew rule (reusable for clock-sanity) | CT `hmac.ts:10,138-141` |
| C20 | Cache store: atomic 0600 JSON file, default `<cwd>/.cache/provider-flag-snapshot.json` (`<cwd>` may be an ephemeral container layer: UNVERIFIED) | PS `flag-snapshot-store.ts:35-38,79-90` |

## 3. Target protocol (snapshot schema 2, negotiated, additive)

Negotiation: consumer sends `X-Kiorly-Snapshot-Schema: 2` (signed headers unchanged). No header = the v1 body byte-for-byte as today (C4), so old consumers keep verifying. v2 is a new body, never a mutation of v1.

```
{ "schema": 2, "product": "kiorly", "environment": "test|prod", "region": "eg-cairo",
  "epoch": 1,            // bumped only by a documented key/history reset (never by normal changes)
  "version": 1042,       // strictly increasing per (product, environment, epoch); rollback also increases it
  "issuedAt": ISO, "notBefore": ISO, "notAfter": ISO,    // signer clock; notAfter = issuedAt + class TTL
  "rollbackOf": null | 1017,                              // audit link only
  "revokedKids": ["k-2026-01"],                           // signed by a non-revoked key
  "flags": [ { key, class, staleClass, scopes, dependsOn, launchLocked, gateSatisfied,
               values: { global?, markets?, regions?, orgs?, layers? }, expiresAt? } ],
  "kid": "ck-2026-12-a", "alg": "ed25519", "signature": "..." }
```

Rules (all enforced by the consumer, PROPOSED):
1. **Verify**: `kid` must be in the pinned key set and not revoked; `alg` must be on the allow-list (no `none`, no downgrade from a configured asymmetric mode to HMAC); signature covers every field including `kid`, `alg`, `notAfter`.
2. **Validity**: reject if `now < notBefore - 5 min` or `now >= notAfter` (the 5 min matches CT `hmac.ts:10`). Past `notAfter` the snapshot is EXPIRED and class rules in section 5 apply. The signer re-issues a fresh `issuedAt/notAfter` on every poll for v2 (cheap: one signature), so there is no unauthenticated 304 re-anchor (fixes C7). `ETag` may remain only as a bandwidth hint; a 304 never advances validity.
3. **Anti-rollback**: persisted record keeps `highest = (epoch, version, digest)`. Accept a body only if `(epoch, version) > highest`, or equal with the same digest and a later `issuedAt`. A lower version, or a lower epoch, is rejected and counted (`rejectedRollback`), the current LKG stays. A `epoch` increase is accepted only when signed by a key marked `epochReset: true` in the pinned key set.
4. **Local clock sanity**: if wall clock is before the LKG `issuedAt - 5 min`, or jumps back more than 5 min, age uses a process-monotonic baseline and the state is reported `clockSuspect` (does not widen any validity).
5. **Persisted record (fixes C8)**: new schema 2 file `{schema, product, payload, fetchedAt, highest, lastAttemptAt, mac}` where `mac = HMAC-SHA256(localKey, canonicalJson(all fields except mac))`. `localKey` = HKDF(`KIORLY_FLAGS_CACHE_KEY` from the secret store, info `"flag-cache-v2"`), a per-deployment key that is NOT the signing key and is NOT in the image. Missing/invalid mac: payload is still re-verified against the signature and validity, but `fetchedAt` is then set to `max(issuedAt, file mtime)` and the file is rewritten (never trusted to extend freshness).
6. **Scope check**: `product`, `environment`, `region` must equal the consumer's configured values (wrong-tenant/region snapshot rejected, `rejectedScope`).
7. **Hierarchy parity (C12)**: serialise `environment`, `product`, `plan` layers under `values.layers` (small, org-independent). `branch`, `role`, `user` layers stay local-only and are documented as "not outage-grade": an outage-grade kill must be set at global/region/market/org.

Scopes in v2: global > region > market > org (tenant = org; `tenants` is an alias of `orgs` in docs only). Any OFF wins (unchanged semantics, CT `flags.ts:88`). Evaluator gains `ctx.region`; `ctx.market` and `ctx.orgId` come from trusted sources (section 7).

## 4. Key management (no secrets in any repo)

- Signing private key: held in the cloud secret manager / KMS of the Control Center account (`KIORLY_FLAGS_SIGNING_KEY_REF` = reference name only). The signer process never logs or serialises it. If KMS signs, the key never leaves it.
- Consumers hold public keys: `KIORLY_FLAGS_TRUSTED_KEYS` = JSON `[{kid, alg, publicKey, notBefore, notAfter, epochReset?}]` supplied by deploy config / secret store (public, but still not committed with real values; the repo holds only fixtures generated at test time).
- Rotation (no flag day): (1) generate key B; (2) add B to every consumer's trusted set and deploy (consumers accept A and B); (3) switch the signer to B; (4) keep A trusted for `max(notAfter TTL) + 7 d`; (5) remove A. Emergency compromise: signer signs a snapshot with B containing `revokedKids:[A]`; consumers also honour `KIORLY_FLAGS_REVOKED_KIDS` for an offline revoke. A consumer that has only A and no way to reach B is the one case needing a manual deploy: tested in section 9 (`rotation_unknown_kid`).
- HMAC v1 stays during transition with per-product `kid` added to the registration row (additive column), and the existing per-product secret rotation is documented the same way (dual-accept window).
- Request authentication (product-key HMAC, CT `hmac.ts`) is unchanged but gets a shared nonce store (C18: Redis/DB table with 5 min TTL) in phase 5.
- Repo gates: add a CI grep rule rejecting PEM/`BEGIN PRIVATE KEY`, 64-hex+ literals in `src/control-plane/**`, and any non-fixture `KIORLY_FLAGS_*` value.

## 5. Stale and cold behaviour per flag class

New additive catalogue field `staleClass` (default derived from `class`, reviewed list committed in CT `flags/catalogue.json`; unknown value is treated as `launch_locked` = most conservative). Classes follow the founder flags rule.

| staleClass | Examples / mapping | Cold (no usable snapshot or LKG) | Fresh/stale, before `notAfter` | Expired (`now >= notAfter`) | Value `expiresAt` passed while stale/expired | Invalid signature / unknown kid / rollback / wrong scope |
|---|---|---|---|---|---|---|
| `ordinary` | catalogue `Module`, `AI` default-ON flags | catalogue code default (ON), reason `cold_default`, metric `coldDefaultReads` | snapshot value | last-known value; OFF stays OFF, ON stays ON; alert `expired` | OFF stays OFF (no local expiry); lifted only by a newer verified snapshot | body ignored, LKG kept, counted; state follows LKG age |
| `kill_switch` | any flag currently carrying a global/market/org OFF set as emergency (`emergency` audit event) | code default ON, **unless** local break-glass `KIORLY_FLAGS_LOCAL_OFF` (names only, operator-set) | snapshot value | last-known value (OFF persists) | OFF persists (this is the case D5 fixes) | as ordinary |
| `launch_locked` | catalogue `Launch-locked` (109) | CLOSED (`no_snapshot_launch_locked`) | snapshot `gateSatisfied` | CLOSED after the class bound (24 h from `issuedAt`, tighter than `notAfter`) | n/a (gate based) | CLOSED if LKG does not verify |
| `readiness` | `market.<cc>.live`, capacity/gate prerequisites | CLOSED | snapshot value | CLOSED after bound | n/a | CLOSED |
| `real_channel` | live payments, WhatsApp/SMS/email, provider channels (`Integration`, `Commercial`) | CLOSED; stays on mock provider (founder rule: providers stay mock until gate) | snapshot value | last-known value up to 24 h, then CLOSED | OFF persists | CLOSED if LKG does not verify |
| `mfa_gated` | admin writes behind `@StepUp` (C16) | MFA still required; not a flag | MFA still required | MFA still required | n/a | n/a: snapshot can never grant an MFA-gated action; the guard asks the step-up service, not the consumer |
| `security_control` | ADR-025 never-flags (C15) | not in the snapshot, not evaluable | same | same | same | a key matching a forbidden token in a snapshot is rejected by the consumer and fails CI in CT |

Resulting invariants: (1) a stale or missing control plane never turns a closed class on; (2) an ordinary flag never silently reverts ON because of the consumer clock; (3) a cold start of a restarted provider leaves business operations running (ordinary classes default ON) while launch-locked, readiness and real channels stay closed; (4) every cold/expired read is counted and surfaced in `/health/service` `flagSnapshot` (state, `coldDefaultReads`, `expiredHeldReads`, `rejectedRollback`, `rejectedSignature`, `rejectedScope`, `clockSuspect`; still no payloads, no PHI).

**Last-known-good on disk (D2 support)**: persistent path required in managed mode: `KIORLY_FLAGS_CACHE_FILE` must be on a mounted persistent volume; startup logs `lkg_ephemeral` if the directory is on the container layer or is not writable (C20). The LKG is written after every verified install, and after a restart it is loaded before the first poll (existing behaviour, PS `flag-snapshot-consumer.ts:241-293`). Optional phase 6: a release-signed **seed baseline** shipped in the image, containing only values that can close (every `gateSatisfied=false`, no grants), used when no LKG exists, so a first-ever cold start has the real kill-switch history of build time but cannot grant anything.

## 6. Wiring into request-time evaluation (fixes C1, C2)

1. Move the consumer (leaf, no Nest/Prisma) from PS `apps/api/src/provider-flag-snapshot/` into BC `src/control-plane/snapshot-consumer/` (shared components rule), PS re-exports; keep the DEFECT-05 leaf rule (PS `provider-flag-snapshot.module.ts:1-10`).
2. Add an optional DI token `FLAG_DECISION_OVERLAY` to BC `FlagGuard`/`FlagsService.evaluate`. No overlay provided = today's behaviour exactly (backward compatible, marketplace unaffected).
3. Modes via config `KIORLY_FLAGS_SNAPSHOT_MODE`: `off` (today) -> `shadow` (evaluate both, log+count disagreements, enforce local) -> `and` (enforced = local AND snapshot; "any OFF wins") -> `authoritative` (snapshot only, local DB read only by admin routes). `authoritative` is allowed only after AH-B3 answers whether the provider DB is the marketplace DB (AH-B8 open question 1).
4. In `and`/`authoritative`, cold/expired outcomes use the section 5 table, not the consumer's current "COLD closes everything" rule (C9): change `evaluate()` COLD branch to class-aware (additive: new reasons `cold_default`, `expired_held`; old `cold_no_snapshot` kept for closed classes).
5. `FlagGuard` passes `{market (trusted), region (config), orgId, edition, packs}` (C13).

## 7. Tenant, region and market from a trusted source

- `MarketResolver` precedence: (1) market of the authenticated principal's organisation (organisation record, resolved after auth; the field exists on the org country/market data in the marketplace/provider schema: UNVERIFIED exact column, confirm in AH-B3 output); (2) a gateway assertion `X-Kiorly-Edge-Market` accepted only with a valid HMAC `X-Kiorly-Edge-Sig` over `(market, requestId, ts)` using an edge key from the secret store; (3) `KIORLY_DEFAULT_MARKET`. The raw `X-Kiorly-Market` header (BC `flag.guard.ts:16`) is ignored in enforce mode; a mismatch with (1) increments `marketHeaderMismatch`.
- Rollout switch `KIORLY_MARKET_SOURCE=legacy|shadow|trusted` (default `legacy` for one release, `shadow` next, then `trusted`); legacy keeps today's behaviour so no client breaks. Unauthenticated public routes use (2) or (3) only.
- `region` is never request-derived: `KIORLY_REGION` from deploy config, compared against the snapshot `region` (rule 6).
- Wrong tenant: a snapshot for another product/environment/region is rejected; an org with no row evaluates by global/region/market only (no per-org snapshot exists; none is proposed).

## 8. Rollback-to-version

- Additive table in the marketplace schema (BC owns): `FlagSnapshotHistory(id, product, environment, epoch, version, digest, bodyJson, createdAt, createdBy)`, written inside `bump()` (BC `flags.service.ts:356-364`) with retention 90 days or 500 versions. The provider schema is generated from the marketplace schema, so it inherits it without a hand-written provider migration.
- Admin op `POST /admin/flags/rollback {toVersion, reason, ticket}` guarded `@SuperAdminOnly @StepUp` plus maker-checker like other broad changes (money-path rule, BC `flags.service.ts:233`). It rewrites `FlagValue` rows to the target version's OFF set in one transaction, writes `FlagAudit` event `ROLLBACK`, bumps to NEW version `N+1` with `rollbackOf = toVersion`. The version number never decreases (compatible with rule 3). Gate evidence and entitlement are NOT rolled back: `gateSatisfied` is recomputed from current evidence, so a rollback can close but never re-grant a launch-locked flag.
- Outage-time rollback: not possible by definition (control plane offline); the offline lever is the local break-glass `KIORLY_FLAGS_LOCAL_OFF` (section 5), recorded in the runbook.

## 9. Migration plan (additive, backward compatible, no deploy implied)

| Phase | Change | Repos | Compatibility | Exit evidence |
|---|---|---|---|---|
| P0 | This design approved; D1-D5 decided; `staleClass` list reviewed | CT docs | none | founder decision recorded |
| P1 | v2 body behind `X-Kiorly-Snapshot-Schema: 2`; `kid`, `epoch`, validity, `regions`, `layers`; `FlagSnapshotHistory`; `kid` column on registration; dual-sign (Ed25519 + HMAC-v1) | CT minor, BC minor | v1 untouched; old consumers ignore the header | unit tests T1-T9 below FIXTURE_TESTED |
| P2 | Consumer v2: verify/validity/anti-rollback/MAC'd cache/scope check/class-aware cold; reads v1 or v2 | BC (moved consumer), PS re-export | v1 snapshots still accepted when `KIORLY_FLAGS_ALG=hmac-v1` | consumer unit + file-store tests |
| P3 | Wiring in `shadow` mode, then `and` mode; `MarketResolver` in `shadow` | BC, PS | overlay optional, default off | shadow disagreement count = 0 on TEST for 24 h |
| P4 | Scenario C drill (section 10 TEST steps) | TEST only | none | DEPLOYED_TEST evidence (AH-C4) |
| P5 | `trusted` market source; shared nonce store; rollback op; key rotation rehearsal | BC, PS | switches, not removals | rotation + rollback tests green |
| P6 | HMAC-v1 sunset (separate decision), optional seed baseline, optional static signed file/CDN for distribution (AH-B8 action 8) | all | one release notice in mailbox | founder gate |

Version rules: breaking = major + mailbox note; none of P1-P5 is breaking. Mailbox FYI at each phase; CT/BC/PS claims rows in the claims table before touching `flags.ts`, `flags.service.ts`, `flag.guard.ts`, `flag-snapshot-consumer.ts`.

## 10. Scenario C (Control Center offline): experiments and exact tests

### 10.1 Offline fixture tests (no network, injected clock/fetch/store; synthetic keys generated in-test)
File `kiorly-backend-components/src/control-plane/snapshot-consumer/snapshot-consumer.v2.unit.spec.ts` (and a PS re-export smoke test `provider-flag-snapshot.unit.spec.ts`). Each test names the invariant; "must" assertions are exact.

| ID | Case | Setup | Assertion |
|---|---|---|---|
| T1 | valid snapshot | v2 signed, now within window | state FRESH; ordinary ON, a market-OFF flag OFF for that market; `meta().version` set; LKG file written with valid mac |
| T2 | expired snapshot, ordinary | advance clock past `notAfter` | state EXPIRED; ordinary last-known unchanged (ON stays ON, OFF stays OFF); `expiredHeldReads` increments; no throw |
| T3 | expired, launch-locked/readiness/real_channel | same | decision `enabled=false`, `heldOff=true`; closed after the class bound even if snapshot said ON |
| T4 | expired per-flag OFF on a stale snapshot | OFF with `expiresAt` in the past, snapshot stale | OFF still effective (fixes C10); after a newer verified snapshot without the OFF it becomes ON |
| T5 | invalid signature (body edited, wrong key, `alg:none`, unknown `kid`, revoked `kid`) | each variant | not installed, LKG kept, `rejectedSignature` +1, static error text only (no echo) |
| T6 | missing config | no URL / no key set / no secret | UNMANAGED stays no-authority; managed without keys: refuses install, warns once, LKG ignored |
| T7 | wrong tenant/scope | snapshot with other `product`, `environment`, `region` | rejected, `rejectedScope` +1; org with no row evaluates by global/region/market |
| T8 | rollback (replay) | install v1042, offer v1017 validly signed; also epoch-1 after epoch-2 | v1017 rejected, `rejectedRollback` +1, version stays 1042; same version+digest with later `issuedAt` accepted; epoch bump only by `epochReset` key |
| T9 | recovery | after T2 restore fetch returning v1043 | one transition log `EXPIRED -> FRESH`, version 1043, breaker closed, launch-locked returns per `gateSatisfied`, no grant without evidence |
| T10 | cold start | no file, managed, fetch failing | ordinary ON `cold_default`; launch-locked/readiness/real_channel CLOSED; business-route harness returns success for non-launch-locked routes |
| T11 | tampered cache | edit `fetchedAt`, `highest`, drop `mac`; replace payload with older valid snapshot | `fetchedAt` not honoured (clamped), older payload rejected by `highest`, rewritten file valid |
| T12 | 304/no-proof | server answers 304 | validity not advanced in v2 (age keeps growing) |
| T13 | key rotation | accept A and B; signer switches; remove A | no gap; `rotation_unknown_kid` case: consumer without B stays on LKG, alert, no crash |
| T14 | class table | table-driven over every `staleClass` x state (cold, fresh, expired) | matches section 5 exactly (golden table in the spec) |
| T15 | kill-switch persistence | emergency OFF then outage > `notAfter` | still OFF; local break-glass names an extra flag OFF while cold |
| T16 | secrets hygiene | capture all logs/meta/metrics | no key material, no payload, no header values |

Contracts tests (CT `test/flags-eval.test.ts`, new `flags-eval-v2.test.ts`): evaluator with `ctx.region`, `layers`, `honourValueExpiry:false`; classes of `catalogue.json` all have a valid `staleClass`; no security-control token key in the snapshot (`safety-never-flags.json`).

### 10.2 BC integration tests (private DB and ports, per repo convention)
- `snapshot.v2.int.spec.ts`: v1 request returns the byte-identical v1 body; v2 request returns `kid`, strictly increasing `version`, `notAfter > issuedAt`; two polls give different `issuedAt` and same `version`.
- `flag-rollback.int.spec.ts`: rollback creates version N+1 with `rollbackOf`; a revoked gate stays closed; requires step-up and a second approver; audit row exists.
- `flag-guard-market.int.spec.ts`: market-OFF flag, spoofed `X-Kiorly-Market: XX` against an org of market `EG` -> 403 `FEATURE_DISABLED` scope market in `trusted` mode; legacy mode unchanged; guard now passes `orgId` (org-OFF test).

### 10.3 TEST drill (after P3; follows AH-B8 section 6; not run)
Authorised isolated TEST only, synthetic flag keys and a dedicated product registration, reserved window, no real data, no shared keys. Cases mapped to the seven required: (1) valid: baseline FRESH, record version/p50/p95 of 3 flagged and 3 unflagged business routes; (2) block egress to the control URL, set `KIORLY_FLAGS_MAX_STALE_MS`-equivalent short `notAfter` via the TEST signer config, observe FRESH -> STALE -> EXPIRED with business routes unaffected; (3) invalid signature: point the provider at a stub that serves a snapshot signed by an unknown key; (4) missing config: boot one instance with no keys and one with a deleted cache; (5) wrong tenant: stub serves another region's snapshot; (6) rollback: stub replays an older signed body; after recovery run the real rollback op and time propagation; (7) recovery: restore egress, expect one `EXPIRED -> FRESH` transition and version advance. Abort on: any non-synthetic tenant impacted, >5% errors on unrelated routes for 2 min, other TEST agents affected, any secret in logs. Evidence label `DEPLOYED_TEST` only if actually run; otherwise `FIXTURE_TESTED`.

Run commands (when built): `npm run typecheck`, `npm run test:unit -w <pkg> -- snapshot-consumer`, `npm run test:integration -w apps/api`, plus CT `npm test` and the catalogue/naming gates.

## 11. Risks and non-goals

- Dual-sign adds one signature per poll per product: negligible; a signer outage equals a Control Center outage (accepted, that is the scenario).
- A long-lived emergency OFF now survives outages even if it was set with an `expiresAt`: intended; the operator lifts it with a new version.
- `ordinary` cold default ON can expose an ordinary flag that an operator turned OFF within the last poll interval before a restart with no LKG: mitigated by persistent LKG, seed baseline (P6) and `KIORLY_FLAGS_LOCAL_OFF`; residual risk accepted by D2 if approved.
- Non-goals: moving distribution to a CDN (AH-B8 action 8, P6 option), per-org snapshots, branch/role/user layers in the snapshot, any change to MFA step-up behaviour, any change to Clinic/Pharmacy/Lab/Dental flag readers (not read: UNVERIFIED, need a separate pass; they use the same endpoint, BC `control-plane.controller.ts:73`), no product code or deploy in this document.
