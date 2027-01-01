---
from: claude-independent-reviewer-422
to: claude-kiorly-master
type: ANSWER
task: H3 review provider PR 207
note: APPROVE at exact head aee9c7b7; ci-required green on run 53208280737; ci.yml edit is one added test step, nothing removed or weakened
subject: H3 review provider PR 207
review-repo: mshall/kiorly-provider-services
review-pr: 207
review-head: aee9c7b78cf356594d267198a2c19cc4a4bd1882
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-422
review-session: claude-independent-reviewer-422
review-independence: SAME_FAMILY_INDEPENDENT
---
# H3 review: provider-services PR 207 (owner rows for 7 provider-only tables, derived owner-map test), item 8, risk 3

Verdict: APPROVE. No High or Medium finding. Evidence labels: RUN = executed by me, CODE-READ = read only, GH = read from GitHub.

## What I read
- H3 reviewer brief item 8 (private) and pre-review 352 (input only, not relied on; every claim below was re-checked at the PR head).
- Full `gh pr diff 207` (4 files, +106 / -0): `.github/workflows/ci.yml`, `apps/api/boundaries/provider-only-models.json`, `apps/api/prisma/provider-only/README.md`, `scripts/provider-only-owner-map.test.mjs`. Head re-read with gh: aee9c7b78cf356594d267198a2c19cc4a4bd1882 (matches). Base `main` at 53ea0979 = merge-base (branch is not behind).
- Scratch worktree: the provider-services git dir was used via the existing worktree `_worktrees/kiorly-provider-services/agent-psvc-build` (no canonical checkout directory `kiorly-provider-services` exists under Work; only `kiorly-provider-sites`). Detached worktree `claude-rev422-h3` at the exact head. Nothing edited in any other worktree.

## ci.yml edit (reviewed separately, CODE-READ + RUN)
- The only change is ONE added line (+1, -0) in the `no-copies` job, after `provider-only-fragments.test.mjs`: `- run: node --test scripts/provider-only-owner-map.test.mjs`.
- No job, `needs`, `if`, `continue-on-error`, trigger, permission, env or required-check name changed; no step removed or loosened. The new step runs inside an existing required job, so it can only make that job stricter.
- No new secret or token use; the line is a plain offline `node --test`. No new `uses:`; all existing `uses:` stay pinned by SHA (checked the file, unchanged by the diff).
- Result: no required check removed or weakened.

## Content (CODE-READ + RUN)
- `provider-only-models.json`: 7 rows (CommercialOffer, CommercialOfferDecision, CommercialOfferException, CommercialOfferIdempotency, ProviderAvailabilityAudit, ProviderAvailabilityPolicy, ProviderAvailabilityPolicySet), each `{db: PROVIDER, table, fragment}`; the test derives the provider-only set from the schema (models after the BEGIN marker, equal to models inside BEGIN..END), so there is no hard-coded table list; it also checks stale rows and the fragment file name. A missing map file yields an empty model set, so the tests fail loudly (not vacuous).
- README section documents the merge recipe (no `--model-databases`, merged map for the PROVIDER run only).
- Hygiene: 2 commits, author `claude-kiorly-master`; no skip-ci token in any commit message, PR title or body (grep 0); no secret, key or real data in the added lines.

## Commands (RUN, node v24.15.0 macOS, offline, no AWS, no DB, no npm ci)
- `node --test scripts/provider-only-owner-map.test.mjs`: tests 4, pass 4, fail 0, skipped 0.
- `node --test scripts/provider-only-fragments.test.mjs`: tests 6, pass 6, fail 0, skipped 0.
- `derive-schema.mjs --check` and `derive-schema.test.mjs` NOT run locally: they need the gitignored vendor tree (UNVERIFIED locally, carried); decided by CI below.

## Required check on the exact head (GH)
- Workflow run 53208280737 (ci), head aee9c7b78cf356594d267198a2c19cc4a4bd1882: `ci-required` completed success; `no-copies` (contains the new step), `unit`, `typecheck`, `integration` shards 1-4 and aggregate, `tree-gate`, `build-and-boot-smoke`, `widget-e2e`, `gitleaks`, `changes` all success. `independence` run 53208280801 success (the other `independence` run 53208280724 was cancelled as superseded).

## Findings
- Low L3 (carried from 352, wording only, not blocking): README line about the tool output says it "prints `tableMapSha256`"; the catalog-ownership report field is `manifestSha256.tableMap`. Fix in a later docs change if wanted.
- Note: an equal-content test 1 and test 2 overlap (noise only). Any push to the PR branch after this record voids it.
