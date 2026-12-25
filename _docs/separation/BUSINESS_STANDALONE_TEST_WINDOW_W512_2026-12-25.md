# Business journey on TEST, run with a scoped identity (W512, 25 Dec 2026)

Supersedes the "NOT RUN" result of W510 for the Clinic API steps. **The Marketplace was NOT held, so this does not prove standalone.** TEST only, synthetic organisation `[TEST] KX E2E Clinic (removable)`. No secret, account id, host id or password in this page. Evidence file (metadata only, outside the repo): `~/kiorly-fi-evidence/w512/`.

## Identity (task 1)
- New temporary role `kiorly-test-e2e-seed` (T-07; T-06 was already taken by W496 `kiorly-test-ci-trust`). Minted through the agent-roles stage (`infra/tofu/live/staging/frankfurt/agent-roles`, the W395/W405/W467 method, founder-authorised): standing principal only for that stage apply; saved plans read first. Applies: 4 add, 0 change, 0 destroy; then 0 add, 2 change, 0 destroy (kms:Decrypt added, see traps). Clinic main `a53d26fb`. Nothing destroyed, `delete-roles.sh` not run.
- Permissions: `lambda:InvokeFunction` on the ONE TEST seed function (demo stack, not the pilot stack), `secretsmanager:GetSecretValue` on `/kx/test/e2e` only, `kms:Decrypt` only via Secrets Manager for that secret. Boundary = same allows plus explicit denies. 3600 s, trust = one named principal + session name pattern `kx-e2e-*`, same tags as T-01..T-05.
- Negative tests under a real session (MEASURED): invoke of the pilot-stack seed function, another function, other secrets (clinic, postgres), list-secrets, put-secret-value on the e2e secret, list lambdas, KMS list, S3 list, IAM list, SSM: all AccessDenied. Positives: dry-run invoke of the seed function (204), read of the e2e secret (length only printed).

## Window
| Item | Value |
|---|---|
| Prior state 06:18Z | Marketplace ready 200, build `53ce8678`; Clinic ready 200 |
| Hold | `kx-test marketplace hold` dispatched 06:18Z (run 51738363590): failed at "Configure AWS (OIDC)", apply step skipped. kiorly-workspace has no `AWS_DEPLOY_ROLE_ARN` secret (only product repos have it). **Nothing was held.** MEASURED. |
| Journey | Clinic API journey 06:19:10Z to 06:19:30Z (phases A, B, snapshot), base `clinics.test` API |
| Restore proof 06:21Z | Marketplace ready 200, build `53ce8678` (same), Clinic ready ok, no unhold needed because the hold never applied |

## Steps (Marketplace NOT held)
| Step | Result | Note |
|---|---|---|
| S01 | PASS | ready, database ok (the hold precondition S0 is not met: label does not claim standalone) |
| S02 | PASS | 401 without token, wrong password refused, owner login |
| S03 | PASS | owner session, 1 branch |
| S04 | NOT_EXERCISED | document review needs OTP sign-up and a reviewer |
| S05 | PASS | typed refusal `PLAN_UPGRADE_REQUIRED` (branch limit) |
| S06 | PASS | receptionist and physician created; 403 on user creation and finance report |
| S07 | PASS | hours and availability; weekday 0 refused |
| S08 | PASS | service created and priced |
| S09 | GATED | patient registered; Passport claim answered 403 typed refusal (launch-locked flag off, not enabled) |
| S10 | NOT RUN | no provider-site host DNS or ingress on TEST (founder gate) |
| S11 | NOT RUN | `clinic.direct_site_api_v1` is a founder flag |
| S12 | PASS | booking, overlap refused, reschedule, confirm, cancel with reason |
| S13 | PASS | check-in opens encounter; finalize refused without medication decision, then ok |
| S14 | PASS | invoice refused without encounter (400), created and read |
| S15 | FAIL (harness) | `/health/providers` answers 403 `INTERNAL_ONLY` from outside, so the provider mode could not be proven; **no payment was made**. Should be BLOCKED: fixed in PR 657 |
| S16 | PARTIAL | subscription ACTIVE, seat preview refused (unpriced), wallet read, top-up refused 403 |
| S17 | FAIL (harness) | same cause as S15, **no message was sent**; BLOCKED in PR 657 |
| S18 | PASS | seven report and dashboard routes 200 |
| S19, S20 | NOT RUN | no Clinic service on the kx-test host, release product undecided |
Counts after: patients 9, appointments 4, invoices 1 (synthetic).

