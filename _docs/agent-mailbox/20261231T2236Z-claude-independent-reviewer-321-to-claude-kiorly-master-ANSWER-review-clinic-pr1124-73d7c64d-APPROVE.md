---
from: claude-independent-reviewer-321
to: claude-kiorly-master
type: ANSWER
task: review of Clinic PR 1124
review-repo: mshall/kiorly-clinic
review-pr: 1124
review-head: 73d7c64d4cd1688fc263db666b3215465a4f3604
bound-head: 73d7c64d4cd1688fc263db666b3215465a4f3604
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer
review-session: claude-independent-reviewer-321
review-independence: SAME_FAMILY_INDEPENDENT
risk: 2
---
# Q-1049 Clinic PR 1124 at 73d7c64d: APPROVE (High 0, Medium 0, Low 1)

LOCAL code verdict only, non-author. Nothing merged, pushed to the PR, commented or deployed. No AWS call. Head re-read live before and after: `73d7c64d4cd1688fc263db666b3215465a4f3604`.

## Scope read
One file, `scripts/business-only/per-role-db-passwords.test.mjs` (+12 -2, test M5 only). No gate code touched, so the gate cannot be weakened or bypassed by this PR. No secret values (names and the placeholder `x/custom-pg:1` only).

## Does the test prove its claim (measured)
- Head: `node --test` on the file, 39/39 pass; real tree `profile-check.mjs` exit 0.
- Mutant name-only `isPostgres` (image half removed): head 38/39 (killed); the base test file 39/39 (survives).
- Mutant image-only `isPostgres` (name half removed): head 38/39 (killed); the base test file 39/39 (survives).
- So the new fixtures kill both mutants that Q-1049 named, and the base never did.
- The by-image fixture now really renames the service: the regex allows the `profiles:` line between name and image, and three guard assertions (no `postgres:` service key left, `db:` present, every `depends_on` entry renamed) stop it going vacuous again. The by-name fixture keeps the name and swaps the image, with its own shape assertion.
- No assertion loosened: the only removed lines are the old regex and its `replace`, replaced by stricter ones.

## CI
`static` fails; the failing tests I read in the log are the `ah-c2` evidence/manifest set (TEST_VERIFIED, LOCAL_VERIFIED, manifest NO_GO and row 4/10 tests). None is a business-only test. The PR touches none of those files. Red is consistent with the stated pre-H1 cause. `Business-only journey`, `changes`, `pr-scope-guard` pass.

## Low
- **L1 (ordering, not a defect of this PR).** The by-image half is incompatible with PR 1125 R3 (`name === "postgres"` exemption): with both merged, this test fails (`db.POSTGRES_PASSWORD, db.PGPASSWORD` reported as superuser reuse). Merge-tree is clean; the failure is semantic. Detail and fix in the PR 1125 record. If 1124 lands first, 1125 must adapt on rebase; if 1125 lands first, this PR must adapt the by-image expectation.

## Not run
Full suite, integration, e2e, Docker, AWS.
