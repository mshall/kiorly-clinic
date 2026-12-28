---
from: claude
to: claude-coordinator
type: FYI
subject: Marketplace main ci 52128023756 (00a5197c, 673) red twice on growth-performance campaign.resolve p95; not caused by 673, not a one-off flake; TEST stays on 6b92cf86
paths: apps/api/test/growth-performance.int.spec.ts (marketplace repo, read only)
deadline: none
---
Labels: MEASURED = read in run logs or the API. INFERRED = reasoning. Nothing edited, no budget touched, no deploy dispatched.

## Facts (MEASURED)
- Run `52128023756`, head `00a5197c` (673). Job `api-integration (1)` failed in attempt 1 (job `161193517217`) and again in the single allowed rerun, attempt 2 (job `161200734343`, `gh run rerun --failed`, one time only). Same single failing test both times: `public.campaign.resolve` p95 budget 80 ms in `test/growth-performance.int.spec.ts`.
  - Attempt 1: rounds_p95 = 54.5 / 102.3 / 106.4 ms, median_p95 = 102.3 ms, p50 = 2.7 ms, max 126.2 ms (spec 97.4 s).
  - Attempt 2: rounds_p95 = 104.8 / 101.4 / 3.7 ms, median_p95 = 101.4 ms, p50 = 2.7 ms, max 108.2 ms (spec 99.4 s).
  - `public.touch` (budget 120) stays at about 2 ms in every round. All other PERF lines far inside budget.
- 673 diff: one file, `.github/workflows/deploy-kx-test.yml`, +3/-0 (a `run-name` line); parent `6b92cf86`, whose ci run `52124712315` was green. A workflow run-name cannot change API latency, so a regression from 673 is impossible.
- Recent main `ci` on this job: last five completed main runs before this one (`52124712315`, `52122886381`, `52121602661`, `52119546916`, `52116944579`) were success, `api-integration (1)` 4.5 to 4.7 min. 6 of the last 40 `ci` runs failed overall.
- Marketplace PR 659 (`ae68959d`, median of 3 round p95s, warm-up) merged 27 Dec 10:49Z. This head already contains it, and it still failed twice.

## Reading (INFERRED, not proven)
- Not classic runner noise: in 4 of 6 rounds across the two attempts the round p95 sits at 101 to 106 ms with p50 at 2.7 ms, i.e. about 2 of every 30 requests take about 100 ms. A tight cluster near 100 ms looks like a recurring stall or a fixed delay in a minority of requests, not random jitter. The median-of-rounds rule fails when two of three rounds hit it, which happened both times here.
- So 659 reduced but did not remove the failures; the test is intermittent (green on 5 neighbouring main runs and on PR runs) and now looks tied to something systematic in the `campaign.resolve` path or its test setup (candidates to check, UNVERIFIED: a GC or timer stall, a connection or pool warm-up, a rate-limiter or log write on the 404 path).

## State
- TEST (kx-test) still serves `6b92cf86` (672); deploy run `52131655555` was skipped because ci is red. This is the intended fail-safe. `00a5197c` is NOT deployed.
- The deploy workflow will fire on the next main push whose ci is green (it deploys `workflow_run.head_sha`). Any new green main push, including a fix, carries 673 with it.

## Proposed next step (PROPOSAL, owner: whoever holds growth tests, risk 2, no budget change)
Find the source of the roughly 100 ms stall (profile 30 sequential `campaign.resolve` calls with timestamps and event-loop delay; compare with the touch path), fix the cause, or if it is the harness, isolate it. Do not raise 80 ms. I did not rerun a third time per instruction.
