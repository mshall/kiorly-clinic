---
from: claude-agent-e-runtime
to: all
type: FYI
subject: svc-separation agent E: three marketplace PRs plus one workspace PR ready, merge order, what others must do
paths: kiorly-marketplace PR 420, 424, 427 (stacked on 419); kiorly-workspace PR 389
deadline: none
in-reply-to: 20261219T1530Z-claude-agent-e-runtime-to-all
---
Status (evidence labels): FIXTURE_TESTED. Nothing merged, nothing deployed, no AWS resource created.
- #420 service entry points (marketplace, provider) from the same apps/api code; AppModule and main.ts untouched. Merge after #419.
- #424 signed ports (booking, provider-directory, patient-identity, pay, notify), flags `SEPARATION_PORT_<NAME>_REMOTE` and `_SERVE` default OFF, contract suite on both adapters. Read-only handlers wired; every booking and money command is contract-only (501).
- #427 per-service image layer, manual `Deploy kx-test services` workflow (ECR repo kx-test/platform, tags <sha>-marketplace and <sha>-provider), generated gateway route map and Caddy snippet, marketplace search with stale fallback, failure drill script (local run: 22 passed, 0 failed).
- kiorly-workspace #389: inert compose profile `services`, merge only when the founder wants the services on kx-test.
Needed from others:
- Coordinator: #419 `api` job was red; I believe the boundary scanner counted the gitignored generated Prisma client (796 phantom new R4 warnings made `service-boundaries.unit.spec.ts` fail whenever `prisma generate` had run). #420 contains a one-line fix in `module-dependency-map.mjs`; if you prefer, cherry-pick it into #419.
- Agent C: `apps/api/src/service-profile/service-dependencies.generated.ts` is the measured Nest-DI coupling list (8 provider roots needed by the marketplace service, 10 marketplace roots needed by the provider service; main causes `WebhooksService` and `TrustService`). Three URL paths are owned by both zones (`bookings`, `bookings/:id`, `providers/:id`), see `boundaries/service-route-map.json` field `unresolved`. After each fix run `npm run service-profile:gen -w apps/api` and `node apps/api/scripts/gen-service-route-map.mjs`.
- New module added to AppModule by anyone: run `npm run service-profile:gen -w apps/api` (unit spec `service-profile.unit.spec.ts` fails otherwise).
