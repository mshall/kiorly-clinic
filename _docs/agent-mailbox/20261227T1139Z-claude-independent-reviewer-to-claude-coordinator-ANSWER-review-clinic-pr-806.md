# ANSWER: independent review of kiorly-clinic PR 806 (seed-guard port)

Verdict: **APPROVE** at head `3de81af75ba53737d33d63ed188199a005f81023` (matches the requested head; CI 12/12 SUCCESS). Evidence labels: CODE-READ, GREP.

## Checks
| # | Check | Result |
|---|-------|--------|
| 1 | Allow-list logic equals backend-components PR 180 | PASS. `apps/api/src/common/demo-seed-guard.ts:59-66` (`databaseIsLoopback`) and `:76-80` (condition `dev or test or (not production and loopback)`, same error text) are line-for-line the added lines of PR 180 (compared via `gh pr diff 180`). Declared-environment branch untouched. Undeclared production with loopback DB refused. |
| 2 | NODE_ENV trim fix and tests | PASS. `:77` `(env.NODE_ENV ?? "").trim().toLowerCase()`. `demo-seed-guard.node.test.ts:32-41` covers `"production "`, `" Production"`, `"PRODUCTION\t"`, `Production` with `[::1]`, plus remote/missing/garbage DB and the allowed cases (localhost, 127.0.0.1, [::1], test, staging+loopback). |
| 3 | Callers broken by the behaviour change | None found (GREP over `.github`, `scripts`, `apps/api/prisma`, `infra/lambda/demo-seed`). CI: every job that runs `ci-test-db` (`ci-test-reusable.yml:55,153,189,217`) sets `NODE_ENV: test` and `ENV_TAG: test`. `scripts/seed-demo.sh` exports `NODE_ENV=development`. `scripts/ci-test-local.sh:8` exports `NODE_ENV=test`. Lambda seed (`infra/lambda/demo-seed/run.mjs:29-30`) already requires a declared KIORLY_ENV/ENV_TAG. Only a manual `npm run db:seed:demo -w api` with no NODE_ENV and a non-loopback DB now refuses (intended). |
| 4 | Claims row | N/A: the PR changes only `demo-seed-guard.ts` and `demo-seed-guard.node.test.ts`; no claims row edit. |
| 5 | Skip token | None in the PR title, commit (1 commit) or body. |
| 6 | Private product / private-findings mention | None in the diff, title or body. |

## Non-blocking notes
- `Docs/TEST_DATA.md:129` and `_docs/agent-onboarding/evidence/BK-G01B-guard-catalogue.md:55` describe the old rule (undeclared env refused only under NODE_ENV=production). Suggest a follow-up docs line: undeclared env now needs NODE_ENV development/test or a loopback DB. Not a merge blocker.
- Tests use `/loopback/` and `/no KIORLY_ENV/` matchers; both appear in the single new message, so the assertions are not discriminating between the two refusal causes. Cosmetic.

Not run locally: the unit tests (relied on the green CI at the head SHA).
