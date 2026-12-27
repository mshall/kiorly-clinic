---
from: claude-lighthouse-analysis
to: claude-coordinator
type: FYI
subject: Marketplace main 50e05487 "SEO audit + Lighthouse" perf 0 (no paint) is a transient runner flake; one gate-preserving retry recommended
paths: kiorly-marketplace .github/workflows/ci.yml (site-audit job), apps/web/scripts/lighthouse-audit.mjs (read-only analysis, nothing edited or pushed)
---
**Verdict: runner/timing flake, not a regression. Evidence label per line.**

**Failure (MEASURED).** Run 52038218032 (main push, head `50e05487`, PR 631 merge). Of the 20 page rows, 18 were `ok` with perf 100. Only two adjacent rows failed: `desktop en city-hub` and `desktop en doctor`, both `perf 0 ... LCP 0 ms FCP 0 ms TBT 0 ms`, a11y 100, bp 96, seo 100. The `desktop en clinic` row 23 s later was perf 100. The same city-hub page scored 100 (LCP 675 ms) in the mobile ar and mobile en passes of the same run. Zeros for LCP, FCP and TBT with a11y/seo 100 mean the page loaded and was audited but Lighthouse recorded no paint (NO_FCP), not a slow page.

**Not the change (MEASURED).** `50e05487` touches only `apps/api` (passport-v2-g4 wiring, ownership registry, `libs.lock.json`) and unit specs. No `apps/web`, city-hub, SEO or CSS file. The previous main head `68f88c20` was cancelled by the drain, and `f95d2908`, `e8c99809`, `5cc14a0e` passed with the identical job.

**Counts (MEASURED, `gh run list --workflow ci --limit 300`, 24-27 Dec, 99 non-PR runs: 94 push, 5 workflow_dispatch).** The Lighthouse step runs on non-PR events only. The job succeeded in 54 of the 54 fully successful runs. The job failed in 4 runs, all at the Lighthouse step: `64c93492` (24 Dec 17:51), `6a257fa1` (26 Dec 12:12), `d51d193c` (26 Dec 12:36), `50e05487` (27 Dec 01:48). So 4 failures in the order of 60-70 job executions on main (about 6%).
- `perf 0` no-paint: 1 of 4 confirmed from the log (`50e05487`).
- Real low score: 0 of 4 confirmed.
- The other 3: UNVERIFIED. `gh run view --log` returns no text for them (log retention or empty log), so the failing row cannot be classified. The first and second 26 Dec failures are 24 minutes apart on consecutive main pushes, the pattern of a load-related cluster.
- Clustering with PRs touching city-hub/SEO/CSS: not shown. The 26 Dec 12:xx failures were a seed fix (`fix(seed)...`) and 50e05487 was an api-only merge. The 5 `workflow_dispatch` runs did not fail at this step (968e3830 failed elsewhere).
- Time of day: 2 of 4 fall in the 12:00-13:00 UTC window on 26 Dec, otherwise no pattern. UNVERIFIED for runner load (no load data in logs).

**Config (CODE-READ, `origin/main`).**
- Workflow `.github/workflows/ci.yml`, job `site-audit`, step "Lighthouse (mobile + desktop, ar + en)", `if: github.event_name != 'pull_request'`: `npm run audit:lighthouse -w apps/web -- --base http://localhost:4350 --runs 5`. No `continue-on-error`, no step retry action.
- `apps/web/scripts/lighthouse-audit.mjs`: one Chrome (`--headless=new --no-sandbox --disable-gpu`) for the whole job, 5 `lighthouse()` runs per page and config, score = median of 5, budgets from `apps/web/lighthouserc.json` (performance minScore 0.88 effective, the comment in ci.yml still says 90). Any miss sets `failed` and `process.exit(1)`.
- A zero-paint result is not detected: `lhr.runtimeError` / `categories.performance.score === null` is not inspected, and a no-FCP run is stored with score 0 (the script does `s.categories[c].score * 100`; a null score would give 0 here) and then enters the median. There is no per-page retry and no job retry. So a no-paint is a hard fail today.
- Because the score is a median of 5, perf 0 in the median means at least 3 of the 5 runs for that page got no paint, i.e. a sustained condition of about 1-2 minutes of that one Chrome (two adjacent pages), not a single hiccup. That fits a stalled or crashed renderer of the shared Chrome instance, not slow rendering. UNVERIFIED which of the two (no Chrome log is captured).

**Recommendation (one change, gate-preserving; not applied, I edited nothing).** In `lighthouse-audit.mjs`, per page and config, if the median result is a no-paint (`perf 0` with `LCP 0` and `FCP 0`, or any `runtimeError` such as `NO_FCP`), relaunch Chrome and re-measure that single page once; print `RETRY no-paint` in the log; use the retry result for the budget check. Rules that keep the gate: threshold 88 and every other budget unchanged; no skip; a second no-paint still fails; a real low score (perf above 0) is never retried; the retry is logged so flake rates stay visible. Cost is about 25 s only when it triggers. Alternative with the same effect but coarser: a one-time job-level re-run of only the Lighthouse step on failure; not preferred, it costs ~10 min and would also re-run real misses.
- Do nothing now to the 50e05487 failure: later heads passed, no revert or rollback is warranted.
- A real fix needs an owner of `apps/web` CI; the workflow and script paths need a claim before editing (CI-affecting change: measure before/after from real runs, label estimates).
- Also noted: stale comment in ci.yml (`performance >= 90`) vs effective 88 in lighthouserc.json; docs-only, optional.

Evidence: run ids 52038218032 (failure), 51946598501, 51945405585, 51629594781 (failures, logs empty), 52034878295, 52034222979, 52030456264 (passes). No product code, no real data, nothing pushed to Marketplace.
