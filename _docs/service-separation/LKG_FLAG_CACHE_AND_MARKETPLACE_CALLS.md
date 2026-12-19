# Kiorly Clinic (+ Nurse): last-known-good flag cache and marketplace runtime calls

Stage 1 of the marketplace / provider-services separation (design: marketplace `Docs/SERVICE_SEPARATION_DESIGN.md`, section 8 "control plane down"). Evidence labels: BUILT, FIXTURE_TESTED. Nothing here is DEPLOYED_TEST or VERIFIED_TEST yet.

## Flag cache (Clinic already had the snapshot client; this adds the missing guarantees)
Existing: signed snapshot poll (ETag, 30 s), last good copy persisted in `KiorexFlagSnapshot`, reloaded on start, stale alert, `UNMANAGED_DEFAULT_ON` for a deployment with no control plane (unchanged).

Added:
- Cache states (`snapshotMeta().cacheState`): UNMANAGED, COLD, FRESH, STALE, EXPIRED.
- Bounded staleness: `KIORLY_FLAGS_MAX_STALE_MS` (default 24 h, `0` = unbounded). Beyond it launch-locked flags evaluate OFF; ordinary flags keep their last values.
- Managed means `KIORLY_CONTROL_PLANE_URL` (or `KIORLY_FLAGS_URL`) is set or a snapshot exists. A managed deployment that starts with no snapshot and no cache is COLD: launch-locked flags stay OFF. The `UNMANAGED_DEFAULT_ON` unlock now applies only to an unmanaged deployment (it was previously also applied to a managed cold start, which failed open; the allow-list itself is unchanged and not widened). Launch-locked specialty templates follow the same rule.
- A persisted copy that fails signature verification is ignored (COLD).
- Poll circuit breaker: after 3 consecutive failures the poll probes every 5 minutes instead of every 30 s; a webhook or manual refresh still goes through.
- Metrics and logs without PHI: `meta()` carries counts, ages, version and state (`refreshOk`, `refreshFailed`, `consecutiveFailures`, `servedStaleReads`, `breakerOpen`, `launchLockedHeldOff`); state changes are logged once per transition.
- Tests: `apps/api/src/feature-flags/ff-lkg-cache.node.test.ts` (control-plane-down drill, cold start, expiry, recovery, tampered cache, breaker).

## Runtime calls from Clinic to the marketplace API
| Call | Where | Timeout | Class | Protection |
|---|---|---|---|---|
| Flag snapshot GET `/api/v1/control/v1/flags/snapshot` (30 s poll) | `feature-flags/kiorly-flag-snapshot.service.ts` | 8 s | ESSENTIAL (config), served from cache | LKG cache, bounded staleness, poll breaker |
| Lab order POST (telemedicine, `signedPost`) | same service | 8 s | ESSENTIAL for that action | fails visibly to the caller |
| Outbox webhook POST (`KIORLY_OUTBOX_WEBHOOK_URL`) | `messaging/outbox-delivery.service.ts` | 15 s | ESSENTIAL, asynchronous | durable outbox with retry and dead letter |
| Connection intake POST `/partners/v1/connection-requests` | `marketplace/kiorly-connect.service.ts` | 8 s | ESSENTIAL for onboarding (user initiated) | explicit error to the user |
| Passport redeem / poll / verify (`/partner/passport/*`) | `patient-onboarding/kiorly-passport.client.ts` | 8 s | ESSENTIAL for that patient flow | fail closed, 503 |
| Family grant verify POST `/vertical/grants/verify` | `nurse/vertical-v1.service.ts` | 5 s | ESSENTIAL (access control) | fail closed |
| Connection status GET | `kiorly-connect.service.ts` `pullStatus` | 4 s | NON-ESSENTIAL | breaker `CONNECT_STATUS` |
| Lead POST and funnel POST (`/partners/v1/leads`, `/funnel`) | `marketplace/kiorly-front-door.service.ts` | 8 s / 4 s | NON-ESSENTIAL | breaker `FRONT_DOOR` |
| Attribution evidence GET `/growth/v1/evidence/:ref` | `kiorly/attribution-evidence.service.ts` | 5 s | NON-ESSENTIAL (fails to "not provider-led") | breaker `EVIDENCE` |
| Settlement statement GET | `kiorly/commission-collections.service.ts` | 8 s | NON-ESSENTIAL (view) | breaker `STATEMENT` |
| Acquisition revoke POST | `patients/acquisition-invite.service.ts` | 4 s (had none) | NON-ESSENTIAL, best effort | breaker `ACQUISITION_REVOKE` |

Breaker (`marketplace/marketplace-circuit.ts`): per port, opens after 5 consecutive failures (network error, timeout, HTTP 5xx; a 4xx counts as success), fails fast for 30 s, then one probe. `KIORLY_MARKETPLACE_BREAKER_THRESHOLD` and `KIORLY_MARKETPLACE_BREAKER_COOLDOWN_MS` tune it. Tests: `marketplace/marketplace-circuit.node.test.ts`.

Calls to other services (not the marketplace): Passport/OIDC JWKS and identity registry, Kiorly Pay, Messaging Hub, Kiorly Pro calendar, AI provider, on-call webhook.

Inbound from the marketplace (marketplace-side failure mode): `/marketplace/v1` holds and bookings, `/vertical/v1` reads, the `flag.changed` webhook, connection decisions.

## Open items (UNVERIFIED)
- Not run against the live marketplace or kx-test; the drill is offline (stubbed fetch and database).
- Production-like drill (stop the marketplace on kx-test and run the smoke journeys) is stage 6, not done.
- The pre-existing unit test `CL-02 Rx safety: free-text unresolved items are flagged unavailable in checkRx` fails on `main` without this change.
