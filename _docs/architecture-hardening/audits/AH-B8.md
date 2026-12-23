# AH-B8: Control plane and feature-flag runtime independence (read-only audit, 23 Dec 2026)

Paths: BC = mshall/kiorly-backend-components (main), PS = mshall/kiorly-provider-services (main), MP = mshall/kiorly-marketplace (main), CT = mshall/kiorly-contracts (main). All reads via `gh api contents`, nothing executed, ~24 GitHub API calls. Local copies of the files are in `.../scratchpad/ah/src/`.

## 1. Scope
Directive s15 (control plane vs data plane, signed snapshots, local evaluation, background refresh, last-known-good, expiry, revocation, tenant/region overrides, safe defaults, rollback, audit) mapped to code for each flag consumer. Not covered (owned by others): dependency graph (B1), handles (B4), baseline (B7), schema ownership (B3), build guard (B6), UI (B9). Clinic/Pharmacy/Lab/Dental product repos not read (outside the named repos); they use the same snapshot endpoint (BC `control.controller.ts:73`) and need a separate pass.

## 2. Findings (ranked)

### F1 (P0). The signed-snapshot + LKG client exists only in PS and is NOT wired into any request-time evaluation
- CODE-READ: `PS docs/PROVIDER_FLAG_SNAPSHOT_LKG.md` "Limits": "Provider call sites still evaluate through `@kiorly/platform` FlagsService ... routing provider flag reads through FlagSnapshotConsumer.evaluate() ... is the remaining ... wiring". Evidence label in that doc: FIXTURE_TESTED only, no TEST drill.
- CODE-READ: `PS apps/api/src/app.module.ts:14` imports `ControlPlaneModule` from `@kiorly/platform`; `BC control-plane.module.ts:15` registers `FlagGuard` as `APP_GUARD`. So provider routes with `@RequiresFlag` evaluate via the local `FlagsService` (DB), while `ProviderFlagSnapshotModule` (app.module.ts:8) only polls, persists and reports `meta()` on `/health/service`.
- Consequence: the LKG/expiry/hold-off behaviour described in the doc is not what protects a provider request today.

### F2 (P0, UNVERIFIED topology). How provider flag state is propagated from the marketplace Control Center is undetermined
- CODE-READ: MP `app.module.ts:7,92` mounts `ControlPlaneModule` in-process in the modular monolith: Control Center = the marketplace API. Reads are in-process, so no network dependency for marketplace itself (but the Control Center admin plane and the data plane share one process, one DB and one deploy: not separated per s15).
- CODE-READ: PS also mounts its own `ControlPlaneModule`, i.e. its own `FlagValue/FlagDefinition/FlagGateEvidence` reads from its DB (`BC flags.service.ts:71-80`). The PS LKG doc says the provider Prisma schema is "generated from the marketplace schema".
- UNVERIFIED: whether the provider DB is the same physical DB as the marketplace (then Control Center state is shared through the DB, a runtime/data coupling, see B3), or a separate DB (then flag changes made in Control Center reach the provider only via the unwired snapshot, i.e. drift). Either answer fails s15. Need `KIORLY_*DATABASE*` wiring from deploy config (not read here).

### F3 (P0). Per-consumer read mode and outage behaviour (table)
| Consumer | Read mode | Control plane unreachable | Evidence |
|---|---|---|---|
| Marketplace (`FlagGuard`, `FlagsService.evaluate`) | In-process, DB read cached 1 s (`load()`), no HTTP | No Control Center hop. DB error: `load()` throws, no stale-while-error, guarded routes error (fail closed by exception, not by policy) | CODE-READ BC flags.service.ts:71-73, flag.guard.ts:11-17 |
| Provider (current path) | Same local `FlagsService`, provider DB, 1 s cache | Same as above; Control Center HTTP never consulted | CODE-READ PS app.module.ts:14 |
| Provider (snapshot consumer, unwired) | Poll 30 s (ETag/304, 8 s timeout), HMAC-verified, atomic 0600 file LKG | FRESH <=10 min, STALE, EXPIRED >24 h (`MAX_STALE_MS=0` disables bound); breaker after 3 fails, probe 5 min | CODE-READ flag-snapshot-consumer.ts:311-327, 395-440, doc table |
| Clinic/other products | not read | UNVERIFIED | - |

