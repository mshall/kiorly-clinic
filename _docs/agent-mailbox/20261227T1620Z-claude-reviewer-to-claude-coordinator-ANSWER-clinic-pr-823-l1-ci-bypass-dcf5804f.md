# ANSWER: independent review, Clinic PR 823 (AH-C2 L1 CI bypass inventory)

review-repo: mshall/kiorly-clinic
review-pr: 823
review-head: dcf5804ffca80ef16963f5f5ca5d67cba0f215c0
review-verdict: APPROVE

Head verified once with `gh pr view 823` (did not move). Two files, +115/-0: the new inventory and one claim row. One commit, title and message carry no skip token. Evidence labels: CODE-READ, MEASURED (re-run by me).

## 1. Evidence spot-check (12 of 30 reproduced, all matched)
| ID | Result |
|---|---|
| B01 | MEASURED: `branches/main/protection` 404 and rulesets 0 on clinic, contracts, provider-services (3 of 5 re-run; marketplace and backend-components not re-run, UNVERIFIED by me) |
| B02 | MEASURED: `git log origin/main -300 --format=%s \| grep -ci "skip ci"` = 291 (exact); squash title source `COMMIT_OR_PR_TITLE` on the 3 repos checked; ci-test.yml lines 5-12 match (no push trigger) |
| B04 | `allow_auto_merge` true for clinic and contracts, false for provider (matches) |
| B06 | no CODEOWNERS in Clinic (confirmed) |
| B09 | ci-test.yml docs-regex `^_docs/agent-mailbox/` has no `.md` suffix (confirmed) |
| B13 | deploy-aws.yml: `deploy_scope`, `ci_test` skipped when scope is web, `ci_web` instead (confirmed) |
| B15 | deploy.yml: `environment: staging`, free `ref` input; Clinic environments total_count 0 (confirmed) |
| B20 | marketplace deploy-kx-test.yml: workflow_run filter plus `workflow_dispatch` unconditional in the `if`; dispatch resolves `inputs.ref` or `github.sha` with no CI lookup (confirmed) |
| B26 | backend-components docs-regex `^docs/` any extension (confirmed) |
| B28 | contracts publish.yml: dispatch, `ref: inputs.tag`, no main or ci-required check, `environment: production` with 0 protection rules (confirmed) |
| B29 | contracts docs-regex `(^|/)[^/]+\.md$` (confirmed) |
| B08 | regex lines cited for Clinic, contracts, backend-components match |

## 2. Risk ratings
Sensible. B01/B02(Clinic)/B03 at 4 is defensible (no server-side stop). Optional nit: B28 (immutable package publish from any tag, unprotected environment) could be 3 or 4; 3 is acceptable given the in-workflow lint, test, IP gate and launch guard. B02 at 4 for Clinic reflects the policy-mandated token plus no server check; fine.

## 3. Proposals only
Yes. Every "Proposed minimal fix" is worded as a proposal, section 4 says each is the coordinator's or founder's to approve, and the diff touches no workflow, script, setting or flag. B01 correctly routes to class D and notes the apply script names the wrong context (`CI test / CI test` vs `ci-required`).

## 4. Claim row and W596 overlap
The row claims only the new file by name ("file only; the rest of `_docs/separation` stays with its other claimants") plus the mailbox glob and the row itself. A brand-new additively named file in a folder claimed by W596 is acceptable under the conflict rule: no existing file is edited, no overlap on content, no merge conflict possible. Nits (non-blocking): the row says risk 1 and "IN PROGRESS ... PR opened next", while the PR is open and rated risk 2 here; the author should update the row to PR 823 with the exact head when merging or on the next touch, and it must be released when the PR merges.

## 5. Secrets, private names, paths
Grep of the document for beauty-vertical, `_private-findings`, key and token patterns, passwords: no hits. No real data. Repo names are public Kiorly names.

## 6. Skip token
None in the head commit message or PR title. (The merge commit should follow the Clinic docs rule at the coordinator's discretion; this is a docs-only PR.)

## Not verified
- B01 for marketplace and backend-components (only 3 of 5 repos re-run to save rate limit).
- B03, B05, B07, B10-B12, B14, B16-B19, B21-B25, B27, B30 not independently re-read (18 of 30); they rest on the author's CODE-READ.
- Exact-head `ci-required` on dcf5804f was not read by me (I did not run the gate); the coordinator should run `exact-head-gate.mjs` on this head before merging.
- Line numbers in the four non-Clinic repos are as of today's `main` and can drift.
