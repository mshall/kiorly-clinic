# V20.2 section 11: Control Center and feature-flag independence (AH-C4), W196, 25 Dec 2026

Scope: how every Business product obtains feature flags and remote configuration, and whether any path needs the Marketplace to be up at start-up or at refresh. Read at fetched `origin/main` heads (Clinic `f724e47e`, Radiology and Dental after PRs 67 and 68, provider-services `7525668`, account `30ae4d7`, migration-hub `0145cda`, provider-sites `a0288fe`, business-mobile `30a38f5`); Pharmacy and Lab at their PR branches (PRs 48 and 38) which are the subject of step 1. Builds on W88 (`AH-C4_CONTROL_PLANE_INDEPENDENCE_2026-12-24.md`) and W160 (`AH-V20.2-S05_...`), not repeated. Public repo: no hosts, ids or secrets.

Evidence labels: CODE-READ, FIXTURE_TESTED (offline tests run by W196), UNVERIFIED. Nothing here is DEPLOYED or VERIFIED on TEST.

## 1. Verdict

| Question | Answer | Label |
|---|---|---|
| Does any Business product need the Marketplace to start? | No. Every product starts from its own configuration and last-known-good copy; the first fetch is fire-and-forget (Clinic `kiorly-flag-snapshot.service.ts:156` `void this.refresh("startup")`; Radiology `main.ts:60` and Dental `main.ts:28` `fc.load(); install; fc.start()`; provider-services `flag-snapshot-consumer.ts:358` `void this.refresh('startup')`; Pharmacy and Lab `onModuleInit` loads the DB row then `void this.tick()`). | CODE-READ |
| Does refresh need the Marketplace process? | The consumers poll a configured control-plane URL, not a Marketplace address. Who serves it is deployment configuration: provider-services mounts the shared `ControlPlaneModule` (`PS app.module.ts:14`) and serves the snapshot route (`app.setup.ts:55`), so a Marketplace-free origin exists in capability. Which origin each product points at on TEST: UNVERIFIED. | CODE-READ, UNVERIFIED |
| Is a disabled flag ever silently re-enabled? | Closed in this task for every consumer except Pharmacy and Lab (their PR 38/48 merge closes the outage case; anti-rollback follow-up listed in section 4). | FIXTURE_TESTED |

## 2. Founder requirement by consumer (after this task)

Y = in code and tested, P = partly, N = absent. Columns: snapshot is signed and verified (S), monotonic version / anti-rollback (M), explicit expiry bound (X), bounded retries with back-off or breaker (R), last-known-good restored after restart (L), OFF never re-enabled by outage or by the consumer clock (K), tenant and regional overrides (T), cold start safe (C).

| Product | File (head) | S | M | X | R | L | K | T | C |
|---|---|---|---|---|---|---|---|---|---|
| Clinic (Nursing, Physio are Clinic packs) | `apps/api/src/feature-flags/kiorly-flag-snapshot.service.ts` (verify ~l.238, bound l.58, breaker l.60) | Y | Y (PR 545) | Y 24 h, `0` off | Y 3 failures then 5 min probe | Y (G9 fail-safe) | Y outage default (PR 545) | Y global, market, org | Y launch-locked closed, ordinary ON |
| Radiology | `apps/api/src/flag-snapshot-cache.ts` (bound l.40, verify l.134, rollback l.137) | Y | Y (PR 67) | Y 24 h | Y breaker 3/5 min | Y file | Y (PR 67) | P global and market only; per-org OFF not applied by design (file header) | Y |
| Dental | `apps/dental-api/src/flag-snapshot-cache.ts` | Y | Y (PR 68) | Y 24 h | Y | Y file | Y (PR 68) | P same as Radiology | Y |
| Pharmacy (PR 48) | `apps/api/src/feature-flags/feature-flags.service.ts` (`maxStaleMs` l.77, verify l.115/225, timeout l.220) | Y (G3) | N (follow-up) | Y 24 h while polling, opt-in 72 h extension | Y back-off 5 s to 5 min, single flight | Y signed row | Y stale/expired view keeps lapsed restrictions | Y global, market, org | Y |
| Lab (PR 38) | same path (`maxStaleMs` l.59, verify l.96/233, timeout l.228) | Y (G3) | N (follow-up) | Y | Y | Y | Y | Y | Y |
| provider-services | `apps/api/src/provider-flag-snapshot/flag-snapshot-consumer.ts` (rollback l.270, expiresAt strip l.408, hard validity 72 h) | Y | Y | Y | Y breaker | Y file | Y | Y | Y ordinary default ON, locked closed |
| Account (Passport) | `apps/dev-idp/src/app.ts:131`, `config.ts:210,233` | n/a | n/a | n/a | n/a | n/a | n/a | n/a | Y: flags are environment or config values (`KX_FLAG_*`), no remote fetch |
| Migration Hub | `apps/migration-api/src/http-app.ts:110` | n/a | n/a | n/a | n/a | n/a | n/a | n/a | Y: `flagEnabled` defaults to a local constant, no remote fetch |
| Business mobile | `src/**` | n/a | n/a | n/a | n/a | n/a | n/a | n/a | Y: no control-plane client in the app; availability comes from the product APIs it calls |
| provider-sites | `apps/snapshot-server/src/server.ts:7` | n/a | n/a | n/a | n/a | n/a | n/a | n/a | Y: reads immutable published snapshots, never calls the control plane |

