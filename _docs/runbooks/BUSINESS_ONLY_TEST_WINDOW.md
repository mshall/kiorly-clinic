# Business without Marketplace: TEST window runner (W264)

Labels: BUILT (runner), FIXTURE_TESTED (local private stack and self-tests). **Never executed against TEST.** No TEST contact is allowed before the coordinator grants a window (mailbox REQUEST, one window at a time). Synthetic data only, no secrets in output or evidence.

## What it proves, and what it does not
- Proves (when green on TEST): the Clinic API, Provider Services and the site edge keep serving the 20-step Business journey while the Marketplace containers are **held** (stopped by the existing hold workflow), and that a release and a rollback of one product succeed in that state.
- Does not prove: a deployment **without** Marketplace configuration (the TEST Clinic manifest still carries Marketplace env keys, see section 5), database independence (one physical database), or S11 (needs a flag and a credential).
- Non-green steps are never turned green: `NOT_EXERCISED`, `BLOCKED`, `GATED`, `PARTIAL` are listed in the evidence verdict (`PASS_WITH_NON_GREEN_STEPS`).

## 1. Files
| File | Role |
|---|---|
| `scripts/business-only/journey/test-window.sh` | entry point: `plan` (default dry-run), `preflight`, `run`, `rollback`, `restore`, `cleanup` |
| `scripts/business-only/journey/aws-test-journey.sh` | edge-side steps S0, S10, S11, S19, S20 (selected with `BO_STEPS`); marker kind `deploy-slot` or `none` only |
| `scripts/business-only/journey/remote-journey.mjs` | Clinic API steps S01-S09 and S12-S18 through public routes with the seeded owner login; `snapshot` and `verify:<label>` around the upgrade |
| `scripts/business-only/journey/evidence.mjs` | evidence collector: one timestamped JSON plus TSV per run, status per step and method, redacted route, HTTP status and ms per call; never a body, header, token, password, e-mail or number |
| `scripts/business-only/journey/local-window.mjs` | the same runner against a private Postgres, a local Clinic API and a 127.0.0.1 stand-in for provider and edge |
| tests | `evidence.test.mjs`, `test-window.test.sh`, `aws-test-journey.test.sh` (run in the existing Business-only journey workflow) |

## 2. Preconditions (checked by `preflight`, read-only)
Services up: Clinic API, Passport, Identity, Provider Services, provider-sites and the edge, one Postgres. The Marketplace (`platform-api`, `platform-jobs`) is **held**, not merely stopped.

How the Marketplace is held and restored (existing workflows only, run by the operator inside the granted window; the script never edits the host and never takes the S3 deploy lock):
1. Hold: `gh workflow run kx-test-marketplace-hold.yml --repo mshall/kiorly-workspace -f action=hold` (S3 deploy lock and SSM release, the same path as every release). Fetch the applied `release.env` of the host to `BO_RELEASE_ENV_FILE`; it must contain `KX_MARKETPLACE_SCALE=0`.
2. **Then** open the marker with `scripts/failure-isolation/fi-window.sh open --kind deploy-slot --run-id R --lock-file M`. The marker kind must be `deploy-slot` or `none`: an `s3-lock` marker holds the deploy lock for the whole window and would block the hold, the release and the unhold (the pre-W264 journey script demanded `s3-lock`; fixed here). Hold first, then the marker.
3. Restore: `gh workflow run kx-test-marketplace-hold.yml --repo mshall/kiorly-workspace -f action=unhold`, then `test-window.sh restore` (Marketplace readiness 200 and the hold key gone).

Inputs (environment only; never committed, never printed): `BO_APPROVAL_FILE` (mailbox file with `approved-by: coordinator`), `FI_ENV_LABEL=TEST`, `FI_ACK_TEST_ONLY=yes`, `BO_CLINIC_API_URL`, `BO_PROVIDER_BASE_URL`, `BO_EDGE_BASE_URL`, `BO_MARKETPLACE_HOSTS`, `BO_RELEASE_ENV_FILE`, `BO_OWNER_EMAIL` plus `BO_OWNER_PASSWORD` or `BO_OWNER_PASSWORD_FILE` (the synthetic tenant from the existing seed path: db-seed Lambda payload `{"kxE2eOrg":"ensure"}`), `BO_SITE_HOST` (`bo-synth-*`), `BO_SITE_ID`, `BO_PROVIDER_TOKEN`, `BO_RELEASE_CMD` and `BO_ROLLBACK_CMD` (the existing Deploy workflow of ONE product, blocking until done), `BO_READY_URL`, `BO_CLEANUP_CMD` (the Lambda payload `{"kxE2eOrg":"retire"}`), optional S11 inputs, `BO_MARKETPLACE_READY_URL` for `restore`.

## 3. Order, duration, evidence
`run`: S0 hold check (a Marketplace host that answers 2xx/3xx/4xx, or a 5xx without the recorded hold, stops everything with exit 3 before any step) -> S01-S09 -> S10/S11 -> S12-S18 -> snapshot -> S19 release -> verify (ready, owner signs in, counts identical) -> S20 rollback -> verify -> evidence finalized. The rollback is attempted whenever a release was attempted, whatever the release or its verification said. A site published by the run is unpublished again on exit.
Duration: estimate 35-60 minutes including hold, release and rollback (UNVERIFIED on TEST); the Clinic phases took about 25 seconds locally.
Evidence: `${FI_EVIDENCE_DIR:-$HOME/kiorly-fi-evidence}/<run id>/evidence-<run>-<UTC>.json` (+ `.tsv`), outside the repo. It is metadata only; findings that name weaknesses go to the private findings folder.

