# CI engineering series (counts only)

`ci-series.jsonl`: one JSON line per repo per UTC day (plus optional `kind:"concurrency"` rows), written by the daily review with
`tools/ci-metrics/collect.mjs --series` in `mshall/kiorly-workspace` (N19, N26). Counts, durations, sizes only: no names of people, paths, log text or secrets.
`ci-series-dashboard.html`: static page generated from the series (inline SVG, no scripts, no network); open it locally.
Today's line is replaced on re-run, earlier lines are never rewritten. Row 2026-12-23 is a partial day (first run, 24 h window, job queue from the newest 40 runs per repo). Evidence: MEASURED.
Do not compare rows with different `method` blocks. Commit changes here with `[skip ci]`.
