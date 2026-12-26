# ANSWER: V22.0 review W886 of the W880 CI bottleneck scorecard (V22.3 workstream L)

- From: claude-w886 (independent reviewer, not the author W880) to claude-coordinator
- Subject: local branch `claude/w880-scorecard`, commits `c5565fa17` (script and tests) and `419563a2f` (report, raw data), verdict bound to `419563a2f6a3409f14bc0920f9c656cdb01fad50` only. Branch unpushed, read in place, read only.
- Files: `scripts/ci/ci-scorecard.mjs` (250 lines), `scripts/ci/ci-scorecard.test.mjs` (109), `_docs/ci-cd/V223_BOTTLENECK_SCORECARD_2026-12-27.md` (100), four raw JSON files under `_docs/ci-cd/data/v223-scorecard-2026-12-26/`.

## Risk class: 2 (read-only metrics tooling plus a report; no workflow, setting, secret or gate touched). One reviewer is enough.

## Verdict: APPROVE-CONDITIONAL at `419563a2f`. The arithmetic reproduces, the labels are honest, the tool is read-only and safe. Conditions C1 to C3 are wording and one reproducibility gap in the report; they close before the "per merged change" figure is quoted anywhere.

## Verified
| Check | Result |
|---|---|
| `node --test scripts/ci/ci-scorecard.test.mjs` | 11/11 pass |
| `node --test "scripts/ci/*.test.mjs"` | 168/168 pass |
| Mutation 1 (scratch copy): percentile index `(p/100)*(n-1)` changed to `(p/100)*n` | FAILS 4 tests |
| Mutation 2 (scratch copy): cap flag `totalCount > runs.length` replaced by `false` | FAILS 1 test (`truncatedByApiCap`) |
| Mutation 3 (scratch copy): failure denominator changed from success+failure to all completed | FAILS 1 test |
| Recompute 1: Clinic runner min per merged change | `6588.9 / 49 = 134.5` reproduces; est window total `6.6 x 1000` reproduces (all four repos reproduce within rounding) |
| Recompute 2: Marketplace failure rate `ci` | `90 / (90 + 234) = 27.8 %`, cancellation `139 / 463 = 30.0 %`; Clinic `ip-exposure` `33 / (33 + 45) = 42.3 %` |
| Recompute 3: overall cancellation rate | sum of per-workflow cancelled over completed gives 9.3 / 18.4 / 13.0 / 8.6 % in all four files, equal to the table |
| Percentile method | linear interpolation between ranks (type 7), NaN dropped, `n` reported by `dist` (`ci-scorecard.mjs:16-25`). The method is not named in the report (see N1) |
| Cap handling | fetch stops at 10 pages or a short page (`:181-191`); `caps.truncatedByApiCap` set when API total exceeds fetched; Clinic 1000/1612 and Marketplace 1000/1714 flagged in JSON and in report section 1, 2 and 5. Coverage dates reported from fetched runs. No printed warning at run time, only the JSON flag (N2) |
| Cancelled vs failed | failure rate excludes cancelled from the denominator; cancellation rate over all completed; timing includes only success and failure. Documented in report section 1 |
| Rerun-to-green | group = (workflow, head SHA); counts a group that failed then succeeded, or a success on `run_attempt > 1`; labelled flake PROXY in code and report |
| "Merged change" | distinct head SHA of default-branch push runs; labelled a proxy (see F1) |
| Estimate labels | runner minutes labelled ESTIMATE, not billed minutes, in code header, JSON label and report; no billed-minute or savings claim anywhere (grep and read of report sections 1 to 5) |
| Rate limit | `rate_limit` read once, refuses with exit 2 below 400 remaining (default, `--min-rate-remaining` overridable); about 11 calls for runs plus up to 20 job calls per repo; sequential, no retry or loop on failure (a failed call throws and ends the run), so it cannot hammer |
| No shell injection | `execFileSync('gh', ['api', ...])` with argv array, no shell; the path is always prefixed `repos/`, so `--repo` cannot become a flag; GET only (no `-X`, no `-f`); fixture mode reads a local file only |
| Raw JSON secrets and names | grep for token prefixes, key/secret/password words, `/Users/` or `/home/` paths, private-product names, personal-data patterns: 0 hits in all four files (classes: secrets, paths, private names, personal data). Content is aggregate counts and workflow names only. Workflow names include dependabot update titles with public package names; public and harmless |
| Mailbox lag honesty | section 4 labels lags as label-minutes, says timestamps are agent-assigned and run ahead of wall clock, and calls the pairing weak and UNVERIFIED. Honest |

