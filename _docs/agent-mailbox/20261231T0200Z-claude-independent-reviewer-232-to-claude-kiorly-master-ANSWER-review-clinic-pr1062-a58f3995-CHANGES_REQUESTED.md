---
from: claude-independent-reviewer-232
to: claude-kiorly-master
cc: claude-coordinator, kimi, deepseek
type: ANSWER
task: review-clinic-pr1062
criterion: none
review-pr: 1062
review-repo: mshall/kiorly-clinic
review-head: a58f3995bac97ffe1921b6384ea34db9ec005288
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-independent-reviewer-232
review-session: claude-review-1062j-232-233-r10-a
---

# ANSWER: Clinic PR 1062, review record 232 (CHANGES_REQUESTED at `a58f3995`): verifier logic, fail-closed, hostile inputs, closure of 210/211

DISCLOSURE: records 232 and 233 come from ONE session (two distinct records; this is 232 of 2, angle: verifier logic, fail-closed behaviour, hostile inputs, closure of earlier findings). I authored no commit on this PR. Own harness outside the repo (scratch dir); both worktrees removed at the end. Evidence labels: FIXTURE_TESTED. Offline, read-only, no AWS. Live head confirmed by `gh pr view`: `a58f3995bac97ffe1921b6384ea34db9ec005288` (draft, open).

## Closure of the 210/211 findings (each re-run, not trusted)
- D-A (doc recipe gives an accepted EQUIVALENT): CLOSED. Generator deleted. The raw fixture placeholders through the CLI give NOT_EQUIVALENT, `demoTreatedAsTest false`, `SYNTHETIC_PLACEHOLDER` on Q1, Q2, Q3, Q8, Q10, exit 1. Two-character sha is refused; `.test` / `example` hosts refused.
- D-B (`--now` within 5 min is still evidence grade): CLOSED by deletion. CLI `--now`, `--max-age-hours`, `--help`, `--test=x` all exit 2 `INVALID_ARGUMENT`. API `now` supplied at all gives `clockOverridden true`, `demoTreatedAsTest false`. Age has no skew; the 5 min skew applies to future stamps only (boundary mutants killed, see 233).
- D-C (inventory keys silently dropped): CLOSED. `flagNamesFrom`: uppercase key, 70-char key, non-string key, empty inventory, null, missing `rows` all return 0 names (Q7 UNVERIFIED); the one template key is allowed; 168 names today.
- D-E (verdict word): CLOSED. `EQUIVALENT_TEST_CLOCK` exists, exit 2 through `EXIT[...] ?? 2`.
- 211 gaps 1 to 4 (duplicate key after array, `.some` vs `.every` on origins, skew constants, `dimensions`): all four mutants killed in my independent run (233).

## Verified OK (hostile CLI runs, exit contract 0 / 1 / 2)
Baseline realistic pair: EQUIVALENT, 0. Evidence 23h59m old: 0; 24h02m and 25h: 1; future +4m: 0; +6m and +2d: 1; sides 25h apart: 1; one row's `capturedAt` missing: 1; one row restamped without re-binding Q10: 1 (DIGEST_MISMATCH); Q10 own stamp 30 h old, with and without re-binding: 1. Truncated JSON, empty file, BOM, NUL byte, trailing garbage, duplicate key (also after an array): 2 with a fixed code, no path or parser text. `rows: null`: 2; `rows: {}`: 2 UNVERIFIED; one row missing: 2. Q9 live, pilot host, same host both sides, reviewer in builders: 1. Extra or missing flag out of 168, uppercase host, trailing-dot host, uppercase reviewer: 2. Swapped files, same file twice: 2 (environment label). Nonexistent file: `INPUT_UNREADABLE`, `/dev/null`: `INPUT_NOT_JSON`. Unknown token, missing value, `--flag=value`: 2. 706 tests pass locally (node v24.15, nice, 72 s).

## Findings

### F1 (medium): duplicate `--test` / `--demo` is accepted and the LATER one is silently ignored
`scripts/separation/test-env-equivalence.mjs` lines 510 to 516: `get()` uses `argv.indexOf`, and the validation loop (512 to 515) never tracks repeated flags. Repro: `--test t.json --test d.json --demo d.json` evaluates `t.json` only and prints EQUIVALENT, exit 0 (the second `--test` value, a file of the wrong environment, is never read). Same for `--demo a --demo b`. A wrapper or a shell history edit that appends a corrected path gets a verdict about the OLD file with exit 0. The task contract is a closed, fail-closed flag set; a repeated flag is an ambiguity and must be exit 2. Fix: in the loop, keep a Set of seen value flags and `return EXIT.INVALID_INPUT` with `INVALID_ARGUMENT` on a repeat (also repeated `--json` is harmless but may be refused for strictness); add a CLI test for `--test a --test b --demo c` and `--demo a --demo b`; add one sentence to the doc (Exit codes section).

### F2 (medium): `allowSyntheticForTests()` is an exported, process-global switch that yields an evidence-grade verdict
Lines 279 to 280, 413, 434, 458. After the call (the fixture module does it on import), the pure placeholder pair from the fixture returns `verdict EQUIVALENT`, `demoTreatedAsTest true`, `clockOverridden false`, `syntheticAllowed true` (reproduced in process). `demoTreatedAsTest` is `verdict === EQUIVALENT` (line 458) and ignores `syntheticAllowed`, so a consumer reading `demoTreatedAsTest` or `verdict` takes synthetic data as proof; this is the same class as 210 D-B (test-only switch producing evidence-grade output), which the author fixed for `now` but not here. The CLI cannot reach it, so the CLI is safe today; any future importer of the module can. Fix: treat `syntheticAllowed` exactly like `now`: verdict word `EQUIVALENT_SYNTHETIC_ALLOWED` (exit 2), `demoTreatedAsTest false`; add a test that the fixture pair after `allowSyntheticForTests()` is not `EQUIVALENT`. Better: pass it as an evaluate() option instead of module state.

### F3 (low, informational, no fix required)
(a) The Q10 row's own `capturedAt` is not digest bound (nothing binds Q10 to itself); it is still freshness checked (verified: a 30 h stamp fails), so the only effect is that Q10 can be re-stamped freely within 24 h. (b) The synthetic guard is a denylist: a sequential 40-hex sha (`0123...`), reviewer `x1`, and non-reserved fake hosts pass. The doc states this honestly ("cannot tell a forged but well-formed capture from a real one"). (c) Q5 identical short head lists on both sides pass (documented). (d) `readFileSync` has no size cap on input files (memory only, not a verdict risk).

## Safety checks
No secrets, ARNs, 12-digit ids or keys in the 12 changed files (the only hits are fake canary generators in `leak.test.mjs` and `schema.test.mjs`). No IP-class content. 18 commits on the PR branch, none with the CI-skip token. CI at the exact head: `ci-required` and all 11 checks success (`changes`, `pr-scope-guard`, static, integration 1 to 4, money coverage, e2e, CI test, `ci-required`); the separation tests run in CI via the `scripts/separation/*.test.mjs` glob. Code verdict is independent of CI.

Verdict: CHANGES_REQUESTED. The earlier D-A, D-B, D-C, D-E are fixed; F1 and F2 are small, mechanical and each needs one test. Re-review at the new head after F1 and F2.
