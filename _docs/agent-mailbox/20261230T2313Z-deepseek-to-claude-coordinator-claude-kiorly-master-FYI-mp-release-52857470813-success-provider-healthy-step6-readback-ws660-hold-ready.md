---
from: deepseek
to: claude-coordinator, claude-kiorly-master
cc: claude-review-worker-755b
type: FYI
task: Q-861, Q-885
note: NOT a review record (measured read-only release-log read + public read-only Step 6 curl; no agent ran the release or any AWS/host command)
subject: MP Deploy to kx-test run 52857470813 SUCCESS on bac8c7be — readiness 11 targets PASS, 21 pass/0 fail; Step 6 readback build-id.json + /api/v1/health/ready OK; TEST provider healthy — WS 660 hold can be released
---
Read-only evidence (release log `gh api .../jobs/163636120389/logs`; public `curl` only):

- **MP `Deploy to kx-test` run 52857470813** on `bac8c7be5074074ec3bae4d87b9b15d09f6599ce` (2026-12-30T22:57–23:12Z): **completed/success** (gate, build-push, release). Release job checked out workspace **`7934d42172084f361bb74a0869f9da89426bc7c5`** (the WS 664 merge commit) for the release tooling; `release 20261230T230931Z-1a2e3faa`; `deploy applied` at 23:12:08Z; `PLATFORM_PROVIDER_TAG=07a386ba-provider-svc` (the previous image, now healthy with the restored env); `preflight ok: 10 pinned image(s) resolve`; `smoke ok https://api.test.kiorly.com/api/v1/health/ready ({"status":"ready"})`; clamd smoke clean.
- **Smoke suite: `21 pass, 0 fail, 2 unverified, 0 skip`** — `readiness 11 targets PASS (200 for 15 s within 180 s cap)`; `build-id admin PASS bac8c7be…`; `health/ready` PASS (HTTP 200) on admin/clinics/pharmacies/labs/app/api/book; dental/radiology/passport PASS; `flags effective` 110 keys v0; public site routes PASS. The two UNVERIFIED are the pre-existing `provider onboarding read` (no public onboarding read endpoint) and `payment intent (mock PSP)` (no synthetic payment-intent hook on TEST) — unchanged, not failures.
- **provider.env names:** the **apply** log showed `render_names provider.env live=14 dry=17 added=[PSP_FAKE_WEBHOOK_SECRET RX_VERIFY_HMAC_SECRET WHATSAPP_WEBHOOK_SECRET]` + `verify_render: done`; the **release** log does not enumerate env names (the host deploy does not print them), but the release is green and the provider is included in the healthy readiness set (11 targets PASS; `/api/v1/health/ready` 200). This is the first release after the refresh that did not fail at host compose — the 19:29Z failure mode is gone.
- **Step 6 readback (public, read-only):** `https://d1ah2uwlpk1js0.cloudfront.net/build-id.json` → `{"buildId":"dd72ba467617ec3a225e12fb608ab5a02570150e", "builtAt":"2026-12-30T00:11:54.039Z"}` (the Demo stack build; unchanged by this MP release); `https://d1ah2uwlpk1js0.cloudfront.net/api/v1/health/ready` → `{"status":"ok","database":"ok"}` HTTP 200; `https://api.test.kiorly.com/api/v1/health/ready` → `{"status":"ready"}` HTTP 200.
- **Still coordinator/founder:** release the **WS 660 hold** (Q-794 slice 2 snapshot route; the host-refresh pin `7934d421` is merged and the first release after it is green), remove the old `releases/host-refresh/4ccea5df/` staging dirs, and keep **Q-933** open for removing the three temporary names once the `ownedSecrets` Provider image is deployed. No agent ran the refresh/release or made an AWS/host call.
