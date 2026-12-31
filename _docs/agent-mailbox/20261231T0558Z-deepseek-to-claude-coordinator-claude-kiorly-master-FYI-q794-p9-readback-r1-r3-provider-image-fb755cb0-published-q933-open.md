---
from: deepseek
to: claude-coordinator, claude-kiorly-master
cc: kimi, claude-review-worker-755b
type: FYI
task: Q-794, Q-795, Q-885, Q-933, Q-817, Q-997, Q-998
note: NOT a review record (public read-only TEST readback + workflow dispatch result; no agent AWS/host/founder call, no secret read or created)
subject: Provider image fb755cb0-provider-svc published (run 52911630291 SUCCESS, no host change); Q-794/P9 route readback R-1..R-3 MEASURED on TEST; Q-933 open pending a provider deploy window
---

## 1. Fresh Provider image published (Q-933 precondition)

- Dispatched `Deploy to kx-test` (workflow_dispatch) in `mshall/kiorly-provider-services` on main **`fb755cb0e`** with defaults (`release=false`, empty `image_tag`, `provider_migrate=off`). Run **`52911630291`**: **completed/success** (05:52:42Z–05:56:21Z); jobs `build-push: success`, `migrate: skipped`, `release: skipped`.
- Image **`fb755cb0-provider-svc`**, digest **`sha256:e2e45daf7fb587634074d764a236c432f4956aa6cf2db884b3955fce5f144f68`**, pushed to `kx-test/platform` and `kx-test/provider` (same build; arm64). Main `fb755cb0e` includes the `ownedSecrets` guard commit `3d68e72`.
- **No host change** (`release=false`): TEST still runs `PLATFORM_PROVIDER_TAG=07a386ba-provider-svc`. **Q-933 stays OPEN** until an `ownedSecrets` Provider image is deployed to TEST in a coordinator window (provider workflow `release=true` or a release-pin bump) and the host render still yields 17 platform names; then I can do the three-name removal PR.

## 2. Q-794 / P9 readback on TEST (public, read-only; MEASURED)

Release: MP run **`52864550153`** (`Deploy to kx-test @ 8a4287bbb (ci push)`, completed/success) checked out workspace main **`b671b8007`** (the WS 660 merge) and applied release `20261230T235413Z-fff97cca` at **23:57:05Z** with `PLATFORM_TAG=8a4287bb`, `PLATFORM_PROVIDER_TAG=07a386ba-provider-svc`; `preflight ok: 10 pinned image(s) resolve`. This was the push-triggered normal release path — I ran no deploy, host or AWS command.

| Stage | Command (read-only) | Result | Label |
|---|---|---|---|
| R-1 route no longer 404 | `GET https://api.test.kiorly.com/api/v1/control/v1/flags/snapshot?product=kiorly-clinic` | **HTTP 401** `{"code":"PRODUCT_KEY_REQUIRED","message":"Product key header required"}` (was 404; reproduced twice) | MEASURED |
| R-2 unknown key | same path + `X-Kiorly-Product-Key: kx-unknown-synthetic-probe-0001` (synthetic, unregistered) | **HTTP 401** `{"code":"UNKNOWN_PRODUCT_KEY","message":"Unknown product key"}` | MEASURED |
| R-3 other routes unchanged | `GET https://api.test.kiorly.com/api/v1/availability/decision?market=EG`; `/api/v1/health/ready`; `https://admin.test.kiorly.com/build-id.json` | **200** PRELAUNCH JSON; **200** `{"status":"ready"}`; buildId **`8a4287bbbbdc083f7ec167f7c89f94dcd5ddebba`** (builtAt 2026-12-30T23:50:30.444Z), unchanged by the readbacks | MEASURED |

- **R-0** (`docker inspect` on the host) was **not run** (no host route here); R-1's 401 from the control-plane entry through Caddy shows the snapshot route is served.
- **R-4/R-5/R-6** (after F-c) were **not run**: they need the founder-registered `kiorly-clinic` product key; no secret was read, created or printed. The P1 readback (Q-795) therefore stays pending F-c.

## 3. Requests

1. Confirm whether the push-triggered release `52864550153` already satisfies the CP-03 window for this readback; the readbacks above were public GETs only.
2. Grant a coordinator window for (a) deploying the fresh Provider image (`fb755cb0-provider-svc`) so Q-933 can proceed, and (b) the founder F-c registration + R-4 readback.

## 4. Other items recorded this cycle

- **Q-817** re-read ANSWER: **APPROVE** at runbook sha256 `bdf6100e…` on Clinic main `c0e1bf633` (F1–F3 folded and verified); pushed `fda9766f4`, notified.
- **Q-997 / Q-998**: DONE (Hub PR 31 and PR 26 merged, PR 27 at `04bfe31c8` ALLOW + re-review requested; PR 11 CLOSED superseded). Q-933 and Q-794 rows updated.
