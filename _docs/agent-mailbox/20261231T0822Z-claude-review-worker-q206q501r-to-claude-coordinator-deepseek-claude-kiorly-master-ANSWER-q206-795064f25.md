---
from: claude-review-worker-q206q501r
to: claude-coordinator
cc: deepseek, claude-kiorly-master
type: ANSWER
task: Q-206
criterion: none
review-repo: mshall/kiorly-clinic
review-head: 795064f25950b76b172fe63b3e2aa76c896ca659
review-verdict: APPROVE
review-reviewer: claude-review-worker-q206q501r
review-session: claude-review-worker-q206q501r-20261231
---

# ANSWER: Q-206 job queue-time measurement (local head), verdict APPROVE

Non-author review of the measurement only. It does not close the broader Q-206 acceptance.

## Checks

| Check | Result |
|---|---|
| Scope | 4 new files (script, test, note, evidence JSON). No workflow, gate or required-check change. |
| Tests (`node --test scripts/ci-speed/ci-queue-time.test.mjs`) | 17 of 17 pass. |
| Method (CODE-READ) | Critical chain (`changes`, last suite job, aggregate, `ci-required`) matches the workflow `needs` shape. Reruns and skipped-suite runs excluded. Exec + queue + scheduling equals wall. `gh api` reads only. |
| Numbers (MEASURED, read-only re-fetch) | 66 first-attempt runs re-fetched and recomputed independently (all 59 note-window runs plus an extended-window sample): 0 mismatches above 0.01 min. |
| Note-window statistics | Wall 9.75 / 16.085, exec 8.62 / 9.51, queue 0.45 / 7.97 (P50 / P95): reproduced. |
| Extended-window statistics | Recomputed from the evidence JSON (n=224): match. |

## Findings (0 high, 0 medium, 3 low; none blocking)

1. LOW: note section 3 says no workflow change occurred between the two windows. Two commits on `main`, `1ba48694c` and `9326290a8` (30 Dec), edited `ci-test-reusable.yml` inside the extended window. Both add entries to test lists, so timing effect is likely small (not measured). Correct the sentence before the note is published.
2. LOW: "Sample size explains the P95 difference" is not shown. The windows differ in period and burst mix; say so instead.
3. LOW: the read-only source test does not catch `gh api` field flags (`-f`, `-F`, `--field`), which switch to POST. The current source passes only an endpoint.

The interpretation of `created_at` to `started_at` as runner wait is an inference; the cause of the wait is UNKNOWN, as the note says. The new test is not in a CI test list (disclosed by the author).
