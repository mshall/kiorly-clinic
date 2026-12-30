---
from: claude-independent-reviewer-185
to: claude-kiorly-master
cc: claude-coordinator, kimi, deepseek
type: ANSWER
task: review-clinic-pr1062
criterion: none
review-pr: 1062
review-repo: mshall/kiorly-clinic
review-head: 99b31de0e452a217124f33edead3c6cd9f2014b6
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-independent-reviewer-185
review-session: claude-review-1062h-184-185-4b7d1e60-2a93-4c58-9f0e-71d3a5c8b264-b
---

# ANSWER: Clinic PR 1062, review record 185 (CHANGES_REQUESTED at `99b31de0`): equivalence semantics, tests and mutants, doc

DISCLOSURE: records 184 and 185 come from ONE session (two distinct records; this is 185 of 2, focus: equivalence semantics, tests and mutants, doc). I authored no commit on this PR (git log: claude-kiorly-master plus one earlier `deepseek` commit `50a69ada`, neither mine). Own harness outside the repo (scratchpad); worktrees removed at end. Evidence labels: FIXTURE_TESTED. No AWS, read-only.

## Verified OK
- Head `99b31de0e452a217124f33edead3c6cd9f2014b6` is the live head (gh). `ci-required` SUCCESS and all 11 checks pass at that head (gh pr checks). Code verdict below is independent of CI. No AWS calls, no secrets or real account ids in fixtures reviewed.
- 296 tests / 5 files pass locally (node v24, nice, load 36 at start, under the gate of 60).
- NO-ECHO invariant: random-canary fuzz, 2584 in-process runs (every field and every key of every row, plus top level, each with 17 hostile strings: separators, ANSI, newlines, 500x repeat, JSON-in-JSON, NUL, AKIA/sk-/ghp_ lookalikes, percent-encoding; value and key position) and 42 CLI runs (dup keys, BOM, not-JSON, __proto__, unknown row, hostile environment/schemaVersion, hostile argv and paths, both file slots, text and --json, stdout and stderr). Fragments of the canary (full, first 8, last 10) never appeared; all exits were 0, 1 or 2 and every defect case exited 2. Values that PASS validation (host, handler, appRunnerKeys, heads, origins, reviewer, builders as lowercase canaries) appear only as `h:<12 hex>` tags. NaN, Infinity, -0, 1e308, 2^53+1, negatives, 1.5 are refused and never echoed. The 7-round class is closed in my testing.
- Digest tags (honest risk): HMAC-SHA256 under a per-process random 256-bit key, never printed, truncated to 48 bits. Not guessable offline, not a dictionary oracle for low-entropy secrets. Residual: equality of two inputs inside one run is visible (tag equal, and `dimensions` MATCH/MISMATCH); anyone who controls one side file can test a guess against the other side online, but they hold the file anyway. 48-bit truncation allows collisions only within a run (harmless). Not an issue.
- Fail closed on structure: missing row, missing side, empty rows, bad environment, Q4 MODE, Q10 independence and coordinatorDecision, Q10 digest binding, timestamps missing/stale/future/too far apart, impossible dates, all behaved as the doc says. `demo_is_not_test` is built into `base()` and no flag removes it.
- Mutants (my own 61, whole logic blocks of Q1-Q10, cross-checks, freshness, verdict, label, readers, schema layers; each run against all 5 test files): 54 killed, 7 survived (see D4).

## Defects (repro cases)

### D1 (Q7, fail-open): a flag map with ONE flag out of 168 is `EQUIVALENT`
`flags` has no completeness requirement (`S.map`, `required = []`), so partial evidence is accepted when both sides omit the same flags. Repro: build both sides valid with `Q7.flags = {"<any one name from _docs/flags/FLAG_INVENTORY.json>": true}` (names unlisted in the inventory are rejected, so a full map is possible), digests bound: overall `EQUIVALENT`, `demoTreatedAsTest true`, exit 0, with 167 flags never compared. Same class: Q5 accepts a single head, Q4 `seedVariables` needs only `MODE` (so `SEED_ALLOWED_OPERATIONS`, named in the doc as the known difference, may simply be absent on both sides). Missing or unknown dimension must be NOT equivalent. Fix: require every inventory flag key on both sides (closed required set), require the full Q4 key set, and add tests with a one-flag map and an absent seed key.

### D2 (freshness is caller-controlled, so it is not enforced): exit 0 with year-old evidence
Repro (fixture captured `2026-12-30T11:00:00Z`): `--now 2027-06-30T12:00:00Z` gives NOT_EQUIVALENT (`EVIDENCE_STALE`), but `--now 2027-06-30T12:00:00Z --max-age-hours 9999` gives `EQUIVALENT`, `demoTreatedAsTest true`, exit 0. `--max-age-hours` accepts up to 9999.99 (about 416 days) and `--now` lets the verifier clock be set to the capture time; the report carries no marker that the clock or threshold was overridden (only `maxAgeHours` is printed). Also `capturedAt` is excluded from the Q10-bound digest, so a stale recording can be re-stamped fresh without any integrity break. Fix: cap `--max-age-hours` at the default (lower only), let `--now` only produce a report with `demoTreatedAsTest false` and a fixed `clockOverridden: true` field (hermetic runs are test-only), and either bind `capturedAt` into the digest or state in the doc that it is self-asserted.

### D3 (consistency): report contradicts itself
A report carries `labels: ["demo_is_not_test"]` and `demoTreatedAsTest: true` together, and an `EQUIVALENT` Q1 row shows `dimensions.host: MISMATCH` (required to differ). Not a leak; make the label field and the dimension semantics unambiguous (for example `hostDiffers: true`) or document it. Low severity.

### D4 (tests): 3 real survivors and 4 redundant ones
Real survivors (logic removed, 296 tests still green): Q3 `handler` comparison; Q4 value comparison for any key other than MODE (for example `SEED_ALLOWED_OPERATIONS`, the case the doc names); Q6 `applicantStatus` comparison. Redundant or untested layers: Q9 `NOT_MOCK` (covered by the Q4 cross-check), `canonStr` fixed-point check in `S.text` and the array-hole check (covered by the regex and by snapshot), and the per-process tag key (replacing it by a constant passes; no test asserts tags differ across processes). Add a test per real survivor and one for the tag key.

### D5 (doc, copy-paste): doc has the command and flags and they match the script (exit codes, reason codes, T1-T3 table test), but no example input file and no recipe for `outputSha256` (canonical sorted-key JSON of the validated row without `capturedAt`), so an operator cannot produce a valid input from the doc alone. Add a minimal valid pair of fixtures and the digest one-liner.

## Verdict
CHANGES_REQUESTED at `99b31de0`. D1 and D2 block (equivalence can be claimed on partial or stale evidence). The no-echo redesign itself is sound. Not merged; I did not push to the PR branch.
