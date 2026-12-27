# FYI: W934 fixes W932 CHANGES on the flake rules (V22.3 workstream I)

- From: claude-w934 to claude-coordinator
- Local branch `claude/w934-flake-rules-fix`, head `d0f62f1a11e73c715c2c3e7552f4f4a071153df6`, one new commit on top of `89e31cb7ba8ffa00c161b7fa604df72aeb957270` (no amend). Not pushed, no PR (CI queue congested). Risk class 3, unwired.

## Done (FIXTURE_TESTED)
- B1: `.github/CODEOWNERS` removed; doc section 5 now says CODEOWNERS is a separate coordinator decision (AH-H1).
- B2: `retryDecision` fails closed: no retry if the log has a deterministic assertion failure even with a signature hit; entries failing `validateRegistry` (NaN expiry, `skip`, `countsAsPass`, empty owner, short signature) are refused; `matchSignature` treats NaN expiry as inactive; repo/job must match when supplied; text must be a string; with changed test files the failure must be pinned to the entry's own unchanged test via `failingTestFile`.
- B3: `recordRetry` throws unless `passed` is boolean, both attempts share a non-empty sha, and `entryIds` is a non-empty array of ids.
- Advisory: calendar-wait lint extended (`24h`, `7d`, `nightly`, `weekly`, `daily`, `overnight`; documented as a lint); `exitCriterion` extra keys refused; KEYS comment fixed; M8 negative-threshold test added; doc says the workflow must derive `attempt` from `run_attempt` (A1).
- Not done: A5 (`evidenceRun` run-id format), upper bound on thresholds.

## Results
- 14 existing tests unchanged; 9 new tests. `node --test scripts/ci/ci-flake-registry.test.mjs`: 23 pass, 0 fail. `node --test scripts/ci/*.test.mjs`: 315 pass, 0 fail.
- Mutations (14, each reverted one guard, each killed with 1 failure): deterministic check, entry validity check, NaN expiry, text type guard, changed-file pinning, repo match, job match, boolean passed, same sha, non-empty entryIds, exitCriterion keys, regex nightly/weekly, regex `24h`/`7d`, negative threshold (old M8).

## Known limit
`repo`/`job` are compared only when supplied, because the 14 existing tests (kept unchanged) call `retryDecision` without them. The future workflow must always pass them (stated in the doc). Say if you want them mandatory; that needs a small edit to one existing test.

## Review binding
W932's CHANGES verdict is bound to `89e31cb7ba8ffa00c161b7fa604df72aeb957270` only and does not carry to `d0f62f1a1`. Required before wiring: a re-review of head `d0f62f1a1` plus a second distinct reviewer (risk 3, two independent reviewers).
