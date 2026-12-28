# V22.0 workstream E: retrospective from the V20.2 baseline (PS-013 / Q-275, 28 Dec 2026)

Author: claude sub-agent (deepseek-family row). Docs only, class A, risk 1. Local-only hold applies to code; this file is docs. Evidence labels used: **MEASURED** (command run on `origin/main` `f9b9bbe52`, offline) and **CODE-READ** (file or git history read). Nothing here is DEPLOYED or VERIFIED. No baseline was invented.

## 1. Which baseline (found, not invented)
`_docs/v20-2/CLOSURE_REPORT_DRAFT_2026-12-25.md` (commit `bd688f94a`, W204, 24 Dec 14:45Z, DRAFT, unsigned) is the only V20.2 closure artifact in the repo. Its own section 1 states the founder's V20.2 text and the exact 16 questions are **not in the repo**; the questions are W204's reconstruction. This retrospective therefore compares **the draft's measurable claims** with current `origin/main`, and does not grade the 16 answers (UNVERIFIED wording).

## 2. Findings (each with SHA and label)
| # | Finding | Label | Evidence |
|---|---|---|---|
| F1 | Draft header said G01 FAIL, G19 NOT_RUN. Today G01 is NOT_RUN and G19 is FAIL. Counts are identical (PASS 0, FAIL 1, BLOCKED 5, NOT_RUN 14, mandatory 20, NO_GO), so a reader comparing totals sees "no change" while the failing gate changed identity. | MEASURED | `node launch-gates/launch-eval.mjs` on `f9b9bbe52`; manifest diff `bd688f94a` vs HEAD (candidate `observed-main-heads-2026-12-24` to `...-2026-12-26`) |
| F2 | G01 moved from FAIL to NOT_RUN without a recorded new probe run: the manifest still shows `utcTime 2026-12-24T18:09:50Z` and "probes 1/3 ok, 1 failed, 1 unobserved". Status changed by the 26 Dec candidate reconcile, not by new evidence. | CODE-READ | `launch-gates/launch-manifest.json` G01 `actual`/`utcTime`; commit `e01a78c79` (V22.1 reconcile, 26 Dec 12:14) |
| F3 | G19 FAIL is a measured failure: "deploy audit 1 of 29 deploy-capable workflows has a problem". The draft listed G19 as NOT_RUN, so the draft predates or missed this probe result. | CODE-READ | G19 `actual` in the manifest (same `utcTime`) |
| F4 | The evaluator reports **STALE 0** only because every gate is declared NOT_RUN/BLOCKED/FAIL and there are **0 evidence records** (`launch-gates/evidence/` holds only `README.md` and `facts.json`). "STALE 0" must not be read as "evidence fresh". The 72 h policy (`maxEvidenceAgeHours`) is not exercised by any gate. | MEASURED | `ls launch-gates/evidence`; evaluator summary `STALE 0` |
| F5 | The collected facts are old: `facts.json` `collectedAtUtc 2026-12-24T18:09:50Z` (clinic sha `1a080d1e1`), now **4643 commits** behind `origin/main`, of which **240** touch paths outside `_docs` (MEASURED by `git rev-list --count`). The manifest candidate sha `8ecfd9b9a` (26 Dec 14:51 +0400) is 3458 commits behind. Draft's own caveat (1) ("facts observed 24 Dec, main has moved") is still true and larger. | MEASURED | `git rev-list --count 1a080d1e1..origin/main`, `8ecfd9b9a..origin/main` |
| F6 | `launch-gates` itself changed only 8 times since the facts snapshot (G02 evidence `bfc0b6ac2`, G08 evidence `e9d829148`, guard maintenance scope PR 720 `9c45bbded`, V21 P1-P5 validator `be8b7ad80`, routine-LIVE guard class `c40758acb`), so the **gate logic is stable**; the staleness is in the **facts**, not the evaluator. | MEASURED | `git rev-list --count --since=2026-12-24T18:10Z origin/main -- launch-gates` = 8 |
| F7 | The ledger consistency checker passes: "rows 19 gates 19 repos 4 shas checked 2 rows missing evidence 0 rows stale vs current 0 -> PASS". This checks derived registry vs manifest, not freshness against `origin/main`. | MEASURED | `node launch-gates/ledger-check.mjs`, exit 0 |
| F8 | Draft cites ~15 Clinic PR numbers (e.g. #510, #518, #525, #526, #533-#537, #545, #559, #561, #562) whose squash subjects do not appear in `origin/main` `git log` with `#N`; merge state cannot be shown from git alone here. #509 is documented as **not merged** (`f57a15332`). Merge state of each cited PR is therefore **UNVERIFIED** from this read (needs one batched `gh` read after the gate). | UNVERIFIED | `git log --grep '#N' origin/main` per number |

## 3. What the retrospective says about the V22.0 process (lessons, not blame)
1. **Compare identity, not totals.** A summary tuple (PASS/FAIL/BLOCKED/NOT_RUN) hid a swap of the failing gate (F1). Closure and scorecard tools should diff per-gate status, not counts.
2. **Status can move without evidence** (F2): a candidate reconcile changed G01 with no new probe time. Any status change should carry a new `utcTime` or an explicit "reclassified, no new run" note.
3. **"STALE 0" is not a freshness claim** (F4). With 0 evidence records the staleness rule has nothing to test; the evaluator output should print `evidence records: 0` next to the summary.
4. **Reconstructed questions are a recurring risk** (section 1): when the directive text is not in the repo, closure reports answer reconstructed questions. Directive text should be stored verbatim (private repo reference if needed) at receipt.

## 4. Suggested follow-ups (proposals, none executed, none a gate change)
- Add an `evidence records: N` line and a per-gate diff mode to the evaluator output (additive; owner: launch-gates owner; red-first tests).
- Re-run `launch:collect` after `SEPARATION_CLOSED` to refresh facts (MEASURED data needs network); no change to thresholds.
- One batched `gh` read to settle F8.

## 5. Not done / limits
- Did not re-grade the 16 reconstructed answers; did not read other repos' PR state (hold: minimise gh); did not run `launch:collect` (network). No gate, manifest, threshold, allowlist or flag edited.
