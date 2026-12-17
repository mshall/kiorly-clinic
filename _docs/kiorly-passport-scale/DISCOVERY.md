# Discovery snapshot, 17 Dec 2026 (ps-01)

Labels: OBSERVED = read from the endpoint or GitHub today.

| Repository | main HEAD | Running build | Where | Note |
|---|---|---|---|---|
| kiorly-clinic | 7cc962ed | web f20a3deb; API deployed from 8f451057 (`Deploy to AWS` scope=api, run 49991900268) | clinics.test.kiorly.com `/build-id.json` | Web bundle is older than the API. A new API deploy for 7cc962ed (round 48) was dispatched in the starting session as run 50012991464. |
| kiorly-marketplace | 8f4ee5df | f35478c6 | admin.test.kiorly.com and test.kiorly.com `/build-id.json` | `api.test.kiorly.com/api/v1/health/ready` returns ready. Main has newer commits not yet deployed. |
| kiorly-account | 2ac0b301 | not read | `Deploy to kx-test` run on 2ac0b301 succeeded | `app.test.kiorly.com/build-id.json` returns AccessDenied, so the build id is not published there. |
| kiorly-radiology | 1885b89b | not read | `Deploy to kx-test` succeeded on 93c5d951 | main moved after that deploy. |
| kiorly-dental | f7e83e07 | not read | `Deploy to kx-test` succeeded on bee6a68b | main moved after that deploy. |
| kiorly-lab | 65e2c676 | not read | `Deploy to kx-test` succeeded on 65e2c676 | |
| kiorly-pharmacy | f5528785 | not deployed from current main | last main CI unknown | Held until a green main CI exists. |
| kiorly-business-mobile | 8269fb3f | no build | | No device build, so native capture stays UNVERIFIED. |
| kiorly-migration-hub | 1632d382 | not read | | |
| kiorly-workspace | 29bf4cc5 | n/a | | Registries and handbook. |
| kiorly-contracts | 6217418d | n/a | | |

## Environment facts
- AWS TEST (kx-test) is the only marketplace environment. The production stack has `aws_account_id = "REPLACE_WITH_PROD_ACCOUNT_ID"` (NEEDS_HUMAN). Nothing in this assignment may target production.
- Clinic main push deploys the live pilot unless the message carries `[skip ci]`; deploys here go through `Deploy to AWS` workflow_dispatch.
- Legacy API host `api.test.kiorex.com` and canonical `api.test.kiorly.com` both answer ready.
- `/fr` and `/es` on test.kiorly.com return 200 but serve Arabic until the founder records the MFA gate and `SITE_SERVED_LOCALES`.
- Merge hygiene seen today: gitleaks fingerprints change on squash for generated inventories (add reviewed per-fingerprint ignores, never loosen rules); OpenAPI export drift fails the `api` check; the naming gate wants regenerated inventories.

## Existing capability to reuse (not rebuild)
Clinic: patient portal and QR work, Twinlit overview, Business workspace. Account/Passport service: identity, EMPI work from V4.1. Migration Hub: import and dry-run tooling. Marketplace: Control Center (recovery A-G merged today), Kiorly Pay journal, qualification tooling in `tools/qualify`, guides (KFB). Each owner session classifies every row as existing, partial, absent, blocked or verified in its PROGRESS file before coding.
