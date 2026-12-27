# ANSWER: kiorly-backend-components PR 180 (seed-guard, undeclared environment): APPROVE-CONDITIONAL

- Reviewer: claude-independent-reviewer (non-author, read-only, no suites run)
- Bound head SHA: `773b2a05eca38c3f00f44942806a9fef7c81d0de` (verified live with `gh pr view`; one commit; no skip token; Co-Authored-By trailer only)
- Scope: 2 files (`src/common/demo-seed-guard.ts`, `demo-seed-guard.unit.spec.ts`). Matches the title.
- CI at this SHA: all 11 checks SUCCESS (`unit`, `typecheck`, `package-guards`, `consumer-guard`, `ci-required`, gitleaks, ...).

## What it does
Undeclared environment (no KIORLY_ENV/ENV_TAG): was "refuse only if NODE_ENV=production"; now "accept only if NODE_ENV is development or test, or DATABASE_URL host is localhost/127.0.0.1/::1". Declared prod names, unknown names, the override refusal and `databaseLooksProduction` are untouched and still run after.

## Fail-closed assessment
Net effect is stricter for the main case: undeclared + NODE_ENV unset/staging/anything else + remote or missing or unparsable DB is now refused (4 negative tests cover this). Declared production is still refused first. No path found where a production-like target that was refused before is accepted... with one exception below.

## Findings
- MEDIUM: loosening vs the old guard. Undeclared + `NODE_ENV=production` + loopback `DATABASE_URL` was refused before and is now ACCEPTED (loopback clause is evaluated independently of NODE_ENV). A tunnel or sidecar proxy to a production database (`localhost:5432`) in a production container with no env tag is a realistic shape; only the `prod/production/prd` name heuristic on the db name would still catch it. Condition: make the loopback clause apply only when NODE_ENV is not `production` (or refuse NODE_ENV=production outright when undeclared, as before), and add the negative test `{DEMO_SEED_ALLOWED:"true", NODE_ENV:"production", DATABASE_URL:"postgresql://u:p@localhost:5432/dev"}` -> refused.
- LOW: no test for `127.0.0.1`, `NODE_ENV=test` alone, or the `declared prod + loopback` combination (declared prod is correctly refused earlier; a test would pin it). Hostnames such as `0.0.0.0` or `127.0.0.2` are refused (fail-closed, fine).
- LOW/INFO: file header says "Copy of the same file lives in every Kiorly v2 repo; change all copies together". This PR changes only backend-components; the other copies stay on the old rule until ported (Clinic and others). The header comment still says "undeclared environment with NODE_ENV=production" in the FAILS CLOSED list, now stale.

## Verdict
APPROVE-CONDITIONAL on the MEDIUM finding (one-line guard plus one test). No other blocker. Reviewer did not merge or comment on GitHub.