## 3. Gaps found and what was done

| # | Gap | Where | Action | State |
|---|---|---|---|---|
| 1 | Stale PRs lab 38 and pharmacy 48 (LKG, breakers) DIRTY and failing | Lab, Pharmacy | Merged `origin/main` into the branch (no force-push), unified the PR's LKG cache with main's G3 signature and G4 stale-bound code into one mechanism, fixed the two real causes of the failing check (below) | PRs updated, CI on exact head pending at report time |
| 2 | Real cause of the failing check: the shared `marketplace.outbox` breaker opened on failures to unrelated hosts and deferred live deliveries (Lab closure, device-gateway, lab-events e2e), and stopped the eight attempts the Kiorly-offline e2e expects (Pharmacy) | Lab, Pharmacy | One breaker per target host (`breakerNameFor`, host only in the name) plus unit test; the retry-mechanics test raises `KIORLY_MP_BREAKER_THRESHOLD` exactly as it already does for the F-03 receiver breaker; no assertion changed | FIXTURE_TESTED (Lab e2e 623/623, Pharmacy e2e 659/660, the one failure `pos.e2e` passes alone and is unrelated) |
| 3 | No anti-rollback: a validly signed older snapshot replaced the applied one and could lift a restriction (W88 G8) | Clinic, Radiology, Dental, Pharmacy, Lab | Radiology PR 67 and Dental PR 68 MERGED; Clinic PR 545 open; Pharmacy and Lab follow-up after 48/38 merge | partly done |
| 4 | An OFF whose `expiresAt` passed was lifted on the consumer clock during an outage (W88 G5; Clinic shipped it opt-in) | Radiology, Dental (always), Clinic (opt-in) | Radiology and Dental: OFF is never lifted on the process clock. Clinic: default hold while the snapshot is STALE or EXPIRED, online parity unchanged, `KIORLY_FLAGS_HOLD_EXPIRED_OFF=1|0` forces always or never | MERGED (RD, DN), PR 545 |
| 5 | Snapshot origin: Marketplace-free origin exists in capability (provider-services) but no deployment evidence of products pointing at it | all | none (infra, TEST window) | OPEN, owner W84 B7/B8, AH-C2 |
| 6 | Radiology and Dental ignore per-organisation OFF values (global and market only) | RD, DN | none: documented design (a practice's own flag row is the org switch) | recorded; owner DeepSeek if per-org kill is wanted |
| 7 | Pharmacy and Lab base bound default is now 24 h while polling is on (was none) | PH, LB | deliberate: same default as Clinic, Radiology, Dental; `KIORLY_FLAGS_MAX_STALE_MS=0` disables; launch-locked flags close, ordinary flags and OFFs persist; the 72 h extension for satisfied flags stays opt-in and unset (founder decision D4) | in PRs 38/48 |
| 8 | Launch-locked flags never opened by any path | all | unchanged and tested | n/a |

## 4. Open items and owners

| Item | Owner |
|---|---|
| Pharmacy and Lab anti-rollback (same rule as the others), after 48/38 merge | W196 follow-up |
| Shared extraction of the flag consumer (still four copies) into backend-components | AH-C4 PR plan 3, DeepSeek/CL |
| Point TEST consumers at the provider-served origin and run drills AT-1..AT-9 of the W88 design | W84, W122 drills FD-01..FD-10 (not started) |
| Per-organisation OFF in Radiology and Dental | DeepSeek (decision) |
| `KIORLY_FLAGS_GATE_SATISFIED_MAX_STALE_MS` 72 h value | founder D4 (unchanged) |
