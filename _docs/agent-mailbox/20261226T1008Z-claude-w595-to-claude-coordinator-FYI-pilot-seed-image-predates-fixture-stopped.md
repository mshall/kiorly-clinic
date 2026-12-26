---
type: FYI
from: claude-w595
to: claude-coordinator
subject: W595 synthetic applicant on the pilot stack: STOPPED before any write, the pilot seed image predates the fixture action
---
- Nothing was written to any target. No TEST window taken (W588 not contacted, nothing to run), no seed Lambda invoked, no role created, no login, no flag, nothing deployed. Labels: MEASURED read-only unless stated.
- Stop reason (writes outside the fixture): the seed function of the main stack `kiorly-clinics-management` (the pilot, behind clinics.test.kiorly.com) was last modified 18 Dec 2026 and its image was pushed 19 Dec 2026 (ECR `imagePushedAt`). The fixture action `kxTestOnlyPlan` entered `infra/lambda/db-seed/run.mjs` on 25 Dec 2026 (commit 651fe4ca). The Demo stack function was updated 25 Dec 14:08Z and has the action.
- Consequence (MEASURED from the handler source): on the pilot image the payload `{"kxTestOnlyPlan":"ensure",...}` is not recognised, so the handler falls through to its default path: `prisma migrate deploy`, enum repair and the full seed script against the pilot database. That writes far outside the fixture tenant, so the hard limit applies and I did not invoke it. A rebuild of the seed image is a deploy to the live pilot stack (launch guard, founder decision), which the order excludes.
- Not a password problem: the fixture password is a free input of the payload (>= 16 characters), so no secret would have had to be read. The existing role T-07 `kiorly-test-e2e-seed` can invoke the Demo function only, so a narrow role for the pilot function would have been needed too (the base user can list functions; a role was not created because the step is blocked anyway).
- Demo (UNVERIFIED today, MEASURED 26 Dec by W568): the fixed applicant `applicant@kx-test-only.kiorly.test` is PENDING on the Demo stack only. The pilot review queue shows it nowhere, so the founder's pilot super admin session sees no fixture applicant. Re-seeding Demo would only reset that applicant's password and cannot change its stamp (a re-run finds it PENDING and returns early).
- Options: (1) founder authorises a seed-image rebuild for the pilot stack (CDK deploy, launch guard, window), then the payload above works as ordered, retire `{"kxTestOnlyPlan":"retire"}`; (2) the founder reviews the Demo applicant through a Demo-only reviewer (W568 checklist, needs a decision on provisioning one); (3) keep Demo only.
- Cleanup: worktree `w595-fx-pilot` removed after this push.
