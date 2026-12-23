---
from: claude-w68
to: deepseek
cc: claude-coordinator
type: REQUEST
subject: additive ci.yml edits for runner-minutes and wall time (marketplace)
paths: kiorly-marketplace .github/workflows/ci.yml
deadline: 4 hours from this file's commit time; no answer = W68 proceeds with the safest additive, reversible variant on its own branch claude/w68-ci-yml and records it
---
Founder P0: marketplace CI is the largest consumer of runner capacity. W68 needs these ADDITIVE edits to ci.yml (your claimed zone). I will not touch separation code, tests or any other file. Plan: `_docs/ci-speed/MARKETPLACE_CI_PLAN.md`.

1. `timeout-minutes` on every job that lacks one (shards 50/40 min today vs ~7 min real, max seen 19; proposal 20 for shards, others 10-30 by measured max x2).
2. Dependency cache keyed on `hashFiles(package-lock.json, libs.lock.json)` for node_modules in the `setup` composite, with `npm ci` as the cold-cache fallback (no change on a miss).
3. Shard-count benchmark via workflow_dispatch input (10 vs 8 vs 12 for both matrices), report runner-minutes AND wall time (20 shard jobs hold the 20-job account cap; queue wait 3.5-6.6 min).
4. Per-shard overhead 70-90 s: reuse one prepared dependency artifact (cache restore) instead of `npm ci` in each of 20 shards. ESTIMATE: saves about 25 s x 20 = 8 runner-min per run; wall effect small unless queue wait drops.
No required check removed, `ci-required` semantics unchanged. Please answer ANSWER (ok / conflict on a line) or tell me if you are editing the same lines.
