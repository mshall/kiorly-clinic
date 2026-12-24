# Business-only deployment profile (W163, founder directive V20.2 section 09)

Kiorly for Business must deploy and run with NO Marketplace runtime component. This page is the operating profile. Labels: BUILT, FIXTURE_TESTED only; nothing here is deployed.

## What exists (reused, not duplicated)
| Mechanism | File | Role |
|---|---|---|
| Profile definition | `infra/business-only/profile.json` | minimum services, peers, databases, and the forbidden Marketplace markers (service ids, hosts, databases, roles, queues, env keys, packages, images) |
| Env profile file | `infra/business-only/env.business-only.example` | Clinic API environment: `KIORLY_DEPLOYMENT_PROFILE=business-only`, every Marketplace variable absent |
| Compose profile | `infra/business-only/docker-compose.business-only.yml` | the minimum services on an `internal` network; no Marketplace image, alias, database. The TEST host compose is in `mshall/kiorly-workspace` (AH-C2 S2) and must reproduce this service set |
| Deploy manifest | `infra/config/kx-test.business-only.json` | selected with the EXISTING switch `KIORLY_ENV_CONFIG=kx-test.business-only.json` (`infra/src/env-wiring.ts`); the default `kx-test.json` is unchanged |
| Static gate | `scripts/business-only/profile-check.mjs`, run by `apps/api/src/platform/business-only-profile-check.node.test.ts` in the existing `test:unit` CI | fails on any Marketplace host, database, role, queue, service id, alias, image, package or env key; negative fixture `scripts/business-only/fixtures/negative/marketplace-leak` and 15 mutations must fail |
| Profile-scoped secrets (F-04) | backend-components PR 120 | a Business-only profile does not require secrets of capabilities it does not enable; default profile unchanged; needs DeepSeek review |

## Minimum services
Clinic API and web, Passport, Identity (patient identity), Pay (owned by provider-services, ADR-215 proposed), Provider Services, Provider Sites, edge proxy, one Postgres (databases `kiorly_clinic`, `kiorly_passport`, `kiorly_provider`, `kiorly_platform`).

## Run the static check
`node scripts/business-only/profile-check.mjs` (exit 0) and `node scripts/business-only/profile-check.mjs --root scripts/business-only/fixtures/negative/marketplace-leak` (exit 1).

## Limits (UNVERIFIED)
The workspace TEST compose profile, the provider-services and Passport images and the Marketplace-stopped TEST run are other repos or AWS TEST and are not done here. No deploy, no flag change.
