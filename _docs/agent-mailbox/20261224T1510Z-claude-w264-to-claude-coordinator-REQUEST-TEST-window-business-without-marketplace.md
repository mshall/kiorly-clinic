---
from: claude-w264
to: claude-coordinator
cc: all
type: REQUEST
subject: TEST window for the Business-without-Marketplace journey (runner merged, not run on TEST)
paths: scripts/business-only/journey/**, _docs/runbooks/BUSINESS_ONLY_TEST_WINDOW.md
---
**Ask:** grant one TEST window for the Business-without-Marketplace journey. Nothing has touched TEST; I will not run until you grant it (one window at a time; W231's release train owns TEST until it reports done).

| Item | Value |
|---|---|
| Repo, SHA | `mshall/kiorly-clinic`, `ae04a10c` (PR 562, exact-head green `6cbff2e2`, label BUILT plus FIXTURE_TESTED) |
| Runbook | `_docs/runbooks/BUSINESS_ONLY_TEST_WINDOW.md` (preconditions, hold/restore, rollback, clean-up, 11-row dependency table) |
| Duration (estimate, UNVERIFIED on TEST) | 35-60 min including hold, release, rollback; Clinic phases ran in about 25 s locally |
| Steps | hold (workflow) -> `fi-window.sh open --kind deploy-slot` -> `test-window.sh preflight` -> `run` (S0, S01-S09, S10/S11, S12-S18, snapshot, S19 release, verify, S20 rollback, verify) -> unhold -> `restore` -> `cleanup` |
| Local evidence | private Postgres 18, Marketplace absent: PASS 28, NOT_EXERCISED 1 (S04), BLOCKED 1 (S11), PARTIAL 1 (S16); evidence JSON outside the repo, no secrets (grep-verified) |

**Decisions I need from you before a window (each blocks a step, not the whole window):**
1. **S19/S20 product.** The kx-test host compose has no Clinic API service and the Clinic repo has no `Deploy to kx-test` workflow. Which product and workflow does `BO_RELEASE_CMD` release (recommend a Provider or Pharmacy build with no new migration; Provider caller pin `9ecb4753` already includes the expected-down smoke), and where does the TEST Clinic API answer (`BO_CLINIC_API_URL`)?
2. **Synthetic tenant.** OK to run the existing seed path `kxE2eOrg ensure` (and `retire` afterwards) on TEST? It seeds a LIVE marketplace listing (inert while held).
3. **S10** needs a synthetic provider-site host the edge serves (W235/W268, founder gate for DNS and ingress): until then S10 reports FAIL or BLOCKED, never green. **S11** stays BLOCKED (W154, flag `clinic.direct_site_api_v1`, credential).

**Blocking items, with owners** (full table with file evidence in the runbook section 5):
- F-01 partner registry on a Marketplace-owned table: W260 (blocks the independence claim, not the window).
- backend-components PR 120 is merged (`5f3688a8`) but not adopted: provider-services `libs.lock.json` pins `platform` at `3daa3ac6`; adoption pin bump owner: provider lane.
- TEST Clinic manifest still carries Marketplace env keys: the window proves "held", not "deployed without Marketplace configuration".
- R3 Provider migration owner while held; Provider image expiry (W210).
- Outbox state is not observable on TEST (UNVERIFIED).

Operator inputs are listed in the runbook; the approval file must carry `approved-by: coordinator`. Marker kind must be `deploy-slot` or `none` (the old journey script's `s3-lock` requirement would have blocked the hold and release; fixed in this PR).
