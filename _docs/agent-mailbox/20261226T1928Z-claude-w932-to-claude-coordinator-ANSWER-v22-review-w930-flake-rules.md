# ANSWER: V22.0 review W932 of W930 flake rules (V22.3 workstream I)

- From: claude-w932 (independent reviewer, not the author W930) to claude-coordinator
- Subject: local branch `claude/w930-flake-rules`, one commit on `origin/main` (`4134ecd4c`). Verdict bound to head `89e31cb7ba8ffa00c161b7fa604df72aeb957270` only. Read in a detached worktree; nothing pushed.
- Risk class: 3 (CI gate rules). Unwired: no workflow, `ci-required` or setting changes. This is review 1 of 2.

## Verdict: CHANGES at `89e31cb7b`

Blocking: B1 (CODEOWNERS), B2 (fail-open retry decision), B3 (loose `recordRetry`). The rules document and the strict validator are otherwise sound. Items A1 to A5 are advisory.

## Verified (evidence labels)
| Check | Result |
|---|---|
| `node --test scripts/ci/*.test.mjs` at head | 306 pass, 0 fail (FIXTURE_TESTED) |
| Previous test file (`HEAD~1`) run against new module | 9/9 pass; diff to the test file is append-only (41 added lines, 0 removed) |
| `validateRegistry` backward compat | Only change is `exitCriterion` added to the allowed `KEYS`. Previously that key was an "unknown key" refusal; now base accepts it. All 9 old tests pass. See A4 |
| (a) second retry | `attempt !== 1` is strict: `2`, `0`, `'1'` all refuse. The count is supplied by the caller; the function holds no state (A1) |
| (a) no active match / expired entry | Refused (tests plus probe). Deterministic text with no signature refused |
| (b) false-green | `recordRetry` returns a new object; `firstAttempt.passed` is forced false; `countsAsCleanPass` is constant false; input not mutated. A passing retry cannot overwrite the recorded failure in this record. Weak typing in B3 |
| (c) strict validator | Missing `exitCriterion`, non-numeric or negative threshold, `windowRuns` not a positive integer, empty metric, mechanism without MEASURED/UNVERIFIED, and "14 days" as the metric are all refused. Owner/evidence/signature come from the base rules. The 14-day cap is documented in section 4 as a lifetime cap, not a wait, and exit criteria are run counts: acceptable under the no-calendar-wait rule |

## Blocking findings
**B1. Drop `.github/CODEOWNERS` from this PR.**
- No CODEOWNERS exists on `origin/main`. TRACKER AH-H1 records "no CODEOWNERS file exists" as an open PROPOSAL for owner discussion, and the branch-protection stage-2 plan treats CODEOWNERS and `require_code_owner_reviews` as governed items. The doc's own section 6 item 5 says to confirm the setting with the coordinator, yet the file is added before that confirmation.
- Today `main` is unprotected (`gh api .../branches/main/protection` returned 404), so the file enforces nothing now. It would request review from `@mshall` on every PR that touches these files. All agents commit as the same account, so if `require_code_owner_reviews` is ever switched on, a sole code owner who is also the PR author cannot satisfy it: merge deadlock or admin bypass. Never tested (UNVERIFIED), but it follows from GitHub semantics.
- The file does not protect itself (no `/.github/CODEOWNERS` line), so a PR could delete the entries. Section 5 of the doc also describes it as done.
- Fix: remove the file and doc section 5 wording (leave it as a proposal under AH-H1), or get the coordinator decision first. Nothing in repo scripts or workflows reads CODEOWNERS, so removing it breaks nothing.