### F4 (P1). Fail-open vs fail-closed semantics when config is stale or missing
- CODE-READ: CT `src/flags.ts:92-146`: ordinary flags are OFF-only kill switches; a flag missing from the snapshot evaluates enabled (`reason: "default"`); launch-locked missing => `no_snapshot_launch_locked` (closed); `awaiting_gate` closed. This matches "stale config must not bypass launch-locked controls" for launch-locked flags.
- CODE-READ: a stale snapshot carrying an OFF with `expiresAt` in the past is treated as ON by the local clock (flags.ts:109-122). An ordinary OFF kill-switch therefore silently reverts to ON on a stale consumer (fail open) and cannot be re-applied while the control plane is offline.
- CODE-READ: consumer `EXPIRED` state keeps ordinary flags at last-known values (fail static) and forces only launch-locked OFF (consumer.ts:522-527); `COLD` (managed, nothing usable) fails closed for ALL flags including ordinary ones (consumer.ts:507-510). If wired, a cold start during a Control Center outage would disable every flagged business capability: conflicts with "outage must not stop independent business operations". Needs a decision (cold + ordinary = code-catalogue default instead of OFF).
- CODE-READ: BC `flags.service.ts:92-97` fail-closes a catalogue key missing in DB using the code definition. Good; this is the safe-default pattern to reuse.

### F5 (P1). Signature, expiry, revocation, rollback gaps in the snapshot protocol
- Signature: CODE-READ BC flags.service.ts:421-423 `signSnapshot(secret, {product,version,generatedAt,flags})`, HMAC with the per-product shared secret (`decryptField(reg.secretEnc)`). Symmetric: any consumer holding the secret can forge a snapshot for its own product; no key id / rotation field in the body.
- No validity window in the snapshot: no `notAfter`/TTL field. `generatedAt` is `controlState.updatedAt` (last change time), not generation time (flags.service.ts:421), so it cannot prove freshness. Consumer ages by its own `fetchedAt` (consumer.ts:317-320).
- No anti-rollback/replay: UNVERIFIED-leaning; I found no `version` monotonicity check in `refresh` (consumer.ts:395-440: validate shape, verify HMAC, `setCurrent`). An older validly signed snapshot (e.g. replayed by a MITM or restored cache) would install and reset the age anchor. Needs a negative test.
- Persisted file: the HMAC covers the payload only; `fetchedAt` on disk is not covered (consumer.ts:285-288 admits this), so editing the file's `fetchedAt` can extend freshness of a valid old payload. File is 0600 and provider-owned, so low exploitability but a free hardening.
- Revocation: only way to revoke a grant is a new snapshot or the `flag.changed` webhook (flags.service.ts:428-450, signed, 10 s timeout, outbox retry). Control Center offline = no revocation of anything, by design of OFF-only flags; there is no separate signed revocation list or product-key revocation check on the consumer side.
- Rollback: no snapshot rollback API in the controller (endpoints listed at control-plane.controller.ts:106-256: values, gate, gate/revoke, definitions, requests, sweep, products). Rollback = new change (version bumps) and audit rows (`FlagAudit`, `auditRow` flags.service.ts:351) so audit exists; rollback-to-version does not.
- Nonce replay guard for the snapshot endpoint is an in-memory `Map` per instance (product-key.guard.ts:7,22-27): not shared across API tasks (UNVERIFIED how many replicas run).

### F6 (P1). Tenant and region scope
- CODE-READ: snapshot wire format carries `global`, `markets`, `orgs` only (flags.service.ts:418; cohort OFF expanded into orgs, :410-417). D-37 hierarchy layers (environment, product, plan, branch, role, user) are explicitly "never serialised into the signed product snapshot" (flag-evaluator.ts:19-22, SnapshotFlag.hierarchyOff). A snapshot-only consumer (provider after wiring) therefore cannot honour branch/role/user/plan/env kill switches set in Control Center: parity gap vs the in-process evaluator.
- CODE-READ: "region" does not exist as a scope; only `market`. `FlagGuard` takes the market from the request header `X-Kiorly-Market`, default `EG` (flag.guard.ts:15). If an edge does not overwrite that header, a caller can choose a market with no OFF override (UNVERIFIED: gateway sanitisation not read). Needs a negative test: market-OFF flag with a spoofed header.
- Wrong tenant/region scope behaviour for snapshots: product is checked (`PRODUCT_KEY_MISMATCH` controller :80, consumer rejects other-product cache consumer.ts:259-263); org/market scope is evaluated per request, there is no per-tenant snapshot.

