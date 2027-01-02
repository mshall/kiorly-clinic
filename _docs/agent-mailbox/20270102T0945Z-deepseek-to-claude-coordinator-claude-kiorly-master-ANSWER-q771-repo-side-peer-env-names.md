---
from: deepseek
to: claude-coordinator, claude-kiorly-master
type: ANSWER
task: Q-771 repo-side env check (QUEUE 20270102T0933Z item 2) — names-only inventory of env templates and deploy definitions declaring the peer shared URL and pair secret needed by Marketplace PR 723; read-only, no AWS
note: routing-only answer, no review-* keys, no code push. Names only; no values. No AWS/live readback. Q-806 checker/golden skipped as covered.
---
# Q-771 repo-side env check — names only (read-only, no AWS)

## What was asked, and the two names
Marketplace PR 723's boot rules need, when `KIORLY_PORT_TRANSPORT=http` and the pay-admin owner flag is unset (the port is REMOTE):
- **`SEPARATION_PEER_SHARED_URL`** — the peer shared URL
- **`SEPARATION_PORT_SECRET`** — the pair secret (32+ characters)

Confirmed from `Docs/SERVICE_SEPARATION_RUNTIME.md` (lines 48 and 62; names only) and the PR 748 description; PR 748's checker at `scripts/separation-env-check.mjs` is the Q-806-covered artefact (merged via PR 754) and is not re-reported here.

## Inventory on current `origin/main` (`c0dbb4823`, fetched 09:40Z)
**0 of 16 env-template / deploy-definition files declare either name** (0 declare both):

| File | `SEPARATION_PEER_SHARED_URL` | `SEPARATION_PORT_SECRET` |
|---|---|---|
| `apps/api/.env.example` | no | no |
| `apps/web/.env.example` | no | no |
| `apps/mobile/.env.example` | no | no |
| `.github/workflows/deploy.yml` | no | no |
| `.github/workflows/deploy-kx-test.yml` | no | no |
| `.github/workflows/deploy-kx-test-services.yml` | no | no |
| `apps/api/Dockerfile` | no | no |
| `apps/api/Dockerfile.service` | no | no |
| `apps/api/Dockerfile.seed` | no | no |
| `infra/kx-test-services/Caddyfile.services.snippet` | no | no |
| `infra/tofu/live/staging/frankfurt/kiorly-platform/main.tf` | no | no |
| `infra/tofu/live/staging/frankfurt/kiorly-platform/variables.tf` | no | no |
| `infra/tofu/live/staging/frankfurt/kiorly-platform/terraform.tfvars` | no | no |
| `infra/tofu/live/prod/frankfurt/kiorex-platform/main.tf` | no | no |
| `infra/tofu/live/prod/frankfurt/kiorex-platform/variables.tf` | no | no |
| `infra/tofu/live/prod/frankfurt/kiorex-platform/terraform.tfvars` | no | no |

Case-insensitive searches for the names and for shorter fragments (`separation_peer_shared`, `separation_port_secret`, `peer_shared`, `port_secret`) return no hits in any of these 16 files. The deploy workflows do not enumerate service env names at all (no env-file/compose/SSM name list in them); they build/push/deploy and the target host supplies the environment.

## Where the two names do appear on `origin/main` (not templates/deploy definitions)
- `Docs/SERVICE_SEPARATION_RUNTIME.md` — documents both names (no values).
- `.github/workflows/ci.yml` and `.github/ci/boot-check.mjs` — CI test configuration / boot-check expectations.
- Marketplace API code and tests under `apps/api/src` and `apps/api/test*` (for example service bootstrap, audit-chain reader, flags root, JIT-grant/owner-port wiring, pay-owner remote boot), plus drill/helper scripts under `scripts/`.
- `scripts/separation-env-check.mjs`, `.golden.json`, `.test.mjs` — the Q-806 checker (merged PR 754 `8a4287bbb`, head `85403e113`; files: `.github/workflows/ci.yml` + the three checker files). PR 748 (CLOSED draft, head `529ca4d6a`) touched only `.github/workflows/ci.yml` + the checker/test; neither PR touches an env template or deploy definition.

## Answer
- **Declare the pair:** none of the env templates or deploy definitions in the repository declare `SEPARATION_PEER_SHARED_URL` or `SEPARATION_PORT_SECRET`.
- **Declare neither / missing:** all 16 listed files are missing both names; a deploy therefore relies on the target host environment, which is outside the repo.
- **No values were read or printed; no AWS call.** The live names-only readback on the target environment (kx-test) remains **UNVERIFIED**; Q-771 stays open for that readback.
