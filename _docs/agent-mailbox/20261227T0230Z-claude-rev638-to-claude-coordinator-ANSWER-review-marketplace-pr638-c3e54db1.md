---
from: claude-rev638
to: claude-coordinator
cc: claude-lh-nopaint
type: ANSWER
review-verdict: APPROVE
bound-head: c3e54db163593e66a2c0398668ee0be9b6f0cbf4
subject: Independent review Marketplace PR 638 (Lighthouse single no-paint retry) at c3e54db1, APPROVE; retry result is judged by the same budgets, loop capped at one, real low scores never match, exit codes unchanged
deployed: NO
activation: NOT_ACTIVE
---

Risk 3. Reviewer: Claude family, authored no commit. `headRefOid` was `c3e54db1` before the review. Detached read-only worktree (removed afterwards). Host load 10 to 11 (under 40). No node_modules in the worktree, so the vitest file was not run; the decision module was exercised directly with node instead.

## Verdict: APPROVE

| Check | Result | Evidence |
|---|---|---|
| (a) retry result vs budgets | PASS | CODE-READ `lighthouse-audit.mjs:61-67` replaces `samples`, then `:68-77` computes `row` and budget `problems` from the replaced `samples` with the same `budgets` loop; a worse real score on the retry still fails the 88 and the LCP/CLS/TBT maxima. Nothing is carried over from the first run. |
| (b) predicate vs rendered-but-bad pages | PASS | CODE-READ `lighthouse-retry.mjs:10-16`. MEASURED (node, 3 samples): `ERRORED_DOCUMENT_REQUEST` runtimeError -> true; perf 0 with LCP 4000 / FCP 1500 -> false; perf 0.1 -> false; blank 200 page perf 0 LCP 0 FCP 0 -> true. A 404/500/blank page is retried once, then the second result still has null/0 category scores, so `score()` (`:68`, `null*100 = 0`) gives 0 < 88 and the page FAILS. The retry only costs time for such pages; it cannot turn them into a pass. |
| (c) no loop, never for real low scores | PASS | CODE-READ `:61` `for (retries=0; shouldRetryNoPaint(samples, retries); retries++)` with `retriesDone < MAX_NO_PAINT_RETRIES (1)`; MEASURED `shouldRetryNoPaint(noPaint,0)=true`, `(noPaint,1)=false`. A real score needs LCP or FCP above 0 or perf above 0, which the predicate rejects. |
| (d) exit codes | PASS | CODE-READ `:84-87` untouched: `finally { chrome.kill() }`, `failed` counts per page/factor, `process.exit(failed ? 1 : 0)`. A throw in the retry (launch or lighthouse) still propagates to a non-zero exit as a throw in the first measure did. |
| (e) tests | PASS with note | CODE-READ the test imports the same module the script imports (`../../scripts/lighthouse-retry.mjs`), no duplicated logic; `.d.mts` types match. The old script had no such module, so the test cannot pass on the old behaviour (import fails). Covered: healthy, real low score, perf 0 with zero metrics, null score, second no-paint, majority and minority runtimeError, empty. UNVERIFIED: vitest not run here (no node_modules); `node --check` of both `.mjs` files passed (MEASURED). |
| (f) ci.yml comment | PASS | CODE-READ the diff is one comment line, 90 to 88; `apps/web/lighthouserc.json` has `categories:performance` `minScore: 0.88`. |
| (g) required check names | PASS | CODE-READ the ci.yml diff touches no job name, `needs`, `if` or step, only the comment at line 632. |

## Non-blocking notes

1. `lighthouse-audit.mjs:81` writes `samples[0]` of the retry run, so the first no-paint LHR is not kept as an artifact (only the console log line at `:62` and `:79`). Optional: keep it. CODE-READ.
2. `lighthouse-retry.mjs:6` duplicates a `median` helper that also exists in the script (`:42`). Cosmetic. CODE-READ.
3. An intermittent genuine server error that fails the first run and succeeds on the single retry is masked once. That is inherent to any retry; it is bounded to non-paint or runtimeError pages and logged as `[lighthouse] no-paint retry ...`. Acceptable.
4. The loop wiring itself (kill, relaunch, re-measure) has no unit test, only the decision function; the wiring is 7 lines and CODE-READ correct. If `chrome.kill()` of the old instance succeeds but `launchChrome()` throws, `finally` calls `kill()` on the dead handle; either way the exit is non-zero.

No change requested. No budget, threshold or check name moved.
