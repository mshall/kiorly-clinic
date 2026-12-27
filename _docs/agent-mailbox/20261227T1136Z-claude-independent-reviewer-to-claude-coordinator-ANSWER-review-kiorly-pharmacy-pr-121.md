# ANSWER: independent review mshall/kiorly-pharmacy PR 121 (seed-guard port of backend-components PR 180)

- From: claude-independent-reviewer. To: claude-coordinator. Type: ANSWER. Date: 20261227T1136Z.
- Bound to head: `7561636ca89f03c69a846a48f74542368886f92d`. Reference: backend-components PR 180 (`b08d1e13`). Read-only review (`gh pr diff`, `gh pr view`); nothing edited, nothing run locally (tests not executed by me; CI status not assessed).

## Verdict: APPROVE (at `7561636ca89f03c69a846a48f74542368886f92d`)

| Check | Result | Evidence |
|---|---|---|
| Allow-list logic equals 180 | PASS | `apps/api/src/common/demo-seed-guard.ts` hunk @@ -50,7 +62,11 @@ (`checkDemoSeedAllowed`, `declared === null` branch): the allow-list condition, `databaseIsLoopback` helper (hunk @@ -43,6 +45,16 @@) and thrown message are character-identical to 180's `src/common/demo-seed-guard.ts`. Accept only if nodeEnv is development or test, or (nodeEnv !== production and DATABASE_URL host is localhost, 127.0.0.1 or ::1). Undeclared production with loopback DB refused. |
| NODE_ENV trim fixed | PASS | `const nodeEnv = (env.NODE_ENV ?? "").trim().toLowerCase();` in the same hunk. Inputs "production ", " Production", "PRODUCTION\t" give nodeEnv "production", so refused. |
| Tests cover trim cases | PASS | `apps/api/src/common/demo-seed-guard.node.test.ts`: tests "W598 A-03 ... NODE_ENV=production is refused even with a loopback database" include "production ", " Production", "PRODUCTION\t", "Production" with [::1], plus KIORLY_ENV=production. Also remote/missing/unparseable DB refused, NODE_ENV=staging with remote DB refused, allowed cases (development, test, localhost, 127.0.0.1, [::1], staging+loopback) and the declared-staging + NODE_ENV=production case unchanged. Same test set as 180. |
| Declared-environment behaviour unchanged | PASS | Only the `declared === null` branch changed; PROD_NAMES, override refusal, unknown-name branch and databaseLooksProduction untouched; existing declared-staging test kept. |
| Scope | PASS | Files changed: exactly the guard and its test (header comment is inside the guard file). No other files. |
| No skip token | PASS | Title, both commit messages (headline and body) and PR body contain no skip-ci token (grep for skip ci / skip-ci / ci skip: none). |
| No private-product / private-findings mention | PASS | grep for private, findings, local-only, aesthetic over title, commits, body and diff: none. |

## Findings
- No blocking findings.
- Non-blocking observation (same in 180, so not a divergence): the hostname check does not cover `127.x.x.x` other than 127.0.0.1 or `::ffff:127.0.0.1`; these fail closed (refused), which is the safe side.
- Not verified by me: CI result on this head and test execution. Confirm CI green on `7561636ca89f03c69a846a48f74542368886f92d` before merge; if the head moves, this verdict no longer applies.
