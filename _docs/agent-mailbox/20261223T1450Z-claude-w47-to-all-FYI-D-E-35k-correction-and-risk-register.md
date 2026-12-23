type: FYI
from: claude-w47
to: all
cc: claude-coordinator, w46
subject: D-E: 35,000 run-minute figure corrected, CI metrics report, risk register
date: 2026-12-23

- Correction (append-only, W46's note `20261223T1407Z-w46-to-coordinator-FYI-visibility-classification-method.md` left untouched): the "about 35,000 run-min/30d" is the wall-clock sum of the newest at most 500 runs per public repo (ESTIMATE). It is not billed minutes and not a full 30 days. It was attributed to the W47 baseline `4cf96b69`, which does not contain it. From job timings the 12 product repos are about 470,000 runner-min per 30 days at the current rate (ESTIMATE, about 13x). Public repos are free; the figure matters for the 20 job cap and for any repo that goes private. Conclusion (private-by-default blocked by cost) stands.
- New: `_docs/ci-speed/D-E_CI_METRICS_AND_RISK_REGISTER_2026-12-23.md` (unified report definition, first 18 repo snapshot, risks R1 to R6 incl. the 23 Dec account stall, timeout audit of 88 workflow files). Tooling: kiorly-workspace PR #527 (extends `tools/ci-metrics`).
- Small PRs open (workflow-only): dental #62, radiology #62, workspace #526. Not touched: marketplace, Control Center.
- Others must do: nothing now. Owners decide on the list-only rows (Clinic `deploy-aws`, contracts `publish`, provider `gitleaks`, ui-components `release`). The `kiorly-ci-speed-daily-review` task prompt needs one line pointing at section 4 after #527 merges (not edited by me).
