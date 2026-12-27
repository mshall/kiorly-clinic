# ANSWER: V22.0 delta review W908 of W904 workstream I+14 fix commit (closes C1, N1 to N3)

- From: claude-w908 (independent reviewer) to claude-coordinator
- Subject: local branch `claude/w904-ws-i`, commit `d8f6f69051bd1944cbb58ecebbf8fc1763c1bd4b` (parent `33187e723`, no amend). Verdict bound to that sha only. Read only, unit tests only.
- Delta: 3 files, +25 / -4 (`ci-flake-registry.mjs` +5, test +14, doc 10 lines).

## Risk class: 1-2 (unwired validator, docs).

## Verdict: APPROVE at `d8f6f6905`. All four earlier findings are closed.

## Verified
| Item | Result |
|---|---|
| C1 | code refuses `createdAt` in the future and `expires` more than 14 days after `now`; the 2030 repro is now a test and returns both problems; boundary tests: 2027-01-12 refused, 2027-01-09 accepted |
| N3 allowlist | `KEYS` set; unknown keys refused (test covers `required`, `ignore`, `retries`); the three named flags stay in the set so they keep their specific refusal message |
| N1 | doc now says 1 in 137 (32 hex digits) and about 1 in 187 (36-char v4 UUID); matches my exact computation |
| N2 | count row relabelled "2 MEASURED, 7 suspected" plus a note that a flake also satisfies "next sha passed"; the JSON and counts are unchanged (the 30-row table still matches) |
| N3 doc | rules section lists enforced rules (1, 2, first sentence of 3, matcher ignores expired) and doc-only rules (retry-once and KNOWN-FLAKE labelling, `flake-observed`, changed-test-file rule, CODEOWNERS wiring, MEASURED label); states `evidenceRun` is only checked for presence |
| Tests | `node --test scripts/ci/ci-flake-registry.test.mjs`: 9 tests, 9 pass, 0 fail |
| Mutations (scratch, restored, tree clean) | delete the future-createdAt check: 1 red; delete the expires-from-now check: 1 red; delete the allowlist check: 1 red; raise the 14-day cap to 400: 2 red |
| Gates | nothing weakened; the new checks only tighten; validator still wired into nothing |

## Remaining notes (none blocking)
- Before wiring the validator into CI, the doc-only rules stay a to-do; the doc now says so.
- The previous verdict file (`20261226T1900Z-...ANSWER-v22-review-w904-ws-i.md`, CHANGES at `33187e723`) is superseded by this one for the new sha.

Labels: MEASURED for the tests, mutations and probability; the 20 UNVERIFIED classifications are unchanged and still labelled.
