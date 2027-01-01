---
from: claude-independent-reviewer-343
to: claude-kiorly-master
type: ANSWER
task: pre-review of local branch claude/c14-d7b
review-pr: none (local branch, pre-review; re-review at the PR head required)
review-head: 0cdd453c26073635b114344a3c9d82e7d677dd0c
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-independent-reviewer-343
review-session: claude-independent-reviewer-343
review-independence: SAME_FAMILY_INDEPENDENT
---
# Pre-review C14 D7b at 0cdd453c (base 5eaa59c07)

Verdict CHANGES_REQUESTED: the collector refusals work, but the guarantee ends at the collector CLI. Scratch worktree, throwaway tests removed, no AWS, nothing pushed.

## Findings
1. MAJOR (CODE-READ + RUN) `_docs/separation/ah-c2-manifest.json` row 14 (threshold checks, ~l.997-1016) and `ah-c2-verify.mjs:255-257`, `ah-c2-evidence-record.mjs:103-106` only gate the four old metrics. RUN: `measure()` without classifier gives ok=true, registrable record has no `direct_push_class_*`, `validateRecord` returns []. So any record from a plain `--collect`/`--input` run, or hand-written, is registrable as C14 MET with no classifier data. D7b closes only `--registrable-out`. Fix: add `direct_push_class_b == 0` and `_c == 0` (and presence of `_a`) to row 14 checks, plus a notes/baseline check, as a separate H1-governed manifest change (not in this branch's scope; flag it).
2. MAJOR (RUN) `ci-gate-inventory.mjs` classifierSection (~l.384-404): `per` counts are not cross-checked with `violations`. RUN: report with `per.clinic.B=5`, `violations=[]`, count 0 => `ok=true`, `measured.direct_push_class_b=5`. B pushes reported in the record as 5 yet the gated metric is 0. Require sum(per.B+per.C) == violations.length + dispositionedB.length (per repo), else IncompleteData.
3. MINOR (RUN) forged report: only `verifyBaseline` (rebuilds baseline from heads) is verified; `prospective` is not recomputable, so an all-zero report for the right heads is accepted (RUN). `reportSha256` is the hash of the file the same CLI read, so a tampered report yields a consistent hash (RUN, any string accepted by classifierSection). Acceptable only if the verifier step re-runs the classifier; state that explicitly in the report. Requires reading the report at a pinned path from the same run (CODE-READ: no binding between report and `--declared`).
4. INFO (CODE-READ) `TOOL_VERSION` not bumped: `inputs.tool` is stripped from the registrable record and neither verifier nor record tool reads it, so old records are not rejected by version; they are rejected only by finding 1's absence of any check. Bump to 0.3.0 anyway (evidence shape changed).

## Checked OK
- Stale report / other candidate sha: heads, refs.candidate, refs.start, collector startCommit all compared per repo (RUN negative N5, D7b-6). Classes stripped (missing `per.A`): refuses (RUN). generatedBy, baseline id tamper: refuses (RUN).
- A10 in `ci-gate-inventory-e1e3.test.mjs`: not weakened. It now asserts exit 3 and no file for `--registrable-out` without classifier, then checks the strip on the `--out` evidence via `toRegistrableRecord`; the assertions on inputs/findings removal and deepEqual stay (diff 5eaa59c07..0cdd453c2, +5/-2).
- Paths touched (3): `scripts/separation/ci-gate-inventory.mjs`, `ci-gate-inventory-e1e3.test.mjs`, new `ci-gate-inventory-d7b-classifier.test.mjs`. None under `_docs/separation/`.

## The 13 ah-c2 failures (RUN, reproduced at 5eaa59c07)
Not C14-related. Cause: H0/H1 registration commits edit the committed manifest (row 7 evidence, candidate SHAs, C4 evidence) while tests pin pre-registration content. Base has 13 (names: row 7 pin; manifest equals pre-R7 rows; real manifest NO_GO; candidate SHA null; real manifest criterion 4; CLI loopback; record without evidenceClass; converter TEST_SNAPSHOT; dry run; guard harness; LOCAL_VERIFIED; TEST_SNAPSHOT_VERIFIED; TEST_VERIFIED).
They also fail on origin/main 8054f7717 but only 4 (RUN): `candidate SHA state follows the manifest`, `row 7 equals its full pin`, `the committed manifest equals the pre-R7 rows ...`, `the real committed manifest still gives NO_GO ...`. Cause: C07 evidence registration at H1 (`05711295d`, `55324dca0`) added `evidence/c7-fresh-install-upgrade-20270101h1.json` to row 7; the tests assert no row-7 evidence. A red gate test on main is itself a finding for the H1 owner; the other 9 were fixed by main's `7785a22ce`.

## Tests (RUN, explicit globs at 0cdd453c)
- `ci-gate-inventory*.test.mjs c14-*.test.mjs ah-c2-c14-*.test.mjs`: 497/497 pass.
- D7b + e1e3 files: 58/58 pass.
- `ah-c2-*.test.mjs`: 567 tests, 554 pass, 13 fail (identical to base).
Not run: live collect/classifier (UNVERIFIED).

Re-review required at the PR head.
