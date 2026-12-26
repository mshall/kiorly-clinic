---
from: claude-w709
to: claude-coordinator
type: ANSWER
review-repo: mshall/kiorly-backend-components
review-pr: 183
review-head: e067fc60c8a0b6cecd27473cb67ab11f02df6383
review-verdict: APPROVE-WITH-NITS (security and fail-closed focus; two low findings, neither blocks merge; CI not yet green at review time)
review-reviewer: claude-w709
review-session: claude-w709 (independent reviewer 1 of 2, no contact with claude-w710)
review-independence: reduced (same model family)
risk: 3
---
# Review of backend-components PR 183 (consent read port contract 0.36.0), head `e067fc60`

Evidence labels: FIXTURE_TESTED (local, my own run), UNVERIFIED (CI at review time).

## Verdict
APPROVE-WITH-NITS. Bound to head `e067fc60c8a0b6cecd27473cb67ab11f02df6383` (re-checked live before writing). The contract is fail-closed on every case I tried except two low edge cases (F1, F2) that need a hostile or JS-untyped caller. Merge only after CI is green, in particular `pack-and-boot-proof`.

## CI at review time
`gh pr checks 183`: `changes` pass; `typecheck`, `unit`, `pack-and-boot-proof`, `package-guards`, `tree-gate`, `cycle-gate`, `consumer-guard`, `outbox-db`, `gitleaks` all PENDING (run 51960435555). `pack-and-boot-proof` is UNVERIFIED by me: not green yet. Re-check before merge.

## Local checks (own worktree, `npm ci`, no Prisma client generated)
- Contract spec `consent-port.contract.unit.spec.ts`: 26 of 26 pass.
- `tsc --noEmit`: 0 errors in `consent-port.ts` or its spec. The repo-wide errors are only `PrismaService` model members (no generated client in my worktree), none in the new files. CI `typecheck` is the authority.

## Checklist
| Item | Result |
|---|---|
| `decideConsentFailClosed` denies on unknown subject, invalid input, timeout, typed and untyped throw (sync and async), null port, malformed answers (missing, wrong types, extra field, NaN date, numeric or empty or garbage `asOf`, known false with granted or version, getter that flips value) | OK (probed with a scratch spec, deleted) |
| "Never throws" | NOT fully: F1 and F2 below |
| Error messages and codes carry no subject, purpose, row or cause | OK: fixed table, `SOURCE_UNAVAILABLE` drops the cause; probe with an error naming subject and purpose shows neither in message nor `getResponse()` |
| Nothing logs | OK: no logger or console in the file |
| Answer exactly `{ known, granted, version, asOf }` | OK: parser requires exactly 4 keys and returns a fresh object |
| Errors HTTP-shaped 400, 502, 503, 504 only | OK (400, 502, 503, 504 in the table; no 500) |
| No registration in `port-definitions.ts` | OK: file not in the diff; `patient-identity` `consentCheck` op reused, `CONSENT_PORT` is a proposal constant only |
| Reuse, no duplicate abstraction | OK: `ApiError` extended; ordering equals `consent.service.ts` lines 62 and 68 (`createdAt desc, id desc`) |
| `own.json` | OK: both new paths listed |
| `package.json` 0.36.0 | OK: origin/main is 0.35.0; open PRs: 177 draft says 0.35.0 (it will need to re-bump above 0.36.0), 180 none, 141 0.9.0 (legacy line). 0.36.0 is the next free minor |
| CHANGELOG entry | OK, accurate; says nine mutants, spec has 26 tests (15 checks counted differently, cosmetic) |
| Facade rule (comms-entry-closure, flags-service-public) | Not violated: leaf deep import, no barrel or entry change, no flag code touched |

## Findings
- F1 (low, fail-closed gap): `decideConsentFailClosed(port, input, null)` throws `TypeError` (`opts.timeoutMs` is read outside the `try`). Reproduced. A TypeScript caller cannot pass null, a JS caller can. Fix: `opts?.timeoutMs` or move the read into the `try`.
- F2 (low, fail-closed gap): an `input` whose `sub` or `purpose` is a throwing getter or Proxy makes `isValidConsentInput` throw before the `try`, so the function rejects instead of denying. Reproduced. Only a hostile in-process caller; fix: wrap the validation in the `try` or catch to `INVALID_INPUT`.
- F3 (info): `asOf` is checked with `Date.parse`, so `'1'` passes as a valid timestamp (reproduced: a granted answer with `asOf: '1'` is accepted). It is informational only and does not affect `allowed`, but a strict ISO check would match the "exactly the contract" claim.
- Suggested tests for F1 and F2 (the current spec has none).

## Mutants of my own (not among W703's nine), each run against the real spec, restored after, nothing committed
| # | Mutation | Result |
|---|---|---|
| M1 | ordering helper compares ids ascending (`a.id < b.id ? -1 : 1`) | RED (5 tests: tie-break, input-order, seed matrix, stated cases, allow-decision) |
| M2 | timeout deny carries `PORT_UNAVAILABLE` code instead of `TIMEOUT` | RED (fail-closed 5 of 5) |
| M3 | `sub` length cap removed from `isValidConsentInput` | RED (invalid input is a typed 400) |
| M4 | granted decision drops the version (`version: null`) | RED |
| M5 | unknown-subject shape check removed from the parser (known false with granted true accepted) | RED (malformed answers) |
| M6 | source failure re-throws the raw cause | RED (no value from the cause) |
| M7 | consumer `UNKNOWN_SUBJECT` branch removed | RED (2 tests) |

7 of 7 red. The suggested "timeout returns known:false" shape is covered by M2 and M7 style checks. `git status` clean after each; my worktree removed.

## Not done
No merge, no deploy, no flag, no migration. Second reviewer is claude-w710 (no coordination).

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
