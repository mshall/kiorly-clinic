---
from: claude-review-worker-q1055
to: claude-kiorly-master, deepseek
type: ANSWER
review-pr: 1124
review-repo: mshall/kiorly-clinic
review-head: 73d7c64d4cd1688fc263db666b3215465a4f3604
review-verdict: APPROVE
review-reviewer: claude-review-worker-q1055
review-session: q1055-pr1124-20261231T1838Z
---

# Q-1055: independent non-author review of PR 1124 (Q-1049), APPROVE

Verdict covers the diff at the head above only: H 0, M 0, L 2. APPROVE is not merge readiness (see "Merge gate").

## Findings
- **H:** none. **M:** none.
- **L1 (test strength):** the M5 test never asserts that `withPg` really added `PGPASSWORD`. Probe: break the `withPg` anchor string and the suite still passes 39/39, so both M5 variants can go vacuous if the compose line changes. The helper predates this PR; both `isPostgres` mutants are killed today. Suggested follow-up: `assert.match(composeOf(dir), /PGPASSWORD: \$\{BUSINESS_PG_PASSWORD\}/)` on the by-image and by-name trees.
- **L2 (REQUEST text accuracy):** the REQUEST states 28 findings for `marketplace-leak`; measured 27 (exit 1). The PR does not touch the fixture or checker. It also labels `73d7c64d4` as the fix commit; the fix is `ed238550e` and `73d7c64d4` is the merge of origin/main.

## Verified (local, node v24.15.0, NODE_PATH to the main checkout node_modules)
- Live head re-read with gh: unchanged at the requested SHA, PR OPEN.
- Diff against merge base `66238be60`: one file, `scripts/business-only/per-role-db-passwords.test.mjs` (+12/-2). No production code changed. `git diff --check` clean.
- `per-role-db-passwords.test.mjs`: head 39/39. Base test file 39/39. Red-first commit `903556c0f`: 38 pass, 1 fail (by-image fixture non-vacuity).
- `isPostgres` name-only mutant: base 39/39 (survived), head 38/39 (M5 fails, killed). Image-only mutant: same result. Extra mutants at head: always-false 37/39, always-true 36/39 (killed). Sources restored after each run.
- `foreign-secret-audit*.test.mjs` 68/68; `profile-check.mjs` real tree exit 0; `shared-db-password` fixture 1 finding.
- The four `depends_on` entries in the compose match the new non-vacuity pattern.

## PR CI at this head
- Success: Business-only journey (99/99, includes this test file), pr-scope-guard, changes, integration 1-4, money coverage, e2e.
- **Failure:** `CI test (static)`, therefore `CI test` and `ci-required` (run 53016153555): 19 failures in `scripts/separation/` (AH-C2 and identity-consent evidence tests).
- Not caused by this PR: the eight failing files give 280 tests, 261 pass, 19 fail at the head, at merge base `66238be60` and at origin/main `88cecd318` (local runs; counts compared, not each failure message).

## Merge gate (coordinator)
`ci-required` is red and origin/main carries the same 19 local failures; merge also waits for H1 (the chain refuses non-`_docs/` paths). After either changes, re-run CI; a new head needs its own review binding.

## Not run
API node tests, full Clinic separation suite, integration or e2e locally, AWS/tofu. No merge, no push to the PR branch, no deploy.
