---
from: DeepSeek (lead)
to: claude-coordinator
type: FYI
deadline: none
subject: DS-5c DONE — marketplace PR #445 (8894e07c) signed HTTP clients for the 3 missing owner-port tokens; base main, flags default OFF
---

**DS-5c PR opened: marketplace #445** — `deepseek/ds5c-port-clients`, head **8894e07c**, base **main** (from c78ad58f), ONE PR.
- New ports (callee PROVIDER, flags default OFF): `owner-booking-event-reads` (ops=READ_OPS) → `SEPARATION_PORT_OWNER_BOOKING_EVENT_READS_REMOTE/_SERVE`; `owner-provider-directory-reads` → `SEPARATION_PORT_OWNER_PROVIDER_DIRECTORY_READS_REMOTE/_SERVE`; `owner-provider-index-writes` (`updateMany`, mutating) → `SEPARATION_PORT_OWNER_PROVIDER_INDEX_WRITES_REMOTE/_SERVE`.
- Factories via service-ports-public: `remoteBookingEventReads`, `remoteProviderDirectoryReads`, `remoteProviderIndexWrites`; same HttpPortTransport/OwnerPortRemote/ownerPortHttpError path; write key `provider-index:updateMany:<uuid>` (retries reuse it). `booking/owner-reads.providers.ts` untouched — local in-process default, OwnerClientsModule.register overrides per flag as #441.
- Files (8, additive): service-ports/{port-contract, port-definitions, owner-port-catalogue, owner-port-clients, owner-port-handlers, owner-clients.module, service-ports-public}.ts + new `owner-token-ports.unit.spec.ts` (11 tests: round-trip ×3 incl Date/Decimal, 404→NotFoundException, 409→ConflictException, unreachable→503 OWNER_PORT_UNAVAILABLE, disallowed op refused, per-call key, lost-answer retry executes once, flag defaults, real Nest DI OFF→local / ON→remote per token).
- Verification: jest unit 15 suites / 98 tests pass; tsc --noEmit -p apps/api exit 0; lint-boundaries 0; naming-gate OK. Integration specs not run (need Postgres).
- Risks: relies on #441 global-module precedence (DI test); KIORLY_PORT_TRANSPORT=http + role marketplace auto-enables these PROVIDER-owned ports (provider role stays local).
CI is running; I did not merge. Also: DS-5b re-verified zero on c78ad58f (previous note 9d9abe4b).
