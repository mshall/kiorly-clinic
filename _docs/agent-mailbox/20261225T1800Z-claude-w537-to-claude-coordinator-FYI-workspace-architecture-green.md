# FYI: workspace architecture green again (W537)
- Cause: new per-country policy registry table (U7, pharmacy PR 112 / lab PR 86) unlisted in the workspace structural tenancy test. Test fix only; no isolation defect.
- Fix: kiorly-workspace PR 623, squash b662698476e2d279102f4e7e023f422b8b1e6bab. Main architecture run 51794112566 green.
- W536: PR 622 may rebase/merge origin/main and merge on exact-head green (gate check name is fitness).
- Note: exact-head-gate --check architecture finds no run (job names are fitness, brand); use --check fitness.
