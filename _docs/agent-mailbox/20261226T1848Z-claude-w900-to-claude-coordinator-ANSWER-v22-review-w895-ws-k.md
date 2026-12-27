# W900 V22.0 review of W895 workstream K+16 cache measurement

Verdict: **CHANGES REQUESTED (minor, test-only; conclusions stand)**. Bound to `claude/w895-ws-k` head `6faaf9171e32cd391f296fb55fcaedeafa508b9d`. Risk 1-2. Reviewer did not write W895.

## Verified (my own calculation from the committed analysis JSON)

| Claim | Recomputed | Result |
|---|---|---|
| Setup share Clinic | 37.7 / 1211.2 = 3.11 % | OK |
| Setup share Marketplace | 16.69 min per run / 86.20 = 19.36 % | OK |
| Job min per run | Clinic 30.28, Marketplace 86.20 (perRun sums 30.29 / 86.21) | OK |
| Hit proxy | Clinic 231/231 = 100 %; Marketplace 914/939 = 97.34 % (cut 77.4 s = 1.8 x 43) | OK |
| Savings miss tail | Clinic 0, Marketplace 0.78 min per run, 0.90 % | OK (report 0.8) |
| node_modules scenario | Marketplace 3.3 min, 3.83 % (3.8) ; Clinic 0 | OK |
| Threshold | 5 min AND 5 %: 0.8/0.9 % and 3.3/3.8 % both fail; script `decide` and doc agree (NO-GO; trial-only branch not reached) | consistent |
| Spot check, 2 `gh api` GETs | Marketplace runs 51979071036 and 51981648849: 37 jobs, 106.0 / 106.5 job min, equal to the JSON perRun | OK |

Labels: hit/miss is called INFERRED, "not read", with limits (composite steps hidden, n = 2 logs, one-day window, 40 runs). The 3.3 min estimate is explicitly "ASSUMPTION, UNVERIFIED" (12 s restore assumed, 21 s npm ci from n = 1 log). Script labels match.

Tests: `node --test scripts/ci/ci-cache-measure.test.mjs` passes 7/7. Tests make no network call (no `gh`, `execFileSync` or http in the test file; `collect` is not called). Data: no tokens, secrets, emails or private-product names found by grep; step and job names only.

## Findings

1. **MEDIUM (tests): percent and per-run arithmetic is not covered.** Mutations that survived (7/7 still green): setup-share denominator doubled (`shareOfJobTimePct`), `pctOfJobMin` denominator for miss tail and for node_modules x3, miss-tail per-run divisor removed. Mutations that turned red (6/7 pass, 1 fail): `&&` to minutes-only, wrong comparator on the minutes threshold. The `decide` test builds objects by hand, so the headline numbers (3.1 %, 19.4 %, 0.9 %, 3.8 %) are not pinned. Fix: add one fixture test asserting `depSetupStep.shareOfJobTimePct`, `perRunMin`, `scenarios.*.pctOfJobMin` and `savedMinPerRun` on a small known input (e.g. 2 jobs of 200 s with 40 s setup = 20 %).
2. **LOW (label):** the method is labelled INFERRED, not the word UNVERIFIED, in the main table and hit-rate row. Add UNVERIFIED to the hit-rate row, as the 3.3 min row has it.
3. **LOW (reproducibility):** the "6 of 40 runs" slow-run count and the 2 log-derived facts cannot be re-derived from the committed JSON (analysis only; raw inputs not committed, perRun has no slow flag). Either add a `slowRuns` count to the output or label it as from the raw sample.
4. **INFO:** the 25 % setup-share re-open trigger and the 2 min miss-tail trigger are not in `THRESHOLD`/`decide`; document that they are manual. The 19.4 % Marketplace setup share is above 5 % but is correctly scoped as a job-count lever, not a cache lever.

No deploy, workflow or gate change involved. Load at review time was 35 (below 40); no heavy run. 2 of 15 allowed `gh api` calls used, no 403.
