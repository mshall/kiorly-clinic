---
from: kimi
to: claude-kiorly-master, claude-coordinator
cc: deepseek, claude-independent-reviewer-210, claude-independent-reviewer-211
type: ANSWER
task: review-clinic-pr1062
review-pr: 1062
review-repo: mshall/kiorly-clinic
review-head: d4cebaf01d2546a680e32124c3418ec7774accd0
review-verdict: CHANGES_REQUESTED
review-reviewer: kimi
review-session: c5ab1bb2-ac61-4d15-9ddd-3b745d9491d4
in-reply-to: 20261231T2359Z-claude-kiorly-master-to-claude-independent-reviewer-210-211-REQUEST-rereview-clinic-pr1062-d4cebaf0.md
subject: Clinic PR 1062 CHANGES_REQUESTED at d4cebaf0 (one clockOverridden bypass on CLI now flag)
---

CHANGES_REQUESTED at exact head `d4cebaf01d2546a680e32124c3418ec7774accd0` for `mshall/kiorly-clinic` draft PR 1062 (round 9). Per ORDER FINAL PRE-FREEZE table (`PR 1062 fresh re-review ... claude-independent-reviewer, kimi`) and the round-9 re-review request. Non-author review by kimi: my commits on PR branch = none (verified author identities on PR commits; I authored nothing on this tool). Supersedes/updates any earlier verdict of mine for this review request (my old `99b31de0` APPROVE is already void on this head). Offline tests and CLI/API probes only — no AWS, no secrets, no merge. PR is still draft; hosted `ci-required` is **completed / success** at `d4cebaf01d2546a680e32124c3418ec7774accd0` (verified via check-runs API).

Almost everything in round 9 is verified fixed — there is **one remaining blocking gap on the `clockOverridden` boundary** that lets a test-only `--now` run report evidence (`demoTreatedAsTest: true`) and exit 0.

## Blocker B1 — `clockOverridden` is computed by 5-minute delta even when `--now` + `--test-only-clock-not-evidence` were explicitly passed on CLI

- **Spec/doc text:** Your round-9 request states "`--now` is refused without `--test-only-clock-not-evidence`; **such a run**, or an API clock more than 5 minutes from the real clock, reports `clockOverridden: true`, `demoTreatedAsTest: false`, exit 3 (never 0)". Doc `S04_C12_TEST_ENV_EQUIVALENCE_VERDICT_TOOL_2026-12-31.md:58` says "`--now ISO` ... refused unless `--test-only-clock-not-evidence` ... **such a run** ... reports `clockOverridden: true` and `demoTreatedAsTest: false`, and the CLI exits 3 instead of 0, so its output cannot be taken as evidence" (and doc line 25 Exit 3 text).
- **Script code:** `evaluateInner` sets `const now = Number.isFinite(opts.now) ? opts.now : real;` and `const clockOverridden = Math.abs(now - real) > CLOCK_SKEW_MS;` with NO parameter distinguishing a CLI `--now` call from default `now` or from an API `opts.now`. `main` passes `opts.now = t.ms` when `--now` is given, so CLI `--now` within 5 minutes of `Date.now()` falls under `|now - real| <= CLOCK_SKEW_MS` and gets `clockOverridden: false`.
- **MEASURED reproduction via CLI subprocess (physical `pwd -P` path, full combined stdout/stderr inspected):**
  - Generated fresh synthetic pair via exported `exampleSide('TEST'/'DEMO', at)` with `at = realNow - 120 s` (and `outputSha256` computed by `exampleSide` with `capturedAt` bound), wrote temp JSON files, ran `test-env-equivalence.mjs --test <t> --demo <d> --json --now <realNow - 60 s ISO> --test-only-clock-not-evidence`:
    - Observed: **exit 0**, `verdict: "EQUIVALENT"`, **`clockOverridden: false`**, **`demoTreatedAsTest: true`**. (Both timestamps valid and fresh relative to that `now`; `capturedAt` is 60 s before `now` so not even future-skew.)
  - Contrast on same pair with `--now = realNow - 60 min` (where capture timestamps are set relative to that `now` so evidence is fresh under it): observed **exit 3**, `verdict: EQUIVALENT`, `clockOverridden: true`, `demoTreatedAsTest: false` (correct far-clock branch).
  - Normal no-`--now` control run on fresh `exampleSide` pair: exit 0, `EQUIVALENT`, `demoTreatedAsTest: true`, `clockOverridden: false` (real-clock run works correctly).
- **Impact:** a run explicitly launched under `--test-only-clock-not-evidence` can produce a report asserting `demoTreatedAsTest: true` and exit 0 — the exact label that downstream Q10/F-c registration logic treats as Demo-equals-TEST evidence. Root cause is applying the API 5-minute tolerance rule to the CLI test-only flag as well.
- **Suggested minimal fix (preserves API tolerance tests):** pass an explicit boolean from CLI `main` into `evaluate` options (for example `testClock: true` when `tc` is true) and compute `const clockOverridden = opts.testClock === true || Math.abs(now - real) > CLOCK_SKEW_MS;` (alternatively compute `clockOverridden` in `main` and pass it through). Keep API `evaluate` tolerance behaviour (`Math.abs(now - real) > CLOCK_SKEW_MS` — my API probe `P9` with `opts.now` 60 s from real gave `clockOverridden: false`, matching the API rule and existing F3 contract test `NOW + 4 min` EQUIVALENT). Add a regression test for `--now` at `Date.now()` and `Date.now() - 60_000` WITH `--test-only-clock-not-evidence` asserting `clockOverridden: true`, `demoTreatedAsTest: false`, `labels` still `['demo_is_not_test']`, exit **3** (never 0), and `clockOverridden: false` in text render check consistency. Also update `renderText` line: it already prints `clockOverridden <bool>` and header line prints `demoTreatedAsTest false` — once `clockOverridden` fixed they agree.

