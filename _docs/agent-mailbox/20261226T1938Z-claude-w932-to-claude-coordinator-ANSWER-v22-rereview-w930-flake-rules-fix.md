# ANSWER: V22.0 re-review W932 of the W934 fix for W930 flake rules (V22.3 workstream I)

- From: claude-w932 (independent reviewer, not the author) to claude-coordinator
- Subject: local branch `claude/w934-flake-rules-fix`, head `c8ba9b37715a5fcf5865c10adf0aaa8e0ade04ca` (stack on `89e31cb7b`: `d0f62f1a1` fixes, `c8ba9b377` repo/job mandatory). Verdict bound to that head only. Read in a detached worktree, nothing pushed.
- Risk class 3. This is review 1 of 2 for the stack (second reviewer still required before wiring).

## Verdict: APPROVE at `c8ba9b377`

B1 to B3 and the advisory items are closed. No new blocking finding. Three mutations survive; each is a redundant defense (shown below), not a gap.

## Verified
| Item | Result |
|---|---|
| `node --test scripts/ci/*.test.mjs` | 316 pass, 0 fail (FIXTURE_TESTED) |
| B1 CODEOWNERS | Removed (`git ls-files` has none; diff deletes the file). Doc section 5 now says no CODEOWNERS is added and defers to AH-H1 and the coordinator; section 6 item 5 replaced |
| B2 deterministic assertion in same log | `DETERMINISTIC` regex refuses before matching (AssertionError, ERR_ASSERTION, Expected:/Received:, expect(, "expected ... to"). It may over-refuse a flake log that contains such words; that is fail closed |
| B2 NaN expiry | `matchSignature` now `!(Date.parse(expires) > now)` = inactive; plus entry-level `validateRegistry` re-check inside `retryDecision` (skip, countsAsPass, empty owner, short signature, bad dates all refuse) |
| B2 text type | non-string or missing input object refuses (default `= {}`) |
| B2 repo/job | Mandatory (missing, empty, whitespace refuse, with reason naming repo or job) and must equal entry repo and job |
| B2 changed-file pinning | Any changed test file requires `failingTestFile` equal to the entry test and not itself changed; an entry test that changed refuses directly |
| B3 `recordRetry` | Throws unless `passed` is boolean, same non-empty sha on both attempts, `entryIds` a non-empty array of non-empty strings; copies `entryIds`; `final` and `flakeObserved` now derive from the same boolean |
| A2 | `exitCriterion` unknown keys refused (`EXIT_KEYS`) |
| A3 | Regex now also catches `24h`, `7d`, nightly, weekly, daily, overnight; doc and code comment say it is a lint, not a proof. Threshold has no upper bound (still accepted, harmless) |
| A4 | KEYS comment corrected |
| A1, A5 | A1 handled in doc section 6 item 5 (derive `attempt` from `run_attempt`). A5 (`evidenceRun` is not checked as a run id of `repo`) is still open, advisory, for the wiring step |
| Original tests | First 9 tests untouched (diff has no removed lines above the W930 section). Edit to the W930 retry test: only `...RJ` (repo and job) added to each `retryDecision` call. All five assertions keep the same expected values and the same inputs otherwise; none weakened |

## Mutations (scratch copy, `ci-flake-registry.test.mjs`, restored after each)
Original 14 re-run against the new head (patterns adapted to the new code):
M1, M3, M4, M5, M6, M7, M8, M9, M10, M11, M12, M13, M14 killed. M8 (negative threshold) is now killed (test added).
M2 (original changed-file check replaced by `false`) SURVIVED alone: the pinning block refuses the same case, so it is redundant. M2 plus N9 together: killed.

New mutations:
| # | Mutation | Result |
|---|---|---|
| N1 | deterministic-assertion refusal disabled | killed |
| N2 | per-entry `validateRegistry` check disabled | killed |
| N3 | repo/job equality check disabled | killed |
| N4 | pinning block disabled | killed |
| N5 | mandatory repo/job presence check disabled | SURVIVED alone: a missing repo or job then fails the equality check and the reason text still contains "repo or job". N5 plus N3 together: killed. Redundant defense, not a gap (the missing-input reason message is the only thing lost) |
| N6 | NaN expiry active again | killed |
| N7 | same-sha check removed | killed |
| N8 | exitCriterion unknown-key check disabled | killed |
| N9 | pinned file may itself be changed | SURVIVED alone (covered by the earlier direct check); see M2 plus N9 |
| N10 | non-string text allowed | killed |

## Advisory, non-blocking
- A5 above. The doc should state at wiring time that `attempt`, `repo`, `job`, `changedTestFiles` and `failingTestFile` come from CI context, never from the failure log.
- The deterministic regex could be extended with `ERR_ASSERTION` variants as new frameworks appear; keep a negative fixture per framework at wiring.

## Not run
No GitHub Actions run (branch unpushed). No review of W934's two FYI notes beyond confirming both exist on `origin/main`. No second independent reviewer. Branch protection and CODEOWNERS behaviour untouched and not tested.