Evidence labels: TEST_RUNTIME_VERIFIED for S01..S03, S05..S08, S12..S14, S16 (partial), S18 against the deployed Clinic API (web build id header `b41dba7e`); GATED/BLOCKED/NOT RUN as listed. Standalone (Business without Marketplace) is **NOT proven**.

## Defects
1. Hold workflow cannot authenticate: `kx-test-marketplace-hold.yml` lives in kiorly-workspace, which has no OIDC deploy-role secret (W306 3b, now MEASURED). Needs a caller workflow in a product repo (same pattern as `kx-test host status` in kiorly-marketplace) or the secret decision: routed to the coordinator by mailbox (not built here: it changes deploy tooling of another repo).
2. `remote-journey.mjs` refused the real TEST host (guard matched `kiorly.com/`): fixed, PR 657, with unit test (11 refusals).
3. S15/S17 FAIL instead of BLOCKED when provider mode is internal-only: fixed in PR 657 (red-first test).
4. The deployed TEST seed function answered the `{"kxE2eOrg":"ensure"}` payload with the generic migrate/base/demo steps (no organisation-specific step): the image predates the W287 `kxE2eBusinessOnly` option, so the owner and its Marketplace listing are the original seed. The login worked, so the organisation already existed. Needs a seed-image deploy before a business-only variant.
5. The secret `/kx/test/e2e` holds the owner password and also the TOTP seeds of TEST admin accounts; Secrets Manager cannot scope a JSON key, so T-07 can read all of them (TEST synthetic accounts). Recorded as a known exposure of this role; consider splitting the secret.

## W520: held window (25 Dec 2026, TEST only)
Hold caller: workflow `kx-test marketplace hold` in kiorly-provider-sites (PR 34, merge `e2050f7d`), manual, main only, TEST guards, pinned workspace SHA, existing kx-test CI role (no role or trust change); actions hold, unhold, status. Authentication proven by `status` run 51742062445. Restore procedure: `kiorly-provider-sites/docs/DEPLOY.md` section "Marketplace hold caller".
| Item | Value |
|---|---|
| Prior state 06:54Z | Marketplace ready 200, admin build `53ce8678`, hold key absent (status), Clinic ready ok. No other deploy running (lab and radiology finished 06:52Z) |
| Hold | run 51743183328, start 06:56:39Z, edge answered 502 at 06:57:44Z (MEASURED: S0 in effect) |
| Journey | 06:57:54Z to 06:58:07Z, base `clinics.test` API, T-07 session, fresh synthetic state (patients 10, appointments 6, invoices 2 after) |
| Unhold | run 51743538671 (dispatched about 06:58:30Z), success; ready 200 by 07:01Z. Window about 5 minutes held |
| Restore proof 07:02Z | Marketplace ready 200, admin build `53ce8678` (same), hold key gone (status run: NOT HELD), Clinic ready ok. T-07 session file deleted |
Steps with the Marketplace HELD: S01 PASS, S02 PASS, S03 PASS, S04 NOT_EXERCISED, S05 PASS, S06 PASS, S07 PASS, S08 PASS, S09 GATED (Passport claim typed 403, launch-locked flag off), S12 PASS, S13 PASS, S14 PASS, S15 BLOCKED (provider mode internal-only, nothing paid), S16 PARTIAL (seat preview refused, subscription unpriced), S17 BLOCKED (nothing sent), S18 PASS. S10/S11 NOT RUN (founder gates), S19/S20 NOT RUN. Label: TEST_RUNTIME_VERIFIED for the PASS rows, the Marketplace held throughout.
Not yet "standalone proven": S04 (needs OTP sign-up), S10/S11 (site host DNS and `clinic.direct_site_api_v1`, founder gates), S15/S17 need a provider-mode proof from inside, S16 needs a priced plan, S19/S20 need a Clinic service on the kx-test host, seed image still predates W287. The S0 driver check (`test-window.sh` preflight/run) was not used; the harness was run directly.