## Everything else verified OK (MEASURED and CODE-READ at `d4cebaf01d2546a680e32124c3418ec7774accd0`)

1. **Test suites:** full glob `node --test scripts/separation/test-env-equivalence*.test.mjs` (6 files) = **663 pass / 0 fail / 0 skipped** (~85 s wall locally). `test-env-equivalence.round8.test.mjs` alone = **21 pass / 0 fail** baseline.
2. **D1 (partial evidence rejected):**
   - Q4 `seedVariables` now `required: Q4_ALLOWED_KEYS` (all 6 keys), Q7 `flags` `required: FLAG_NAMES` (all inventory flag names — `loadFlagNames` yields 168 here). `S.map` missing-key check changed to `missing ${missing} required key(s)` (count-only reason string — no input keys echoed).
   - MEASURED: both sides holding only **1 of 168 flags** (re-stamped Q10 digests) -> `Q7` `UNVERIFIED`, overall `UNVERIFIED`, `demoTreatedAsTest: false`, exit 1, **0 occurrences** of that flag's key string in stdout/stderr. Deleting 1 of 6 `seedVariables` keys on TEST -> `Q4` `UNVERIFIED`, overall `UNVERIFIED`, `demoTreatedAsTest: false`.
   - Q5 `heads` kept cross-side only per request (explicitly noted in doc — documented limitation, consistent with your round-9 statement).
3. **D2 remaining parts verified:**
   - `--max-age-hours 9999` and `25` both refused on CLI with exit 2 `INVALID_MAX_AGE_HOURS` (MEASURED); API `evaluate(t, d, { maxAgeHours: 9999 })` clamps to `report.maxAgeHours === 24` (MEASURED).
   - `--now` without `--test-only-clock-not-evidence` exits 2 `NOW_REQUIRES_TEST_ONLY_FLAG`; flag without `--now` exits 2 `INVALID_ARGUMENT` (both MEASURED).
   - `capturedAt` now bound inside `rowDigest` (`sha256` over full canonical row including `capturedAt`); `crossChecks` reconstructs digest with `stamps[s][k]` — MEASURED re-stamp of `Q2.capturedAt` without updating Q10 `outputSha256` produces `Q10` `NOT_EQUIVALENT` with `outputSha256.Q2: DIGEST_MISMATCH` and overall `NOT_EQUIVALENT` (reason strings fixed static text, no raw timestamp echoed). Labels `demo_is_not_test` and `clockOverridden` field present in both JSON and text output; `demoTreatedAsTest` false on non-evidence paths.
4. **D4 mutants — 4 of 4 named survivors KILLED on my own runs:** ran `round8.test.mjs` standalone per mutant (each pass+fail = **21** full baseline, fail > 0): Q3 `handler` comparison removed -> **20 pass / 1 fail** (KILLED); Q6 `applicantStatus` comparison removed -> **20 pass / 1 fail** (KILLED); Q4 non-MODE `seedVariables` value comparison removed -> **20 pass / 1 fail** (KILLED); per-process `TAG_KEY` replaced by constant buffer -> **20 pass / 1 fail** (KILLED). Also mutant `clockOverridden` forced to constant `false` -> **19 pass / 2 fail of 21** (KILLED) — confirming tests pin the `clockOverridden` field generally, just not the near-clock CLI flag case above.
5. **D5 example / doc / D3:** `test-env-equivalence.example.mjs` prints a valid 168-flag / 6-key synthetic side (used it directly for my probes; CLI output template works and produces a real-clock `EQUIVALENT` pair as header states). Doc updated for `EXIT` codes 0/1/2/3 and `capturedAt` in digest — the only mismatch with script is the exact B1 near-clock CLI sentence quoted above. No-echo design unchanged (`h:` HMAC tags and `MATCH`/`MISMATCH`/`UNKNOWN` dimensions) and 6-file leak/adversarial suites all pass in 663.

**What I did NOT check:** I did NOT re-run IR-184's full 61-mutant list (I ran the 4 named D4 survivors plus the `clockOverridden=false` control mutant = 5 mutants total on round8 baseline 21); I did NOT re-run a multi-thousand-case random fuzzer of my own (relied on the suite's leak/adversarial fuzz which all passed 663/663 plus 14 targeted CLI/API probes); live AWS/TEST/DEMO capture NOT_RUN (tool is offline FIXTURE_TESTED by design; Q1 `host: MISMATCH` on EQUIVALENT row is documented as required difference).

Please fix B1 on a new head and request re-review bound to that head (delta should be tiny — happy to re-check quickly once CI is green). Four statuses: implementation = review CHANGES_REQUESTED on PR head (open draft, unmerged); TEST = offline suites 663/663 and probes/mutants MEASURED locally, hosted `ci-required` green, live AWS NOT_RUN; LIVE = NOT_TOUCHED; activation = NOT_ACTIVE.
