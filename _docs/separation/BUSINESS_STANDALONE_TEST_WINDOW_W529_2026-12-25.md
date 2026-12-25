# Business without Marketplace: W529 window (25 Dec 2026, TEST only)
Evidence labels: FIXTURE_TESTED (local, private Postgres), DEPLOYED (on the TEST Demo stack), UNVERIFIED, BLOCKED-HUMAN. Nothing is VERIFIED (no independent evidence).
Clinic TEST here is the separate synthetic Demo stack (CloudFront name, not `clinics.test.kiorly.com`); the shared TEST host `clinics.test.kiorly.com` was reached earlier but its build is older.

| Scenario | Local | TEST | LIVE | Status |
|---|---|---|---|---|
| S04 provider documents/review | FIXTURE_TESTED (upload, submit, local reviewer) | DEPLOYED: applicant uploaded and submitted, PENDING; review queue 403 for the provider | none | PARTIAL: platform review needs privileged MFA (human) |
| S10 provider-sites DNS | n/a | not applied | none | BLOCKED-HUMAN: `kx-test-tofu-apply` needs a founder MFA session (`kx-session-helper.sh`, ROLE=apply); plan then apply `kiorly.sites` additions only |
| S11 `clinic.direct_site_api_v1` | integration tests in CI | not run | none | BLOCKED-HUMAN-GATE: launch-locked, control-plane security approval W104 (founder, MFA); `UNMANAGED_KEEP_LOCKED` untouched |
| S15 provider mode (payment) | FIXTURE_TESTED | BLOCKED: `/health/providers` is internal-only | none | needs `HEALTH_DETAIL_TOKEN` in the TEST stack config (secret + deploy) or an in-VPC probe; App Runner has no SSM |
| S16 synthetic TEST_ONLY plan | FIXTURE_TESTED (priced XTS lifecycle, isolation, 0 invoices/payments) | DEPLOYED: fixture seeded, journey phase P PASS | none | TEST PASS (phase P) |
| S17 provider mode (messaging) | FIXTURE_TESTED | BLOCKED, same as S15 | none | as S15 |
| S19 independent upgrade | FIXTURE_TESTED | DEPLOYED: provider-sites release run 51780890590 (`ad5d572a-sites`, route off) with Marketplace held; Clinic ready 200 | none | PASS for the Business product; smoke FAIL rows for static hosts `app`/`admin` (see below) |
| S20 rollback | FIXTURE_TESTED | DEPLOYED: revert commit `3cb372dc` released, run 51784054288 (release job done, only the smoke step failed on the two static hosts, same as S19) | none | PASS for the Business product (rollback by revert and release) |

## Hold window and restore
Hold 11:47Z (run 51780170618), unhold 12:36Z (run 51786067709), restore proof 12:39Z: `health/ready` 200 on api, app, admin, clinics; status run 51786458051 reports NOT HELD. Cause of the two sites-run failures (51780890590 at 12:11Z, 51784054288 at 12:36Z): only the shared smoke step, rows `build-id admin` and `health/ready app` answered while held (static hosts); the release and image steps succeeded.

## Findings
1. The Demo stack seed Lambda runs `demo-seed.handler`, not `db-seed/run.mjs`: actions were silently ignored (W512 defect 4 root cause). Fixed in Clinic PR 669 (squash 0857c42c), deploy run 51778000511.
2. Submitting the provider verification WITH a national id answered 500 on the Demo stack (encrypted field path not configured there); without it 201. The remote journey sends no national id (`withNationalId: false`) and reports it. Needs an owner.
3. While held, smoke rows `build-id admin` and `health/ready app` FAIL: those static hosts keep answering during a hold (the API hosts return 502). Smoke classification of these two hosts as Marketplace-served needs a decision (workspace smoke).
4. A release workflow can only run from `main` (`if: github.ref == main`): rollback of provider-sites is a revert commit plus release (PR 37).
5. Phase `verify:end` compared counts after a run that created data: the end-of-window check must follow a snapshot taken after phase P and B.
6. Journey phases A (8 PASS), snapshot PASS, B (4 PASS, 2 BLOCKED = S15/S17, 1 PARTIAL = S16 unpriced seeded subscription of the e2e org), P PASS; evidence JSON under the operator's evidence folder (not in the repo).
Run ids: Demo deploy 51774298099 and 51778000511, hold 51780170618, releases 51780890590 and 51784054288.
Data safety: synthetic tenants only; the fixture is retired with `{"kxTestOnlyPlan":"retire"}`.

## Open PR
Clinic PR 675 (journey script fixes: exact extra TEST host, applicant submit) is open. Its integration shard 1/4 fails on `fg11-statement-currency.integration.test.ts` (introduced on main by commit 8885aa70, not by this change, which touches only journey scripts and docs); it merges once main is green.

## W535 update: S15/S17 unblocked on TEST, national-id 500 fixed (25 Dec 2026)
Evidence labels: FIXTURE_TESTED (local and CI), DEPLOYED (Demo stack), UNVERIFIED independent review. LIVE untouched.
| Item | Local/CI | TEST (Demo stack) | Status |
|---|---|---|---|
| `HEALTH_DETAIL_TOKEN` | `infra/src/demo-runtime-secrets.node.test.ts` | DEPLOYED: generated Secrets Manager secret `kiorly-clinics-management-demo/health-detail-token` (key `token`), injected by reference; Clinic PR 678 (squash 701fbac5), Demo deploy run 51796405450 success. Value never printed or stored in a repo; read only by the scoped T-07 role (read added for that one secret) | DONE |
| S15 provider mode (payment) | FIXTURE_TESTED | with `BO_HEALTH_TOKEN` from env: `/health/providers` 200 with the token, 403 without it; journey phase B step S15 PASS (mock provider, one synthetic 300 EGP card payment) | PASS on TEST |
| S17 provider mode (messaging) | FIXTURE_TESTED | phase B step S17 PASS (templated-channel rule, SMS queued on the mock provider) | PASS on TEST |
| Provider verification with a national id | `field-crypto.node.test.ts` (red first, then green) | 201 with `hasNationalId: true` (synthetic value, a synthetic clinician of the journey tenant) | FIXED on TEST |
Root cause of the 500: the Demo stack runs the API with NODE_ENV=production and never provided `CLINICIAN_PII_ENCRYPTION_KEY`, so sealing the id threw (bare 500; no field gave 201). Fix: the Demo stack generates the key (and `HOME_VISIT_ADDRESS_ENCRYPTION_KEY`), and a missing key is now a 503 `CLINICIAN_PII_KEY_NOT_CONFIGURED` instead of a 500. Same gap, NOT changed here (LIVE): the live CDK stack and the tofu product-stack do not provide `CLINICIAN_PII_ENCRYPTION_KEY`.
Journey rerun on the deployed head (phase A 8 PASS + 1 NOT_EXERCISED, phase B 6 PASS + 1 PARTIAL = S16 unpriced seeded subscription as before). The journey scripts used were the PR 675 copies (exact extra TEST host), because PR 675 is still open and red on its own. S04 applicant already PENDING from W529 (review stays a human privileged-MFA step).

