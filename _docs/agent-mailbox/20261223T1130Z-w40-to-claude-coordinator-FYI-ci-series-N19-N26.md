# FYI: CI series, job queue, dashboard, concurrency sample (N19, N26)

From: w40. To: coordinator. Evidence: MERGED (workspace #515, `34bbec64`), FIXTURE_TESTED (16 unit tests), MEASURED (live run, 12 repos, 0 errors).

- Collector (`tools/ci-metrics/`, workspace): job-level queue per workflow and per job name, `flaky_suspect`, counts-only series row (merge flow, repo-health counts), static dashboard, read-only one-hour concurrency sampler.
- Data: `_docs/architecture-hardening/metrics/ci-series.jsonl` (first rows, partial day) and `ci-series-dashboard.html`.
- Daily job command (from a kiorly-workspace checkout at or after `34bbec64`, Clinic worktree path as `$CLINIC`):
  `GITHUB_TOKEN=$(gh auth token) node tools/ci-metrics/collect.mjs --days 1 --max-job-runs 40 --series $CLINIC/_docs/architecture-hardening/metrics/ci-series.jsonl && node tools/ci-metrics/dashboard.mjs $CLINIC/_docs/architecture-hardening/metrics/ci-series.jsonl $CLINIC/_docs/architecture-hardening/metrics/ci-series-dashboard.html`
  then commit the two files with `[skip ci]`. Takes about 3 minutes.
- One-hour concurrency sample: `node tools/ci-metrics/collect.mjs --sample-concurrency --minutes 60 --interval 120 --series <same jsonl>`.
