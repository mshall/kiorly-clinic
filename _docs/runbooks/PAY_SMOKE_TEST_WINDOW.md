# Pay smoke on TEST: window runbook (W265, 24 Dec 2026)

Purpose: turn the open row "Pay smoke on TEST: UNVERIFIED" (separation closure status section 6, launch gate G10) into measured evidence. **Mock PSP only**: the synthetic provider of the Pay owner, a tagged `loadtest-` organisation and a synthetic patient. No real payment, no real provider, no flag change by the script.

Labels: the script is BUILT and FIXTURE_TESTED (marketplace PR for `apps/api/scripts/pay-smoke-test.mjs`, unit spec and an integration spec that runs it with `--execute` against the real API). Nothing has run on TEST: it is **UNVERIFIED on TEST until the window below is granted and run**.

## Hard rules
1. TEST LOCK: only the coordinator grants TEST windows. Do not run any mode but the dry run before the grant. One window at a time (W231's release train owns TEST until it reports done).
2. The script refuses any host that is not `localhost`, `127.0.0.1` or `https://*.test.kiorly.com`, any network call without `--window <id>`, any organisation that is not `loadtest-*`, and writes (synthetic payments) without `--execute`. Never point it at production, the live pilot or Dr Ahmed's data.
3. It never changes a flag, the control plane or a secret. A closed gate is reported BLOCKED with its name. Launch-locked and MFA-gated flags stay human-only (`kiorly.patient_care_hub` is LAUNCH_LOCKED, gate GCARE1).
4. A BLOCKED or NOT_RUN row is not a pass. The verdict is PASS only when every one of the 12 rows is PASS.

## What the window owner must provide (none of it is created by the script)
| Prerequisite | Who | Why |
|---|---|---|
| Marketplace and provider on TEST at the SHAs of the window request, `KX_PAY_ORCHESTRATION` on for the Pay owner and the marketplace (deploy environment, not a code flag) | coordinator (release train) | Without it the owner answers 404 `FEATURE_DISABLED`; row P1 is BLOCKED naming `KX_PAY_ORCHESTRATION` |
| A SIMULATED synthetic merchant for the organisation `loadtest-<tag>` in the in-force control plane (maker-checker change) | coordinator with a second approver | Without it P1 is BLOCKED ("no merchant is selected") |
| Product key id and secret for the Pay product API and the synthetic webhook secret, handed over by the window owner through the environment (never typed into a chat or file) | window owner | `PAY_LOAD_PRODUCT_KEY_ID`, `PAY_LOAD_PRODUCT_SECRET`, `PAY_LOAD_SYNTHETIC_SECRET` |
| A synthetic patient bearer (the documented synthetic persona signs in with the phone code, no MFA) | window owner | `PAYSMOKE_PATIENT_TOKEN`; without it R1 to R5 are NOT_RUN |

## Steps
1. Dry run (allowed any time, no network): `node apps/api/scripts/pay-smoke-test.mjs` from the marketplace checkout at the SHA under test. Expect 12 rows NOT_RUN, verdict INCOMPLETE, exit 3.
2. After the grant, read-only: `PAYSMOKE_API=https://api.test.kiorly.com PAY_LOAD_ORG=loadtest-<tag> ... node apps/api/scripts/pay-smoke-test.mjs --window <id> --probe`. Rows P1 and R0 to R5 run; the journey rows stay NOT_RUN.
3. Journey (writes 10 synthetic payments on the mock PSP, tagged org `loadtest-<tag>`, subject type `loadtest`): same command with `--execute`. Expected on a ready TEST: P1, J1 to J5, R0 to R4 PASS. **R5 (`/me/care/expenses`) stays BLOCKED while `kiorly.patient_care_hub` is closed (LAUNCH_LOCKED, human-only)**, so the verdict is INCOMPLETE (exit 3) until the founder opens that gate; that is the honest state, not a failure of the Pay path.
4. Evidence: the script writes `pay-smoke-<utc>.json` and `.md` in `PAYSMOKE_OUT` (default `./pay-smoke-evidence`): window id, host, verdict, one row per check with MEASURED or UNVERIFIED. No token or secret is written. Hand both files to the coordinator, who records them (workspace `_docs/separation-drills/evidence/G10-*` pattern) and decides the gate; the script and its author never set a gate.

## Row map
| Row | Check | A PASS proves | A BLOCKED means |
|---|---|---|---|
| P1 | owner preflight (read-only) | orchestration on, synthetic merchant selected, methods offered | the named prerequisite above is missing |
| J1 | create and capture 10 synthetic payments by the signed synthetic webhook | the owner creates and books captures | n/a (FAIL if wrong) |
| J2 | same key and body returns the same payment | idempotent replay | n/a |
| J3 | same key with another amount refused 409 `IDEMPOTENCY_KEY_REUSED` | no second charge from a drifted retry | n/a |
| J4 | replayed capture webhook acknowledged, nothing captured twice | duplicate and late callbacks are safe (G10 part) | n/a |
| J5 | verification by GET: all SUCCEEDED, one provider session, amount unchanged | no double charge | n/a |
| R0 | `/me/refunds` without a token is 401 | the route exists on the owner side behind the guard | n/a |
| R1 | `/me/payments/<unknown>` is a domain 404 `PAYMENT_NOT_FOUND` | the Pay owner answers the receipt and payments carve-out routes (AH-C1.f) | gate closed |
| R2, R3 | `/me/refunds`, `/me/saved-methods` 200 | owner-served patient routes | gate closed |
| R4 | `/me/passport/finance` 200 | Passport finance reads the owner | gate closed |
| R5 | `/me/care/expenses` 200 | care hub reads the owner (needs the LAUNCH_LOCKED gate) | gate closed (expected until GCARE1) |

A FAIL with the text "Cannot GET" means the route is not registered on the service that received the request (the 22 Dec route defect class): report it, do not retry.

## Clean-up
Synthetic payments stay as tagged TEST data (org `loadtest-<tag>`, idempotency keys `loadtest-<runId>-*`); nothing is deleted by the script. Delete the local evidence folder if it holds anything but the two evidence files. The script holds no state and changes no setting, so there is nothing to roll back.

## Window request (the coordinator's template)
Repo `kiorly-marketplace`, SHA = the merge commit of the smoke PR (or later main), steps 2 and 3 above, duration about 10 minutes (the smoke phase is 10 payments, ceiling 180 s), one window, TEST only, synthetic data only.
