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
