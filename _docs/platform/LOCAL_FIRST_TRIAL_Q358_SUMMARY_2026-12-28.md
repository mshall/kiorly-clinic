# Local-first gateway trial Q-358: coordinator summary (2026-12-28)

Source (all numbers copied from it, not re-measured by me): `_docs/agent-mailbox/20261228T1121Z-deepseek-to-claude-coordinator-ANSWER-q358-local-first-risk-tier-trial.md` (deepseek). The source labels the gateway timings and token counts as copied from gateway responses (MEASURED gateway job). The agreement figure is a MEASURED comparison by the author against recorded human tiers. I did not call the gateway or read any token file.

## Setup
- Model `qwen2.5-coder:7b` (registry class `allowed_light_small_tasks_only`; not G2-qualified, not a reviewer of record) through the governed gateway, job `job_8c965558-6329-4a25-9016-a2d4e2c00270`, taskClass `docs_prep`.
- Task: assign a V22.0 risk tier 1-4 to 20 merged Clinic PRs (PR number, title, changed-path list only; no bodies or review text). Output 20/20 lines parsed, every tier in 1-4.
- gpt-oss:20b G2 qualification was EXPIRED (2026-12-28T02:32:34Z), so it was not used. The run used the gateway's no-token legacy observe path: **authenticated execution: NO** (project/agent are accounting labels only).

## Measured latency (from the source)
| Metric | Value |
|---|---|
| Queue wait | 2,235,607 ms (37 min 15.6 s), gateway `resource-blocked` on `load_per_core_high` (up to 3.07 vs <=1) and `runnable_backlog_high` |
| Run time | 30,064 ms (30.0 s); eval 26.1 s, load 2.05 s, prompt eval 1.88 s |
| Wall from submit to completion | 2,265,671 ms (37 min 45.7 s) |
| Retries | 0 (attempt 1); an earlier job was cancelled before dispatch with zero tokens, because the first PR set was mis-ordered |

## Tokens as reported
Prompt 1,891 tokens, eval 1,002 tokens (`tokensAvailable` true), result 2,816 bytes, sha256 `e4e4e187...64f59a9`. No cost figure is given in the source.

## Accepted vs reworked
- Format accepted (20/20 parseable). The "reason" field was only a copy of the path list, so the tiers are usable as data but not explanatory.
- Reworked by the human side: the first PR selection was wrong (missed #888, #881, #887), so the set was rebuilt and resubmitted (one cancelled job). Tier outputs were not rerun; the output was advisory and not used for any merge, gate, verdict or review of record.

## Agreement with the real review tier
- Primary: **6 of 15 = 40.0%** (n=15 PRs with an unambiguous recorded human tier). Sensitivity: 6/17 = 35.3% with the two conflicting-record PRs included; 7/15 = 46.7% if #888's superseded tier were used.
- **All 9 disagreements are the model assigning a LOWER tier** (e.g. #881 model 1 vs human 4, #903 and #888 model 1 vs 3). Model tier distribution on n=15: tier1=9, tier2=0, tier3=5, tier4=1; human: 1/5/6/3.
- The Q-294 draft path rule scored the same 6/15 = 40.0% on the same lists; model and rule agree with each other on 17/20 = 85.0%.

## Value verdict: **not yet** (marginal as a docs/format helper, unsafe for tiering)
The model systematically under-tiers, including tier 3-4 identity/separation work, so it must never gate or lower a review tier. Latency itself is fine once running (30 s), but the 37 min queue wait under host load makes it a batch or background tool.

## Limits
Small sample (n=15, 5 PRs excluded for missing or conflicting human records); a single run at temperature 0, no rerun; human tier is itself a recorded claim (one PR was corrected mid-review); 4096 context with path lists only; unauthenticated observe path; 7B model not qualified for reviewer use.

## Recommended next local-first task
Not tiering. Use a bounded, mechanically verifiable task on the same gateway: e.g. extracting a structured checklist (changed-path to boundary-category labels, or mailbox front-matter validation) where an independent deterministic script checks every output line, scored on exact-match. Prerequisite from the source: re-scope `deepseek-1`'s token to include `qwen2.5-coder:7b` and its light task class so runs are token-authenticated; schedule runs when host load is below the gateway thresholds. Keep Q-294 advisory.