## 4. Rollback, abort and clean-up
- Abort at any point: `test-window.sh rollback` (operator rollback command and readiness), then the `unhold` workflow, then `restore`, then `cleanup`.
- `cleanup`: `BO_CLEANUP_CMD` retires the synthetic organisation through the existing seed path (listings paused, users deactivated; rows stay by design) and confirms the synthetic site host answers 404; the local journey state file is removed.
- Safe to repeat: every phase can be run again; the seed path is idempotent.

## 5. Dependencies the journey still has (file evidence, 24 Dec 2026)
| # | Item | Evidence | Blocks |
|---|---|---|---|
| 1 | F-01 partner registry on a Marketplace-owned table (W260 owns the fix) | provider-services `apps/api/src/partner-onboarding/partner-onboarding.service.ts` imports `PartnerRegistry` from `@kiorly/platform/partners/partners-public` | the independence **claim**, not the window |
| 2 | backend-components PR 120 (F-04 profile-scoped secrets) is **merged** (`5f3688a8`) but **not adopted**: provider-services `libs.lock.json` pins `platform` at `3daa3ac6` (0.2.0); Clinic does not consume it | provider-services `libs.lock.json`; Clinic has no `KIORLY_DEPLOYMENT_PROFILE` reader outside the profile test | Business-only secrets without Marketplace values (claim), not the window |
| 3 | The TEST Clinic manifest is not the Business-only profile: `infra/config/kx-test.json` carries `KIORLY_API_BASE_URL` and `KIORLY_OUTBOX_WEBHOOK_URL` (Marketplace); `kx-test.business-only.json` exists but was never applied | Clinic `infra/config/kx-test.json` vs `infra/config/kx-test.business-only.json` | the claim "deployed without Marketplace configuration"; the window proves "held" only |
| 4 | The kx-test host compose has **no Clinic API service** (platform-api, platform-jobs, platform-provider, passport, pharmacy, lab, radiology, dental, caddy, postgres); Clinic deploys are CDK/App Runner workflows (`deploy-aws.yml`, manual) and the Clinic repo has no `Deploy to kx-test` workflow | workspace `infra/tofu/deploy/compose/docker-compose.yml`; Clinic `.github/workflows/` | **S19/S20**: which product and workflow `BO_RELEASE_CMD` releases is a coordinator decision (UNVERIFIED: the Clinic TEST API origin and its release path) |
| 5 | **W287: opt-in added (BUILT, FIXTURE_TESTED; Lambda not yet deployed to TEST, UNVERIFIED there).** Invoke the db-seed Lambda with `{"kxE2eOrg":"ensure","kxE2eBusinessOnly":true}`: no `MarketplaceListing` row, appointment types not marketplace-bookable; the default payload is unchanged. Until the Lambda carries the flag, the old payload still works (listing inert while held). Seed path `kx-e2e-org ensure` (original behaviour) seeds a LIVE `MarketplaceListing` and `marketplaceBookable` types (Marketplace-coupled data), an unpriced subscription (S16 `PARTIAL`: seat preview cannot be priced) and a clinician nobody can sign in as (S04 `NOT_EXERCISED`); an additive `businessOnly` option needs a Lambda payload change, which is a deploy | `apps/api/prisma/kx-e2e-org.seed.ts` | S04, S16 quality; listing rows are inert while held |
| 6 | S10 needs a synthetic provider site that the edge serves: no provider-site host on TEST (W235, G15 row of the separation status; DNS and ingress are a founder gate); the API prefix on TEST is UNVERIFIED | `SEPARATION_CLOSURE_STATUS_2026-12-25.md` G15 row; `aws-test-journey.sh` header | S10 (will report FAIL or BLOCKED, never green, until the host exists) |
| 7 | S11 needs W154 merged and deployed, the founder flag `clinic.direct_site_api_v1` and a DIRECT_SITE credential | `aws-test-journey.sh` precondition 7 | S11 is `BLOCKED` by design |
| 8 | R3: nobody migrates the Provider schema on TEST while the Marketplace (which migrates on boot) is held; provider-services #113 added a guarded additive step (dry-run default). Release a Provider build with **no** new migration during the window | `infra/tofu/docs/MARKETPLACE_HOLD_S0.md` section R3 (workspace) | a release that carries a migration |
| 9 | Provider `Deploy to kx-test` failed on `2d6cb081` at the re-release-only step (pinned image expired; ECR retention D-T, W210 owns the fresh image) | `SEPARATION_CLOSURE_STATUS_2026-12-25.md` Q1 | a Provider release as S19 |
| 10 | The outbox state (FAILED/DEAD counts) is not observable through the API, so on TEST the journey asserts behaviour (bookings succeed while held), not the outbox; locally the egress and log checks run | `local-window.mjs` EGRESS and EPILOGUE steps | outbox-level proof on TEST (UNVERIFIED) |
| 11 | provider-services #76 (independence harness IND-01..20) is a draft skeleton, separate from this journey | provider-services PR 76 | not a dependency of the window |
