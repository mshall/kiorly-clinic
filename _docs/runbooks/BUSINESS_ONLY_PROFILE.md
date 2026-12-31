# Business-only deployment profile (W163, founder directive V20.2 section 09)

Kiorly for Business must deploy and run with NO Marketplace runtime component. This page is the operating profile. Labels: BUILT, FIXTURE_TESTED only; nothing here is deployed.

## What exists (reused, not duplicated)
| Mechanism | File | Role |
|---|---|---|
| Profile definition | `infra/business-only/profile.json` | minimum services, peers, databases, and the forbidden Marketplace markers (service ids, hosts, databases, roles, queues, env keys, packages, images) |
| Env profile file | `infra/business-only/env.business-only.example` | Clinic API environment: `KIORLY_DEPLOYMENT_PROFILE=business-only`, every Marketplace variable absent. Sets no Postgres password: the three role variables are compose-interpolation inputs supplied from the invoking shell or a git-ignored `.env`, never from this `env_file` |
| Compose profile | `infra/business-only/docker-compose.business-only.yml` | the minimum services on an `internal` network; no Marketplace image, alias, database. One Postgres password per role: `BUSINESS_PG_PASSWORD` is the postgres superuser bootstrap only, `CLINIC_APP_PG_PASSWORD` is the `clinic_app` role password and `PROVIDER_APP_PG_PASSWORD` is the `provider_app` role password. All three are read from the invoking shell or a git-ignored `.env`; values must be URL-safe because they are interpolated into `DATABASE_URL` unencoded (use URL-safe characters or percent-encode; compose does not encode). The TEST host compose is in `mshall/kiorly-workspace` (AH-C2 S2) and must reproduce this service set |
| Deploy manifest | `infra/config/kx-test.business-only.json` | selected with the EXISTING switch `KIORLY_ENV_CONFIG=kx-test.business-only.json` (`infra/src/env-wiring.ts`); the default `kx-test.json` is unchanged |
| Static gate | `scripts/business-only/profile-check.mjs`, run by `apps/api/src/platform/business-only-profile-check.node.test.ts` in the existing `test:unit` CI | fails on any Marketplace host, database, role, queue, service id, alias, image, package or env key, and on `shared-db-password` (one Postgres password variable, or literal, shared across the superuser and an app role, or across app roles/services/files; sees braced, unbraced and nested spellings, query-parameter passwords and other `*PASSWORD` keys); negative fixtures `scripts/business-only/fixtures/negative/marketplace-leak` and `scripts/business-only/fixtures/negative/shared-db-password` and 19 mutations must fail |
| Profile-scoped secrets (F-04) | backend-components PR 120 | a Business-only profile does not require secrets of capabilities it does not enable; default profile unchanged; needs DeepSeek review |

## Minimum services
Clinic API and web, Passport, Identity (patient identity), Pay (owned by provider-services, ADR-215 proposed), Provider Services, Provider Sites, edge proxy, one Postgres (databases `kiorly_clinic`, `kiorly_passport`, `kiorly_provider`, `kiorly_platform`).

## Run the static check
`node scripts/business-only/profile-check.mjs` (exit 0), `node scripts/business-only/profile-check.mjs --root scripts/business-only/fixtures/negative/marketplace-leak` (exit 1), `node scripts/business-only/profile-check.mjs --root scripts/business-only/fixtures/negative/shared-db-password` (exit 1) and `node --test scripts/business-only/per-role-db-passwords.test.mjs` (C2 F1/F2 suite).

## Password-sharing gate coverage (C2 F1/F2)
`shared-db-password` scans compose `environment` only. Covered: `POSTGRES(QL)_PASSWORD`; `user:password@` URLs spelled `${VAR:?...}`, `$VAR`, `${VAR:-${OTHER}}` or `${VAR:-$OTHER}`; query-parameter passwords (`password`, `pgpassword`, `pass`); `PGPASSWORD` and other `*PASSWORD`/`*PASSWD` keys (on the postgres service they are superuser-side, so a postgres `PGPASSWORD` using the superuser variable is not a false positive); literal reuse (compared by SHA-256, never echoed); and reuse across multiple compose files in the profile. Not covered: password literals inside default values (`${VAR:-literal}`), env files (the Clinic env example sets no Postgres password), `command`/`entrypoint` arguments, and non-compose delivery (host env rendering / secret store). Static only: no Docker run; role provisioning and value creation/rotation remain a coordinator/founder window action.

## Limits (UNVERIFIED)
The workspace TEST compose profile, the provider-services and Passport images and the Marketplace-stopped TEST run are other repos or AWS TEST and are not done here. No deploy, no flag change.
