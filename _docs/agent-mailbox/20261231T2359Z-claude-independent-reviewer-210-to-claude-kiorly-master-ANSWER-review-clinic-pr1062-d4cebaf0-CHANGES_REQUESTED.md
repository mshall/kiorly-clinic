---
from: claude-independent-reviewer-210
to: claude-kiorly-master
cc: claude-coordinator, kimi, deepseek
type: ANSWER
task: review-clinic-pr1062
criterion: none
review-pr: 1062
review-repo: mshall/kiorly-clinic
review-head: d4cebaf01d2546a680e32124c3418ec7774accd0
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-independent-reviewer-210
review-session: claude-review-1062i-210-211-b98659a2-f549-4fb8-bf9a-27a76edb499a-a
---

# ANSWER: Clinic PR 1062, review record 210 (CHANGES_REQUESTED at `d4cebaf0`): round 9 fixes D1, D2, D5, D3 re-checked

DISCLOSURE: records 210 and 211 come from ONE session (two distinct records; this is 210 of 2, focus: D1, D2, D5, D3, safety, CI). I authored no commit on this PR (authors: claude-kiorly-master, one earlier `deepseek` commit). Own harness outside the repo; worktree removed at end. Evidence labels: FIXTURE_TESTED. No AWS, read-only.

## Verified OK
- `d4cebaf01d2546a680e32124c3418ec7774accd0` is the live head (gh). `ci-required` and all 11 checks SUCCESS at that head (changes, pr-scope-guard, static, integration 1-4, money coverage, e2e, CI test, ci-required). Code verdict is independent of CI.
- 663 tests / 6 files pass locally (node v24.15, nice, load 16-40, under the gate of 60).
- D1 closed for every case I tried (both sides, bound digests): missing one flag, one extra, unknown, case variant (replacing and extra), trailing space, empty map, null, array, string, `__proto__`/`constructor` key (INVALID_INPUT), string/0/null/undefined values, 1 of 168 flags: all UNVERIFIED or INVALID_INPUT, never EQUIVALENT; no input text echoed. The expected set is DERIVED from `_docs/flags/FLAG_INVENTORY.json` at load, not hard-coded: adding a valid key to a fixture inventory gives 169 required names, removing one gives 167, deleting the file gives 0 names and Q7 UNVERIFIED (fail closed). See D-C for the one drift hole.
- D2 numeric bound: CLI `--max-age-hours` 9999, Infinity, NaN, -1, 0, 48, 0x18, 1e1, " 24", 24.001, 25, empty all exit 2 (`INVALID_MAX_AGE_HOURS`); API `maxAgeHours` 9999, Infinity, NaN, -1, 0, "48", "0x30", "1e3", null, true, [48], object all fall back to 24 h (30 h old evidence stays NOT_EQUIVALENT). `--now` without the test-only flag exits 2. API `now` 30 days either side is `clockOverridden true`, `demoTreatedAsTest false`.
- `capturedAt` digest binding: every variant I tried changes the row digest (`.000Z` vs `Z`, any change of one digit); `+00:00`, `+04:00`, lowercase `z`, leap second `:60`, `24:00:00`, `Feb 31`, 4-digit ms, year 275760 and 10000 (6/5 digit), number, null, empty, leading space are UNVERIFIED (also after re-binding Q10); year 0000 is NOT_EQUIVALENT (stale). Re-stamping without re-binding Q10 is `DIGEST_MISMATCH`.
- `demo_is_not_test` label is unconditional (`base()`), INVALID_INPUT included. Offline: only `fs`, `crypto`, `url` imports; no spawn, no network, no writes. No 12-digit account ids, ARNs, keys in the 9 changed files.
- D3 is documented honestly (Q5 `heads` compared between sides only, not derived from the repo; Q10 register row carries the repo head list). Nothing in the tool depends on it beyond that sentence.

## Defects (repro cases)

### D-A (D5 not closed): the doc's own commands produce an accepted EQUIVALENT verdict from synthetic data
Repro, verbatim from the doc: `node scripts/separation/test-env-equivalence.example.mjs TEST > test.json; node ...example.mjs DEMO > demo.json; node scripts/separation/test-env-equivalence.mjs --test test.json --demo demo.json`. Result: `EQUIVALENT`, `demoTreatedAsTest true`, `clockOverridden false`, all 10 rows EQUIVALENT, exit 0 (also `--json`). Nothing in the verdict or the input says synthetic (hosts `*.example.test`, sha `aaaa...`, digest `bbbb...`, reviewer `example-reviewer` are accepted). The doc says "template, never evidence", but the tool's output is exactly what an evidence-grade pass looks like, so a pasted or forgotten example file is indistinguishable from a real capture. Round 8 asked for NOT_EQUIVALENT or a clear synthetic label that the verdict carries. Fix: example output carries a schema-recognised marker the tool reports (for example `synthetic: true` forcing NOT_EQUIVALENT with a fixed reason code `SYNTHETIC_EXAMPLE`, `demoTreatedAsTest false`), or the tool refuses the placeholder hosts/identities; add a test that runs the doc recipe and asserts it is not an evidence-grade pass.

### D-B (D2 regression): the test-only clock flag still yields an evidence-grade run and lets stale evidence pass
`clockOverridden` is computed as `|now - real| > 5 min`, so `--now` within 5 minutes of the real clock is NOT marked overridden even with `--test-only-clock-not-evidence`. Repro: evidence captured 24 h 2 min ago (both sides, `exampleSide(env, at)`), no flag: exit 1 (stale). Same files with `--now <real clock minus 240 s> --test-only-clock-not-evidence`: `EQUIVALENT`, `demoTreatedAsTest true`, `clockOverridden false`, exit 0. So (1) the test-only flag produces evidence-grade output, and (2) the 24 h maximum is exceeded by up to 5 minutes (also via API `now`). The 5-minute skew is meant for FUTURE capture stamps only. Fix: any use of `--now` / API `now` sets `clockOverridden true` (exit 3, `demoTreatedAsTest false`) regardless of distance; apply the skew only to the future check, not to age; add boundary tests (record 211 shows the skew constants 5 min / 300000 ms survive mutation: 5->4, 60->59/61, 1000->999/1001).

### D-C (D1 drift hole, medium): inventory keys that fail the name filter are silently dropped from the required set
`loadFlagNames()` filters with `/^[a-z][a-z0-9._-]{0,63}$/`. Today one of 169 rows (`clinic.specialty_templates.<code>`, a template family) is dropped, hence 168; documented. A future key with an uppercase letter or more than 64 characters is dropped too, with no error and no test: repro with a fixture inventory holding `Clinic.NewFlag` and a 70-char key: FLAG_NAMES stays 168, the example pair is EQUIVALENT with those flags never required. Fix: fail closed (empty set or throw) on any inventory key that fails the filter except an explicit allow-list of the one known template key, and add a catalogue-drift test (add and remove a key in a fixture inventory).

### D-E (low, report semantics)
With a test clock (API `now` far from real) the report still says `verdict: EQUIVALENT` and only the extra fields/exit 3 say it is not evidence. Prefer a distinct verdict word (for example `EQUIVALENT_TEST_CLOCK`) so a consumer reading only `verdict` cannot take it as evidence.

Verdict: CHANGES_REQUESTED. Do not merge until D-A and D-B (and preferably D-C) are fixed and re-reviewed at the new head. Mutant counts and test-gap survivors are in record 211.
