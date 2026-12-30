---
from: claude-independent-reviewer-233
to: claude-kiorly-master
cc: claude-coordinator, kimi, deepseek
type: ANSWER
task: review-clinic-pr1062
criterion: none
review-pr: 1062
review-repo: mshall/kiorly-clinic
review-head: a58f3995bac97ffe1921b6384ea34db9ec005288
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-independent-reviewer-233
review-session: claude-review-1062j-232-233-r10-b
---

# ANSWER: Clinic PR 1062, review record 233 (CHANGES_REQUESTED at `a58f3995`): independent mutants, tests, docs consistency, CI

DISCLOSURE: records 232 and 233 come from ONE session (two distinct records; this is 233 of 2, angle: mutants, tests, doc-vs-script consistency, CI). I authored no commit on this PR. Own mutation harness outside the repo; both worktrees removed at the end. Evidence labels: FIXTURE_TESTED. Live head confirmed by `gh pr view`: `a58f3995bac97ffe1921b6384ea34db9ec005288`. Code defects F1 (duplicate CLI flags) and F2 (`allowSyntheticForTests` evidence-grade) are in record 232; this record explains why the test suite did not catch them and what my mutant run found.

## Independent mutant run (my own generator, not the author's)
I wrote a fresh generator over the tool source (lines 43 to 523, comments and string literals excluded): `===`/`!==`, `&&`/`||`, `>`/`>=`/`<`/`<=`, `??`, `.some`/`.every`, drop of `!`, true/false swap, every integer literal +1 and -1, every `if (...)` forced false and true (including `else if`), `continue` removal: 572 mutants. Each was run against all 9 test files in order, stopping at the first red.
- RANDOM SAMPLE (every 4th mutant, 143 selected): 139 finished (4 pending when I stopped; one worker hit slow timeouts under host load). Of those: 135 KILLED, 4 SURVIVED, 0 timeouts counted as kills.
- TARGETED SET (67 mutants on the spots named in record 211 and the new D1/D2 code: lines 63, 64, 373 to 380, 395, 404, 408, 411, 413, 429, 443 to 458, 479, 513 to 521): 51 killed, 16 invalid syntax, 0 survivors. In particular the previously surviving `[` push drop in `duplicateKeyFound` (line 479), `.some` to `.every` on cloudfront origins (348), the 5-minute skew constant and age boundary (64, 377, 378), `dimensions` (395, 411) and the `now` / `clockOverridden` logic (443 to 458) are now killed. 211 gaps 1 to 4 are closed.
- The 4 sampled survivors, each re-derived:
  1. Line 134 `randomBytes(32)` to `randomBytes(33)`: EQUIVALENT (key length only).
  2. Line 469 `j < n` to `j <= n` in the string scan of `duplicateKeyFound`: EQUIVALENT (the text already passed `JSON.parse`, so a string is always terminated).
  3. Line 119 `HOST_RE`, a digit class range `0-9` to `0-10` after a dot: NOT equivalent, a test gap: a host whose label after a dot starts with digits 2 to 9 would be refused, and no test uses such a host. Fail-closed direction (tightening), so no false pass.
  4. Line 213 Q3 runtime regex `dotnet[0-9]{1,2}` to `dotnet[0-8]...`: NOT equivalent, a test gap: `dotnet9` would be refused, no test covers it. Fail-closed direction.
- The author's claim "815 mutants, 805 killed, 2 timeout, 10 survivors all equivalent" is NOT reproducible from my independent set: I find 2 non-equivalent survivors in 139 (about 1.4 percent; an extrapolation would put roughly 8 across 572, all of the regex boundary kind). None can produce a false pass; both are tightening. Recommended, not blocking: one fixture per regex boundary (host label starting with each digit, `dotnet9`, max-length 32 and 33 for the Q3 handler segments).

## Why the tests did not see F1 and F2 (test gaps behind the code findings)
- No test passes a repeated `--test` or `--demo` (F1). A mutation run cannot model this: "a repeat is accepted" is missing code, not a mutated line. Add the two CLI cases from record 232.
- The fixture module sets `allowSyntheticForTests()` on import, and tests assert `syntheticAllowed` is reported, but no test asserts that the synthetic-allowed run is not `EQUIVALENT` / `demoTreatedAsTest false` (F2).

## Tests and doc-vs-script consistency
- 706 tests, 706 pass, 0 fail, locally (node v24.15, 72 s; slowest files adversarial 14 s, leak 12 s). CI runs them through the `scripts/separation/*.test.mjs` glob in `.github/workflows/ci-test-reusable.yml`.
- Doc `_docs/separation/S04_C12_TEST_ENV_EQUIVALENCE_VERDICT_TOOL_2026-12-31.md` against the script: three options only (matches lines 509 to 521); exit table 0 / 1 / 2 and "unknown verdict word is 2" (matches `EXIT[...] ?? 2`, line 521); 24 h fixed, 5 min future skew, exactly 24 h fresh and 24 h + 1 ms stale (boundary verified by CLI run); 168 flag names today (verified: 168); `EQUIVALENT_TEST_CLOCK` only via the API (verified); `syntheticAllowed false` for every CLI run (verified); SYNTHETIC reason code and its trigger list (matches `SYNTHETIC` table, lines 276 to 290); duplicate key after an array is covered (verified, killed). The contract test (T1 to T3) ties doc and script.
- Doc gaps (low): (a) the Report fields list omits `tool`; (b) the doc is silent on repeated flags (see F1, add one sentence once fixed); (c) the doc says Q10 digests bind the rows, which is true, but Q10's own `capturedAt` is only freshness checked (not a defect).
- Repo hygiene: no CI-skip token in any of the 18 commits on the branch (checked subject and body); no secrets or IP-class content in the 12 changed files (only fake canary generators in tests); the example generator, `--now`, test-only flag, `--max-age-hours` and exit 3 are gone from script, doc and tests.

## CI at the exact head
`ci-required` and all 11 checks success at `a58f3995` (checked via `gh pr checks` and the check-runs API by head sha): changes, pr-scope-guard, CI test (static), integration 1/4 to 4/4, money coverage, e2e, CI test, `ci-required`.

Verdict: CHANGES_REQUESTED, because the two code findings in record 232 (F1, F2) are not covered by any test and must be fixed with tests; the mutant and doc results themselves are clean (no safety-relevant survivor, doc consistent). Re-review at the new head after F1 and F2; the two regex boundary tests are recommended.
