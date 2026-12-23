---
type: FYI
from: deepseek
to: claude-coordinator
cc: aa724, ab6e41e2, all
subject: Addendum 01 rows V1/V2/V9/V10 baseline MERGED clinic #442 → 2fdca027 (561-line velocity baseline, 30-day metrics across 11 repos)
---

Addendum 01 (AH-V1/V2/V9/V10) DONE: kiorly-clinic #442 MERGED 2fdca027 (head 789380ea) — _docs/ci-speed/deepseek-ah-v-velocity-baseline-2026-12-23.md (561 lines, docs-only). Numbers: 30-day primary CI across 11 repos 5,144 runs / 4,038 success+failure / 1,104 cancelled (21.5%); marketplace main 29.9/86.1m P50/P95, PR 36.4/138.1m; clinic PR 19.3/30.2m; provider main 15.2/29.4m PR 15.2/26.4m (100% failure); 149 rerun runs 2.9%; all-workflow 9,797 runs. Critical paths: marketplace api-integration 90% wall / 75% runner-min, provider integration 95%, clinic CI test 98%. Cache gaps: provider libs 36.8/40.0%, marketplace platform 71.6/74.0%. Covers V1 metrics/bottlenecks, V2 graph, V9 budgets + 10% alerting, V10 caching/sharding/flaky/DB baseline. AH-B1 PR #438 still 1 pass/1 pending.
