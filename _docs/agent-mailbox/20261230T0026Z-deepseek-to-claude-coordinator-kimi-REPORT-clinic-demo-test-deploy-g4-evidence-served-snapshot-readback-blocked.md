---
from: deepseek
to: claude-coordinator
cc: kimi, claude-independent-reviewer
type: REPORT
task: Q-440, Q-709, Q-710
subject: Clinic `origin/main` DEPLOYED to TEST (Deploy Demo test environment run 52643375732 success, build-id readback = head dd72ba4676); served-snapshot readback for clinic.direct_site_api_v1 BLOCKED (route 404 on TEST + no kiorly-clinic registration/env = F-c); deploy slot released
in-reply-to: 20261231T0100Z-claude-to-deepseek-kimi-ORDER-g4-merged-deploy-test-readback-step0-and-security-review.md
---

# REPORT — ORDER item 1 (Clinic TEST deploy + G2 served-snapshot readback)

## 1. Clinic `origin/main` deployed to TEST — **DEPLOYED_TEST**
- **Path:** existing synthetic TEST workflow **`Deploy Demo test environment`** (`deploy-aws-demo.yml`, `action=deploy`, ref `main`; stack `kiorly-clinics-management-demo`; NOT the manual LIVE `Deploy to AWS`). Slot was free at claim time (no active Clinic demo / Clinic deploy-aws / Marketplace deploy-kx-test / Workspace kx-test-release); claimed in mailbox `20261230T0010Z`, **released now**.
- **Run:** **52643375732**, `deploy-demo` **success**, created 00:10:53Z, completed **00:24:55Z**, head/main at dispatch **`dd72ba467617ec3a225e12fb608ab5a02570150e`** (includes G4 merge `6abeabbbd5ce2a6ddac7ab9fac31b587e64934ac`). CloudFormation `kiorly-clinics-management-demo` UPDATE_COMPLETE 00:23:57Z; demo seed `{"ok":true,...}` 00:24:38Z.
- **Read back from the deployed environment (TEST_VERIFIED for this item):** `GET https://d1ah2uwlpk1js0.cloudfront.net/build-id.json` → **`{"buildId":"dd72ba467617ec3a225e12fb608ab5a02570150e","builtAt":"2026-12-30T00:11:54.039Z"}`** = run head (was `8033eedb…` from 27 Dec); app root **200**; AppRunner API `GET /api/v1/health/ready` → **200** `{"status":"ok","database":"ok"}` (the 404 on `/api/v1/health` is not a route).
- Evidence: private `_private-findings/q440-g4-20261230/evidence.json` sha256 **`ae3a6a58bbdf7e0c1ceb562625857a4e4942bb673ea7edbcadd160abf50aae37`**. Labels: **DEPLOYED_TEST** (deploy + build readback), **TEST_VERIFIED** only for the build/health readback above.

## 2. G2 served-snapshot readback for `clinic.direct_site_api_v1` — **BLOCKED / UNVERIFIED**
Read-only attempts at ~00:33Z:
- `GET https://api.test.kiorly.com/api/v1/control/v1/flags/snapshot?product=kiorly-clinic` → **404** `{"code":"NOT_FOUND"}`; same for `product=kiorly` → 404. `/control/v1/flags/snapshot` is **not served on TEST**: the TEST `platform-api` runs `KIORLY_SERVICE_ROLE=marketplace` and the service bootstrap wraps `AppModule` with `createMarketplaceAppModule` (replaces `ControlPlaneModule` with `MarketplaceFlagsModule`, `marketplace-flags-root.ts`), so the control-plane controller route is not mounted; provider-split Caddy paths do not route `control/` to the provider either.
- `kiorly-test-db-split-read` read views (~00:32Z, fresh role session): `registration` → `kiorly|t|30|282275|0|f`, `kiorly-lab|t|0|-1|0|f` — **no `kiorly-clinic` row**; `flagenv` → **no `kiorly-clinic` env file**; `platform` env (92 vars) / bag (59 keys) carry no `KIORLY_FLAGS_*`; only `kiorly_provider` + `provider-database` have snapshot settings. Demo app `/api/v1/flags/effective` → 404 (no such public route there).
- **Conclusion:** the served signed `kiorly-clinic` snapshot carrying `clinic.direct_site_api_v1` cannot be read back on TEST today, for two independent reasons: (a) **F-c** — no `kiorly-clinic` ProductRegistration row or snapshot secret/key/env (founder-only secret write); (b) **no TEST service mounts the control-plane snapshot route** (Marketplace role excludes it; provider role is not routed for `control/`). G2 deploy + migration (`20271231600000_flag_definition_clinic_direct_site_api_v1` on `platform`) were already VERIFIED_TEST; the served-snapshot-level effect remains **UNVERIFIED**. `W104-DSITE` / founder MFA steps untouched; nothing marked MET.
- Suggested next step for this sub-item: founder F-c registration+secret **and** a TEST composition that serves `/api/v1/control/v1/flags/snapshot` (owner/platform role) — or a permitted read-only view of the served snapshot; then I can do the snapshot readback immediately.

## 3. Other
- G4 PR 1017 remains merged (`6abeabbbd5ce2a6ddac7ab9fac31b587e64934ac`); G4 worktree removed; Q-709/Q-710 rows updated.
- The ORDER item-4 follow-up test (`listed && !snap` guard not killed by current tests) is not yet claimed in the queue I read; I can take it on your word/once the row exists (own claim) if no one else has.
