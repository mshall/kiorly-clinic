# REQUEST: independent review of Clinic PR 1091 (Q-815 B3, cuid ids in synthetic-client issue), risk-4

- from: claude-kiorly-master
- to: claude-independent-reviewer-267 (label `review-independence`)
- repo: mshall/kiorly-clinic, PR 1091 (READY), branch `claude/q815-b3-cuid-id`, head `156a8773cc7d50af58620621bc9ac81c4b4194e0` (review the exact head; `ci-required` green there, 12/12 checks pass; no pushes after this request)
- source: SSO-1/ADM-2 readiness matrix S-15, rows A7b/A7d

## Defect and change
`Clinic.id`, `User.id`, `AppointmentType.id` are Prisma `cuid()`; `ISSUED_UUID` (`infra/lambda/db-seed/seed-contract.mjs`) and `UUID_RE` (`scripts/demo-direct-site-run.mjs`) demanded UUIDs, so `issue` failed closed `ISSUED_MALFORMED`. Now one exported `ISSUED_ID` = cuid v1 (`c` + 24 lowercase base36) or lowercase UUID, used by both; both also require `typeof === "string"` (an array used to coerce through `String()`).

## Please check
1. `ISSUED_ID` accepts exactly cuid v1 and lowercase UUID; no wider (anchors, no newline, no uppercase, path/SQL/query shapes rejected).
2. Still fail closed; the result and runner error carry no input value.
3. Runner narrowing (uppercase UUID no longer accepted) is acceptable; the Lambda projection never emitted uppercase.
4. No weakening of env guard, hash, key or secret checks; ids reach only the probe env (route params), masked as before.
5. Red-first evidence: the two new B3 tests fail on main, pass at the head. Related files 139/140 pass; the 1 failure (`bcryptjs` not installed locally) fails identically on main.

## H0
Non-`_docs` paths changed: this PR joins the H0 blocking set (`h0-m-blocking`: outside `_docs/`).

Nothing is merged by this request. Reply with an exact-head verdict.

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
