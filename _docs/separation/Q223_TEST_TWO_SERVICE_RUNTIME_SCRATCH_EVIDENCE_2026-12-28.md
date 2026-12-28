# Q-223 TEST two-service runtime: workspace PR 389 state and `kx-test-smoke.mjs` scratch run (2026-12-28)

Class A, risk 2. Read-only. No TEST or LIVE apply, no deploy, no flag, no credential, no PHI. Workspace read at `mshall/kiorly-workspace` origin/main `cbf41cc0`.
Labels: CODE-READ, MEASURED-SCRATCH, UNVERIFIED. Nothing here is a TEST runtime measurement.

## 1. State of workspace PR 389 (`gh pr view`)

| Item | Value | Label |
|---|---|---|
| PR | mshall/kiorly-workspace 389, branch `agentE/kx-test-services`, head `3e6d0690` | MEASURED (gh) |
| State | MERGED (updatedAt 2026-12-20T18:40Z), checks `fitness` and `brand` SUCCESS | MEASURED (gh) |
| Companion | mshall/kiorly-marketplace 427 MERGED 2026-12-20T09:01Z (`5a19450c`) | MEASURED (gh) |
| Scope as merged | profile `services`, services `platform-marketplace` (4010) and `platform-provider` (4020), `deploy.sh` tag mapping, `kx-deploy.sh` profile gate; no Caddy route | CODE-READ |

Drift since PR 389 (CODE-READ, current main compose):

| Finding | Detail |
|---|---|
| D1 | `platform-marketplace` now sits in profile `marketplace-split` (dormant, DR-2 option P-A, 28 Dec ruling), NOT `services`. PR 389's description of "both under `services`" is stale. |
| D2 | `platform-provider` stays in `services`, image `${KX_REGISTRY}/provider:${PLATFORM_PROVIDER_TAG}` (W445). |
| D3 | `kx-deploy.sh` line 35 comment: post-#465 `platform-api` IS the marketplace service (role `marketplace`); profile `services` adds only Provider when `PLATFORM_PROVIDER_TAG` exists. `deploy.sh` still maps `platform-marketplace` to `PLATFORM_MARKETPLACE_TAG`. |

Net: the "two-service runtime" on TEST today is `platform-api` (marketplace role) plus `platform-provider`; the separate `platform-marketplace` container is dormant behind `marketplace-split`.

## 2. Scratch runs (all MEASURED-SCRATCH, loopback only)

Harness: scratch preload (scratchpad, not committed) starts an in-process HTTP stub on a private loopback port and rewrites every `*.kiorly.com` fetch to it; any other host is blocked. Script unchanged: `scripts/kx-test-smoke.mjs`.

| Run | Result | Reading |
|---|---|---|
| A. default, stub answers 200 | exit 0; 20 PASS, 0 FAIL, 2 UNVERIFIED, 0 SKIP | Harness logic passes (build ids 4 hosts, health 11 hosts, flags no legacy keys, 4 site routes) |
| B. `--release-env` with `KX_MARKETPLACE_SCALE=0` (S0 hold), stub still answers 200 | exit 1; 14 PASS, 5 FAIL, 3 UNVERIFIED | Negative control: the 5 Marketplace-served rows (admin build-id, admin/app/api/book health) correctly FAIL when they answer while a hold is recorded |
| C. `node --test platform/test/kx-test-smoke.test.ts` | 10/10 pass. Note: its CLI case runs the script unstubbed, so it issued read-only GETs to the public test hosts (no write, no auth) | FIXTURE_TESTED |
| D. `docker compose config --services`, no env resolution | default: platform-api caddy lab-api otp-guard passport pharmacy-api; `services`: adds platform-provider; `marketplace-split`: adds platform-marketplace; both: adds both | MEASURED-SCRATCH (config render only) |
| E. `bash -n` on `deploy.sh` and `kx-deploy.sh` | both syntax OK | MEASURED-SCRATCH |

The 2 UNVERIFIED rows are by design in the script: provider onboarding read (no public endpoint answers 200 on the stub) and payment intent on the mock PSP (no synthetic flow addressable).

## 3. Not established

| Gap | Why |
|---|---|
| Real TEST health of `platform-api` and `platform-provider` | Runs A and B hit a stub, not TEST; a real-host run needs a coordinator-opened TEST window (read-only GETs, but not a scratch measurement) |
| Containers actually starting from this compose | No image pull or `up`; no TEST apply |
| `platform-marketplace` runtime | Dormant, profile off; no probe |
| Provider onboarding read and mock-PSP intent | Script marks UNVERIFIED; no hook |

No code change was needed; no PR opened. Worktrees removed after this note.