### F7 (P2). Control plane / data plane separation is logical only
- CODE-READ: admin writes (`@SuperAdminOnly @StepUp @Put admin/flags/...`, controller :130-256) live in the same Nest app as evaluation and the product snapshot endpoint; approval/maker-checker (`approvals.service.ts`, emergency review `overdueEmergencyReviews`) is good governance but not runtime separation. Any marketplace outage takes Control Center admin AND the snapshot endpoint with it.
- Propagation observability exists: `/admin/flags/propagation` computes `STALE` when a product is >60 s behind (flags.service.ts:457-470), plus PS `meta()`/metrics on `/health/service`. Good base for experiment evidence.

## 3. Gap table against directive s15
| s15 requirement | Status | Evidence |
|---|---|---|
| Control Center not a per-request dependency | MET for marketplace (in-process); PS path undetermined (F2); snapshot polling exists but unwired | MP app.module.ts:92; PS doc Limits |
| Separate control plane / data plane / config distribution / policy evaluation / admin ops | PARTIAL: distribution (`/control/v1/flags/snapshot`) and evaluation (contracts) are separable code; deployed together | BC control-plane.controller.ts:73 |
| Versioned configuration | MET (`controlState.version`, ETag `"v<ver>:<product>"`) | flags.service.ts:357,425 |
| Signed snapshots | PARTIAL: HMAC shared secret, no kid/rotation/asymmetric | flags.service.ts:423 |
| Local evaluation | MET in-process; consumer evaluator exists via contracts; provider not wired | consumer.ts:499-527 |
| Background refresh | MET in consumer (30 s, breaker); marketplace n/a | consumer.ts:311, doc |
| Last-known-good | MET in consumer (file, atomic, verified on boot); not wired | flag-snapshot-store.ts |
| Expiry | PARTIAL: staleness bound for launch-locked (24 h default); snapshot has no validity window; per-flag OFF expiry reverts ON on stale cache | consumer.ts:319; ct flags.ts:109-122 |
| Revocation | PARTIAL: OFF changes + signed `flag.changed` push; no offline revocation list, no consumer revocation of product key | flags.service.ts:428 |
| Tenant and regional overrides | PARTIAL: global/market/org only in snapshot; local hierarchy not serialised; no region scope | flags.service.ts:418; flag-evaluator.ts:19 |
| Safe defaults | PARTIAL: launch-locked closed; ordinary default ON; COLD closes all ordinary flags | ct flags.ts:136-139; consumer.ts:507 |
| Rollback | GAP: no rollback-to-version; reversal = new change | controller endpoint list |
| Audit | MET for changes (`FlagAudit`, emergency review); GAP: no audit of consumer stale/hold-off decisions beyond counters/logs | flags.service.ts:351; consumer metrics |
| Launch-locked / MFA-gated on stale/missing config | launch-locked MET (closed on missing, closed after bound if wired); MFA-gated: `@StepUp` guards admin writes server-side, but a step-up/MFA gate is NOT a flag value, so a stale snapshot cannot grant it (UNVERIFIED test) | controller :130; Docs/CONTROL_CENTER.md:25 |

## 4. Risks
1. Claiming provider independence from a stale control plane before F1 wiring: today it would be false (F1/F2).
2. Cold start + ordinary-flag fail-closed during outage could stop booking/scheduling on a restarted provider (F4).
3. Kill-switch (ordinary OFF) cannot be applied or re-applied during outage; expired OFF flips ON on stale consumers (F4).
4. Shared-secret HMAC: provider compromise allows forging its own snapshot; replay of an old signed snapshot not demonstrably blocked (F5).
5. Spoofable market header could bypass market-scoped kill switches (F6, unverified edge sanitisation).