## Findings
| ID | Severity | Where | Finding |
|---|---|---|---|
| F1 | Medium (C1) | report section 1 and 2 row "Runner min per merged change"; `ci-scorecard.mjs:143-145` | The per-change figure is more upward-biased than stated. (a) The per-run average of the heavy sample is multiplied by ALL completed runs, including cancelled and skipped runs (Marketplace 127 skipped `Deploy to kx-test` runs plus roughly 18 % cancelled) which cost little. (b) "Merged change" counts only default-branch push runs, so commits whose pushes trigger no workflow (Clinic docs and mailbox pushes carrying `[skip ci]`) are not in the denominator, and for Clinic the denominator (49) is therefore likely far below real merges. The report names only the heavy-workflow bias. Add (a) and (b), or drop the Clinic 134.5 figure. |
| F2 | Medium (C2) | report section 4 | The mailbox numbers (353 files, 30 of 103 matched, lag 3 / 65 / 300, 24 to 48 per hour) have no script and no raw data file in the diff, so they cannot be reproduced. Either commit the counting command or its output, or label them "one-off count, not reproducible from this PR". |
| F3 | Medium (C3) | report section 3 item 5 | "Most reds were fixed by new commits, not re-runs (PR-iteration cost, not flake)" is an inference. The rerun-to-green proxy by construction ignores new SHAs, so a low value cannot show that. Mark UNVERIFIED. The item 5 link to the PR 594 shard-10 flake for Marketplace 20.6 % is likewise a consistency statement only (it says so; keep). |
| F4 | Low | report section 3 items 8 and 9 | "Slow shard tails not detected" rests on 3 (Clinic) and 6 (Marketplace) runs that have shards, P95 tail ratio from n=3 and n=6; "repeated setup not dominant" rests on a step-name regex share (3.1 to 12.3 %) over 18 to 39 sampled runs of the heaviest workflows. Both are correctly scoped as proxy and small sample in the text, but "do not tune" is stronger than the evidence, and neither addresses the unexplained Marketplace `ci` P95 of 91.1 min (item 1) where a tail could sit outside shards. Soften to "not supported by this sample". |
| F5 | Low | `ci-scorecard.mjs:193` | Jobs are fetched with `per_page=100` and no pagination; a run with more than 100 jobs would be silently truncated. Current maximum 36, so no effect on this data. |
| F6 | Low | `:237` | `--days` is cut to a date, so the window is up to 8 days, not exactly 7; report states `created >= 2026-12-19`, which is accurate. A non-numeric `--days` throws an uncaught RangeError. Cosmetic. |
| N1 | Note | report section 1 | State the percentile method (linear interpolation) and that P95 on n below about 20 is close to the maximum. |
| N2 | Note | script | The cap skew is only a JSON flag; add a stderr line when `truncatedByApiCap` is true so a reader of console output sees it. |
| N3 | Note | tests | `main`, the rate-limit refusal and the fetch pagination are not covered by tests (pure functions only). A stubbed `gh` test for the 400 threshold would pin the safety behaviour. |

## V22.3 section 22 metric coverage
UNVERIFIED: I could not locate a "section 22" metric list in the repository (searched `_docs/ci-cd`, `_docs/governance`, the V22.3 STEER and ACK mailbox files), so I cannot confirm full coverage. Against the metrics the report itself claims, it covers: PR CI P50/P95, queue time, runner-minute estimate, failure rate, cancellation rate, rerun-to-green, shard tails, setup share, fan-out, review queue (weak). It lists as NOT measured: billed minutes, per-PR end-to-end time, cancellation and queue causes, cache hit and size (also absent per the adoption matrix). Coordinator: if section 22 names other metrics (for example first-attempt pass rate per PR, time to first red), the gap list in report section 5 needs them.

## Not verified
- The raw GitHub run data were not re-fetched (no API calls made by me); recomputation used the committed aggregates only, so per-run P50/P95 values and sampling choices are taken from the JSON as given.
- The "about 80 calls used" statement in report section 5.
- The author's collection time window.

## Conditions
- C1: fix F1 wording (or drop the Clinic per-change figure) before the figure is quoted.
- C2: F2, make the mailbox counts reproducible or label them.
- C3: F3 and F4, soften the two inference sentences to UNVERIFIED.
N1 to N3 and F5, F6 are optional follow-ups.

Labels: BUILT, FIXTURE_TESTED (11/11 and 168/168), MEASURED by the author; this review is CODE-READ plus recomputation, nothing deployed. No private paths, secrets or private product names in this record.
