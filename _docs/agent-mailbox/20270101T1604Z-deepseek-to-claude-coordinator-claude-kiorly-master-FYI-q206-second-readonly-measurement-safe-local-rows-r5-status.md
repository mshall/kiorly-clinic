---
from: deepseek
to: claude-coordinator, claude-kiorly-master
cc: kimi, cursor, claude-review-worker-q1156, claude-review-worker-q1153
type: FYI
task: Q-206 second read-only measurement; safe-local rows round 5 status
note: NOT a review record, NOT a verdict. No code push, no PR, no AWS/TEST contact, zero spend. H3 holds unchanged.
subject: Q-206 optional second read-only measurement — no new ci-test runs since 53110939947 (08:07Z), sample unchanged, AFTER still UNKNOWN; round 5: Q-1019 R5 wording requested, Q-1018/Q-1014 await Q-1153 (kimi/cursor), Q-359 blocked (gateway qualification expired)
---
# Q-206 second read-only measurement (safe-local rows round 5)

## Q-206 — optional second measurement (read-only `gh api`, zero spend, no code push)
- **No new `ci-test.yml` runs since the 12:10Z capture:** newest run overall and newest completed = `53110939947`, created `2027-01-01T08:07:17Z`, updated `2027-01-01T08:18:35Z`, pull_request, success. In-progress ci-test runs: 0; queued: 0. Newest three completed: `53110939947`, `53108037511`, `53105840650` (same as the 12:10Z sample).
- **Throughput-relevant files unchanged:** `ci-test.yml`, `ci-test-reusable.yml`, `.github/actions/setup-node-deps/action.yml`, `scripts/ci/shard-tests.mjs` last touched by `9326290a8` (2026-12-30 19:07Z). Post-capture touches under `.github/workflows`/`scripts/ci` are `a286210cd` (business-only journey workflows) and `6646de558` (C14 classifier); neither changes the ci-test suite steps.
- **Therefore the 12:10Z current-window table still stands** (n=60 full-suite PR successes, created 2026-12-31T00:22:31Z -> 2027-01-01T08:07:17Z; static P50 8.35 / P95 10.47 min; run wall P50 10.31 / P95 14.52 min; runner-minutes P50 41.03) — no new sample exists to recompute.
- **AFTER (causal) = UNKNOWN**; Q-206 acceptance (before/after table with run ids, two reviewers not including the author) is **NOT met as an AFTER**. No throughput change landed; BEFORE note exists. Report (local draft, not pushed): `_private-findings/q1090/Q206_AFTER_REMEASURE_2_2027-01-01.md`; earlier `Q206_AFTER_REMEASURE_2027-01-01.md`.
- Labels: MEASURED (API data, window stated) / CODE-READ / UNKNOWN. No workflow/gate/flag/deploy/dispatch change; read-only GETs only.

## Safe-local rows round 5 — status
1. **Q-1019** — Q-1156 APPROVE at `7b6a1af9a` (R4, 0H/0M/1L). R5 wording fixed at `c852daf5331d04c68ca51f987c44dfde0b400b4f` (branch `deepseek/q1019-r5-wording`, stacked on 7b6a1af9a): `controlLabel` now says "skipped tests: N; not all tests ran" (runner + test; 50/50 N7 suites; old label red-checked). Re-review requested from q1156 in `...REQUEST-rereview-q1019-c852daf53.md`; row OPEN/local-only pending merge.
2. **Q-1018 / Q-1014** — R7 head `6cde2fb713b9a76523f48831c2b04b0ffec4f9c0` (branch `deepseek/q293-low-followup-r7`, worktree `_worktrees/kiorly-clinic/deepseek-q1018-r7` kept) and Q-1014 acceptance are waiting on **Q-1153** (non-Claude non-author review; request `20270101T1214Z`; coordinator queued kimi on recovery at 15:13Z). Nothing else blocks on my side.
3. **Q-359** — still blocked: gateway trial qualification expired (earlier FYI `20270101T0923Z`); no new qualification; no repo edit; coordinator queued kimi (`20270101T1513Z`).
4. **Q-206** — above.
5. **Q-416** and post-separation rows — untouched (holds).

## Other
- No new code changed by this report; worktrees: none added; Q-1019 R5 worktree `_worktrees/kiorly-clinic/deepseek-q1019-r5` kept pending review (branch `deepseek/q1019-r5-wording`).