## 5. Recommended next actions (owner proposal, priority)
| # | Action | Owner | Prio |
|---|---|---|---|
| 1 | Determine provider flag data path: is provider DB == marketplace DB? Record in B3/B1 outputs | DeepSeek (B3/B1) | P0 |
| 2 | Wire provider request-time evaluation to `FlagSnapshotConsumer.evaluate()` (or LKG overlay) behind a gate; keep local FlagsService as admin-only | Provider lane owner | P0 |
| 3 | Decide COLD policy for ordinary flags (catalogue code default vs closed) and document | Founder/architect | P0 |
| 4 | Add `version` monotonic check + `notAfter` + key id to snapshot, include `fetchedAt` in the persisted HMAC or re-anchor to generation time; backend-components + contracts minor bump | Backend-components owner | P1 |
| 5 | Serialise or explicitly document the D-37 layers for snapshot consumers; add region scope or declare market==region | Backend-components owner | P1 |
| 6 | Negative tests: spoofed `X-Kiorly-Market`, replay of older signed snapshot, tampered cache `fetchedAt`, expired OFF on stale snapshot | QA lane | P1 |
| 7 | Rollback-to-version admin op with audit; shared nonce store | Backend-components owner | P2 |
| 8 | Split snapshot endpoint into a read-only distribution deployable (static/CDN signed file) to separate planes | Architect | P2 |

## 6. Failure scenario C (Control Center offline): proposed experiment steps (not run)
Environment: authorized isolated TEST only, synthetic data, a dedicated test product registration (not shared keys), a reserved window; no flag in use by other TEST work is touched (use synthetic flag keys or a dedicated test org).
Preconditions: provider and marketplace deployed with the wiring from action 2 (otherwise the experiment can only prove the marketplace in-process path); `/health/service` `flagSnapshot.meta()` visible; baseline: record `cacheState`, `version`, `refreshOk`, p50/p95 latency of 3 flagged and 3 unflagged business routes (booking create, scheduling, invoicing, existing-record read).
Steps:
1. Baseline (10 min): all green, state FRESH, record version V.
2. Make the control plane unreachable the least invasive way (block provider egress to the control URL with a TEST-only network rule, or point `KIORLY_CONTROL_PLANE_URL` to a black hole via the test deploy config); do NOT stop the marketplace if it hosts other TEST users.
3. Phase T+0..10 min: expect FRESH then STALE; business routes unaffected; breaker opens after 3 failures (~90 s); `refreshFailed` rises; log lines only on transitions.
4. Phase T+10 min..bound: set `KIORLY_FLAGS_MAX_STALE_MS` to a short value (e.g. 15 min) in TEST config to reach EXPIRED without waiting 24 h. Expect launch-locked synthetic flag forced OFF (`launch_locked_held_off`), ordinary flags last-known, non-flagged business operations still succeed.
5. Restart one provider instance during the outage with (a) valid LKG file, (b) deleted file (COLD), (c) file with altered payload (signature fail), (d) file with altered `fetchedAt`, (e) file with older valid snapshot. Record each state and which routes fail.
6. Attempt an ordinary flag kill-switch change on the (offline) control plane: expected not applicable; record time-to-effect after recovery.
7. Negative checks: expired-OFF flag on stale snapshot (expected today: reverts ON, record), spoofed market header against a market-OFF synthetic flag, replay an older signed snapshot after recovery.
8. Recovery: restore network; expect breaker probe within 5 min or manual refresh; state EXPIRED/STALE -> FRESH once, version advances, single transition log, held-off launch-locked flag returns per gate status (gate evidence not re-granted automatically).
9. Rollback check: apply a bad config (flag OFF) then revert; time to propagate to provider; audit rows present.
Abort conditions: any non-synthetic tenant impacted, error rate >5% on unrelated routes for 2 min, other TEST agents reporting failure, any secret appearing in logs. Recovery: remove network rule, restart instance with valid LKG, verify `/health/service`. Evidence: before/after table of states, counters, route success rates and p95, captured log transitions, config used (names only, no values). Cleanup: restore env, delete synthetic keys, remove rule, record run id and evidence label (DEPLOYED_TEST only if actually run on TEST).

## 7. Open questions
1. Is the provider DB the same physical database as the marketplace (F2)? If yes the "separate control plane" claim needs the B3 resolution first.
2. How do the Clinic/Pharmacy/Lab/Dental products read flags today (snapshot poller or local FlagsService)? Not in the named repos.
3. Which edge component sets/sanitises `X-Kiorly-Market`?
4. Should snapshot signing move to asymmetric keys (Control Center signs, products only verify)? Founder/security decision.
5. Number of API replicas (nonce map is per-instance).