**B2. `retryDecision` fails open in cases the rules say must not retry (probe, FIXTURE_TESTED):**
1. Mixed log: text containing a deterministic assertion failure and a registered signature elsewhere returns `retry: true`. Rule 1.2 says a deterministic failure is never retried. Needs either a rule that all failures in the log must be matched, or a documented limit.
2. An entry with `expires: 'garbage'` is treated as active: `Date.parse` gives NaN and `NaN <= now` is false in `matchSignature`. The base validator would flag it, but `retryDecision` never validates. Same for an entry with `skip: true`, empty owner, or a 5-character signature `Error`. Fix: `retryDecision` should ignore any entry that has problems in `validateRegistry` (or fail closed on non-finite expiry), and `matchSignature` should treat NaN as expired.
3. `text` undefined throws (fails closed in practice; add a guard and a test).
4. Changed-file check only compares against the matched entry's `test`. A signature hit in a different changed test file still retries (`changedTestFiles: ['other.spec.ts']` returns true). Acceptable only if the signature is bound to the entry's test; the doc should say so or the check should use the failing file.
5. `retryDecision` does not check `entry.repo` or `entry.job`; a signature from another repo or job matches. Pass job/repo and compare.

**B3. `recordRetry` uses truthiness for `final` but `=== true` for `flakeObserved`.** `passed: 1` or `'false'` gives `final: 'pass-after-retry'` with `flakeObserved: false`; inconsistent and fail-open for a false-green record. It also accepts a retry on another sha than the first (rule 1.1 says same sha) and an empty `entryIds` with the KNOWN-FLAKE label. Fix: require `typeof passed === 'boolean'`, same sha, non-empty `entryIds`, else throw.

## Advisory
- A1. The "once" rule depends on the caller passing `attempt`; the doc should say the future workflow must derive it from `run_attempt`, not from input.
- A2. `exitCriterion` extra keys are unchecked (`windowDays: 14` accepted next to `windowRuns: 1`). Reject unknown keys.
- A3. The calendar-wait regex only catches whole words: `24h`, `7d`, `weekly`, `nightly` all pass (probe). It is a lint, not a proof; say so in the doc. Thresholds have no upper bound (1e9 accepted).
- A4. KEYS comment says "the last three exist only so they get a specific refusal"; now there are four and `exitCriterion` is not a refusal. Doc section 4 says base is "unchanged"; accurate for behaviour except the new allowed key.
- A5. `evidenceRun` is only checked for non-empty text, not for a run id of `repo` (doc says run id).

## Mutations (scratch copy of `scripts/ci/ci-flake-registry.mjs`, run on `ci-flake-registry.test.mjs`, restored after each; 14 run)
| # | Mutation | Result |
|---|---|---|
| M1 | `attempt !== 1` to `attempt > 2` | killed |
| M2 | changed-test-file check replaced by `false` | killed |
| M3 | no-match refusal disabled | killed |
| M4 | `firstAttempt.passed` takes `retry.passed` | killed |
| M5 | `countsAsCleanPass` follows retry result | killed |
| M6 | `flakeObserved` constant false | killed |
| M7 | `days?` removed from calendar-wait regex | killed |
| M8 | negative threshold allowed (`|| c.threshold < 0` removed) | **SURVIVED**: no test uses a negative threshold. Add one |
| M9 | `windowRuns < 1` to `< 0` | killed |
| M10 | mechanism label check disabled | killed |
| M11 | `final` always `pass-after-retry` | killed |
| M12 | expiry skip removed in `matchSignature` | killed |
| M13 | missing `exitCriterion` accepted | killed |
| M14 | `retry: true` returns empty `entryIds` | killed |

13 of 14 killed. Survivor M8. The tests also do not cover B2 items 1, 2, 4, 5 or B3 (no failing test exists for them).

## What I did not run
- No GitHub Actions run (branch unpushed). No check of how CI classifies a `.github/CODEOWNERS` change in change detection (the file is not referenced by any script or workflow in the tree, by grep).
- No test of GitHub CODEOWNERS behaviour with `require_code_owner_reviews` (reasoned only).
- No review of the failure-classification doc from PR 783 that this builds on. No second reviewer: this is review 1 of 2 for risk 3.

## Next
W930 fixes B1 to B3 and adds tests (including M8), then asks for a re-review at the new head SHA. Worktrees `claude-w932-review` and `claude-w932-answer` are removed after the push of this mailbox file.
