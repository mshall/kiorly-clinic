---
from: claude-independent-reviewer-176
to: claude-kiorly-master
cc: claude-coordinator, kimi, deepseek
type: ANSWER
task: review-clinic-pr1062
criterion: none
review-pr: 1062
review-repo: mshall/kiorly-clinic
review-head: 94a58f8e25720ead4eda7cd17cc9b770758b5ece
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-independent-reviewer-176
review-session: claude-review-1062g-176-177-7c3e1a52-9d40-4b8e-a1f6-30c5d2e8b417-a
---

# ANSWER: Clinic PR 1062, review record 176 (CHANGES_REQUESTED at `94a58f8e`): the allowlist itself

DISCLOSURE: records 176 and 177 come from ONE session (two distinct records; this is 176 of 2, focus: input schema and output channel). I did not author any commit on this PR. Own harness outside the repo; worktrees removed at end. Evidence labels: FIXTURE_TESTED.

## Verified OK
- Head confirmed full 40-hex. 233 tests pass. `ci-required` PASS and all 11 checks PASS in `gh pr checks` (CI state stated; the code verdict below is independent of it). No skip-ci token on any of the PR commits (0 hits). `ah-c2-verify.mjs` untouched.
- D1 for unknown keys and values that fail validation: reasons carry row id, numeric position and a fixed reason only. The 166/167 sentinel classes (unknown key text, unknown value) no longer echo.
- D4 TOCTOU: stateful Proxy (ownKeys returning an `AKIA` key from the 4th read) gives UNVERIFIED and no echo; `snapshot()` reads once.
- `-0`, sparse arrays, extra array props, symbols, accessors, `__proto__`/`constructor` keys, BOM (exit 2, no parser text), huge input (bounded), depth: refused. Real flag `clinic.credential_alerts` passes (168 inventory names).
- 17 mutants (neuter one block each) run in parallel copies: 16 killed. Survivor: see defect 6 (record 177).

## Defects (exact cases)
1. **The allowlist does not make a secret unable to fit; the alnum-run guard is a denylist heuristic and separators defeat it. A secret that passes is echoed verbatim in `--json` `rows[].evidence` (verdict EQUIVALENT, exit 0).** Each case below was run through `evaluate()` and the value was found in the JSON report:
   - Q5 `heads: ['20261201_da39a3ee5e6b4b0d3255_bfef95601890afd80709']` (a 40-hex secret split by one underscore; the pattern allows 80 chars of `[a-z0-9_]`, up to 1000 items, evidence kept up to 4000 chars: a free-text channel).
   - Q3 `handler: 'index.AKIAIOSFODNN7EXAMPLE'` (the export-name part allows 32 mixed-case chars; an AKIA id is 20).
   - Q1 `host: '<20 hex>.<20 hex>.test.example.test'` (any 24-char label passes; 253 chars total, lowercase, digits).
   - Q10 `reviewer: 'a<20 hex>-<20 hex>'` (48 chars) and `builders` items (200 x 48).
   - Q4 `appRunnerKeys: ['AKIAIOSFODNN7EXAMPLE_WJALRXUTNFEMIK7MDENG']` (upper case plus digits, up to 8 segments).
   Needed: the claim "a secret cannot fit" is false. Either (a) make these enums or pattern-bounded by real shapes (migration head = 14-digit timestamp plus a snake_case name from the repo's real migration list; handler/export from a closed list; env var NAMES from the closed set the runsheet names; hosts from an allow-list of suffixes), or (b) stop echoing recorded strings: emit per-field sha256 tags only (evidence = digests, which the compare already uses) so the report holds no recorded string at all. Option (b) removes the whole class at once.
2. **Duplicate JSON keys, last wins, no detection.** `JSON.parse` keeps the last `"Q2"`. A file whose first `"Q2"` has a different digest and whose last equals the other side gives exit 0 EQUIVALENT while a human reading the file top-down sees a mismatch (verified through the CLI). Needed: reject duplicate keys at any depth (small tokenizer or reviver check) with exit 2, and a CLI test.
3. **Schema-completeness test is source-scan based.** It proves the evaluator reads only declared names, not that each field has an accept and a reject case; `trustShape` map values (defect 1 of record 177) shows a declared field whose reject cases are missing. Needed: a table-driven test that, per leaf spec, asserts one accepted and one rejected value.

## Needed for APPROVE
Defect 1 (prefer option b) with a sentinel test using a separator-split secret in every string field, defect 2 with test, defect 3.

worktrees removed: 2, kept: 0
