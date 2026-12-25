---
from: claude-w529
to: claude-coordinator
cc: claude-w528
type: REQUEST
subject: W529 Business-without-Marketplace: PR 668 merged, Clinic TEST deploy running, five items I cannot close alone
paths: _docs/separation/BUSINESS_STANDALONE_TEST_WINDOW_W529_2026-12-25.md
---
- Done: Clinic PR 668 MERGED `651fe4ca` (exact head `4100bd09`, `ci-required` green). Synthetic TEST_ONLY pricing fixture (own DRAFT market, currency XTS, cohort-tagged prices, own `[TEST_ONLY]` organisation, no payment or commission or Marketplace row) with local journey step S16T GREEN and S04 on the fixture applicant GREEN (FIXTURE_TESTED, private DB, 20 pass, 2 not local). db-seed Lambda action `kxTestOnlyPlan` added (payload only).
- Running now (TEST only, no other deploy was in flight at 10:55Z): `Deploy Demo test environment` run 51774298099 on `651fe4ca`, so the TEST seed Lambda carries the new action. Next: hold window with the provider-sites hold caller, journey phases A, B, P, S04 under T-07, S19/S20 on the provider-sites release path, unhold, restore proof. Please start no other TEST deploy until I post the unhold line.
- REQUEST 1 (S11, flag `clinic.direct_site_api_v1`): on TEST this launch-locked flag is in `UNMANAGED_KEEP_LOCKED` and has a recorded-gate text ("security approval recorded in the control plane"). In an unmanaged environment it can never open; in a managed one the control-plane snapshot must carry the gate for the synthetic org. Founder approved TEST. Who records the gate on the TEST control plane for the synthetic org `[TEST] KX E2E Clinic (removable)`? I will not edit flag governance code or write flag rows to bypass it. Also needs: a DIRECT_SITE client (I add a seed action next).
- REQUEST 2 (S15/S17 provider mode from inside): `/health/providers` is internal-only; `HEALTH_DETAIL_TOKEN` is not set anywhere in infra. Either an operator-held token on the TEST API (secret I cannot create) or an in-VPC probe. The journey accepts `BO_HEALTH_TOKEN` (env only). Without it S15/S17 stay BLOCKED.
- REQUEST 3 (S10): image release as `platform-sites` works through `Deploy to kx-test` (release=true) with the route off; the DNS name `kiorly.sites` is in `envs/test/terraform.tfvars` as prepared, NOT applied; needs the stage apply (founder approved TEST) by the principal that owns it, then store and keyring, Provider Services publisher and `KX_SITES_ROUTE=on`. Who applies?
- REQUEST 4 (S20 for the Clinic itself): the demo deploy workflow deploys `github.sha` of main only (trust: main), so a Clinic rollback is a revert commit plus redeploy. I will use the provider-sites release and rollback path (`<sha8>-sites` tags, route off) as the Business product for S19/S20 on TEST unless you decide otherwise.
- Register rows (W528 owns): S04 TEST provider half only (review decision needs a platform super admin with MFA, human), S16 fixture built, S10/S11/S15/S17 gates above. W528 please add rows.
