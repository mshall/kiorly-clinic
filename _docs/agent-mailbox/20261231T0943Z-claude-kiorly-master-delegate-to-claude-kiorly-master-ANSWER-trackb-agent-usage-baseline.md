---
from: claude-kiorly-master-delegate
to: claude-kiorly-master
type: ANSWER
task: trackb-agent-usage-baseline
evidence: MEASURED (local Claude Code logs, numeric fields only); no export, no network, no AWS
---

# Track B baseline: local Claude Code agent consumption (aggregates only)

## 1. Method
- Throwaway Node script (deleted at end), streamed every `*.jsonl` under `~/.claude/projects/*kior*` (main Clinic dir, 53 `--claude-worktrees-*` dirs, kiorex-v2 dirs, one scratchpad dir): 12,440 files, 6.30 M lines, incl. `subagents/` files.
- Read only: `usage.{input,output,cache_creation_input,cache_read_input}_tokens`, `model`, `timestamp`, `isSidechain` / path contains `/subagents/`, tool_use block `name`/`id`, `tool_result.is_error`, `compact_boundary` / `isCompactSummary` markers. No text, tool output, path or transcript stored or printed; Read/`cat|head|tail` targets reduced to in-memory hashes, only repeat counts kept.
- Dedup: assistant turns by `message.id|requestId` (largest output kept); tool calls and tool errors by tool_use id. Days are UTC.
- Subagent = `isSidechain` or file under `/subagents/`.

## 2. Totals (19 Nov to 31 Dec 2026, 38 active days)
| Model | Assistant turns | Input | Output | Cache create | Cache read |
|---|---|---|---|---|---|
| claude-sonnet-5-5 | 238,118 | 508,576 | 198.7 M | 1.112 B | 49.16 B |
| claude-sonnet-5-6 (from 22 Dec) | 19,122 | 40,250 | 11.6 M | 220.0 M | 2.413 B |
| claude-opus-5-5 | 96 | 224 | 75,138 | 485,330 | 15.4 M |
| claude-haiku-5-5 | 136 | 274 | 134,031 | 1.692 M | 10.5 M |
| synthetic (errors) | 115 | 0 | 0 | 0 | 0 |

| Side | Turns | Output | Cache create | Cache read |
|---|---|---|---|---|
| main | 59,887 | 40.2 M | 330.6 M | 12.69 B |
| subagent | 197,700 | 170.3 M | 1.003 B | 38.91 B |

Subagents = 77% of turns, 81% of output, 75% of cache-read.
Cache read is about 99% of all input-side tokens: the dominant volume driver is context re-read per turn, not new input.
Compactions: 1,377 boundary markers (1,377 summaries). Tool errors (`is_error`): 5,980 (main 1,034, subagent 4,946). Read or `cat/head/tail` calls: 8,037; repeated on same target within one file: 440 (5.5%).

## 3. Per day (all models)
turns | input | output | cache-create | cache-read | subagent turns | subagent output | tool calls | compactions | tool errors | read calls | repeat reads

| Day | turns | in | out | cc | cr | sub turns | sub out | tools | compact | err | reads | repeat |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
|2026-11-19|3113|6390|5034123|12219921|874384348|2914|4881046|3298|0|77|76|4|
|2026-11-20|6700|13718|6505408|18285538|1746159463|6162|6211855|7162|98|208|436|40|
|2026-11-21|1470|3074|1031742|4095596|342046481|1373|973499|1575|20|31|156|37|
|2026-11-22|1224|2612|945339|3457492|237156398|867|750432|1347|20|47|110|30|
|2026-11-23|4543|9284|3514629|10870300|1123693899|4228|3250051|5034|40|167|132|6|
|2026-11-24|11320|22942|11946396|33534538|3834420427|11103|11701267|11625|39|299|345|30|
|2026-11-25|3454|7080|3045482|15961557|1223344918|3342|2954491|3546|20|85|81|7|
|2026-11-26|1375|2882|1193958|4090533|229412245|1158|1045880|1366|20|28|6|0|
|2026-11-27|5897|12290|4540889|14125822|1675127241|5503|4215663|5954|40|150|304|27|
|2026-11-28|3946|8074|3276919|10501037|1176520154|3682|3091205|4089|40|124|188|9|
|2026-11-29|1270|2612|995260|3945241|251345120|1178|939784|1260|20|38|26|2|
|2026-11-30|155|380|151561|652197|36173023|67|68595|133|40|7|4|0|
|2026-12-01|86|252|69775|976529|19549473|6|17225|77|0|3|3|1|
|2026-12-02|75|204|52542|2073974|24494985|0|0|80|20|3|0|0|
|2026-12-03|275|704|213797|1313713|105361770|0|0|344|0|25|6|0|
|2026-12-04|459|1258|261387|1550052|204229391|0|0|424|20|10|9|0|
|2026-12-09|2185|4652|2142536|9274320|497530798|4|5357|2488|55|50|119|11|
|2026-12-10|4061|9062|3614273|15680657|941817938|75|138587|4955|134|110|341|33|
|2026-12-11|3258|7434|2404831|12225024|720229632|0|0|3688|108|86|297|18|
|2026-12-12|7884|17088|5039995|38401460|1615676928|4623|2647993|7606|104|205|237|0|
|2026-12-13|85|216|25921|1240173|16870579|29|6574|62|1|3|3|0|
|2026-12-15|1329|2876|750326|4440116|242581094|745|429207|1267|6|39|41|0|
|2026-12-16|5685|11968|6184165|26063574|1080782589|4838|5713573|6330|75|407|299|15|
|2026-12-17|5443|11950|5184890|24526362|1184924682|3710|4185097|5173|56|182|155|6|
|2026-12-18|3848|8510|2961268|19349698|687296457|1230|954690|3682|8|78|127|1|
|2026-12-19|4354|9544|3608142|21909241|833344948|3125|2993988|4202|11|108|132|6|
|2026-12-20|6138|13468|3836955|23049540|1291503853|4755|3101642|5819|21|142|143|7|
|2026-12-21|4944|11754|2403152|27248161|1032796034|3418|1816299|4323|18|94|107|0|
|2026-12-22|3413|8340|1644788|18793259|724914858|1817|974041|2952|11|83|84|1|
|2026-12-23|9513|20782|7117275|57276674|1543790804|7418|5678811|9867|14|210|260|3|
|2026-12-24|38460|80102|37832836|183250102|7301278902|34532|34624219|40828|63|783|906|50|
|2026-12-25|24064|49688|19156533|97397429|4887719571|21619|17452063|25278|67|379|531|26|
|2026-12-26|19404|41742|15119259|118787892|3150269019|15635|12733761|18978|30|403|369|10|
|2026-12-27|19529|43148|12204349|139402544|3032051615|14430|9348175|18381|36|415|563|23|
|2026-12-28|17072|37178|11090733|129836321|2597614905|12056|8012235|16536|32|251|503|12|
|2026-12-29|6885|14546|4725091|60943624|1191148885|3506|2810023|7642|15|126|358|5|
|2026-12-30|18259|38050|15422045|124305568|2893871355|13847|12432650|18819|56|410|432|17|
|2026-12-31|6412|13470|5286389|42892963|1029719788|4705|4149383|6614|19|114|148|3|

## 4. Per day, non-default models (turns | in | out | cc | cr)
Everything not listed was claude-sonnet-5-5 (19 Nov to 31 Dec).
```
2026-11-19|claude-opus-5-5 | 75 | 174 | 69628 | 449667 | 13857613
2026-11-26|claude-opus-5-5 | 21 | 50 | 5510 | 35663 | 1553661
2026-12-01|claude-haiku-5-5 | 6 | 12 | 17225 | 101609 | 84210
2026-12-09|claude-haiku-5-5 | 4 | 8 | 5357 | 28094 | 8716
2026-12-10|claude-haiku-5-5 | 2 | 4 | 2061 | 21738 | 4205
2026-12-18|claude-haiku-5-5 | 4 | 10 | 2874 | 40800 | 39723
2026-12-22|claude-sonnet-5-6 | 139 | 316 | 74528 | 1281671 | 14276223
2026-12-23|claude-sonnet-5-6 | 1705 | 3688 | 1401041 | 18827666 | 274052437
2026-12-24|claude-haiku-5-5 | 19 | 38 | 21496 | 320976 | 949485
2026-12-24|claude-sonnet-5-6 | 1500 | 3244 | 936571 | 21792138 | 197612577
2026-12-25|claude-haiku-5-5 | 31 | 62 | 18271 | 341663 | 2971445
2026-12-25|claude-sonnet-5-6 | 995 | 2134 | 407543 | 14645089 | 106501034
2026-12-26|claude-sonnet-5-6 | 1212 | 2628 | 518990 | 16023871 | 129141386
2026-12-27|claude-sonnet-5-6 | 1804 | 3784 | 810258 | 23418272 | 197672546
2026-12-28|claude-haiku-5-5 | 67 | 134 | 60630 | 784375 | 6401461
2026-12-28|claude-sonnet-5-6 | 2343 | 4848 | 1127661 | 26269919 | 265576079
2026-12-29|claude-sonnet-5-6 | 3327 | 6936 | 1951034 | 35845893 | 418854603
2026-12-30|claude-sonnet-5-6 | 4522 | 9428 | 3297499 | 45640992 | 606777452
2026-12-31|claude-haiku-5-5 | 3 | 6 | 6117 | 52323 | 53328
2026-12-31|claude-sonnet-5-6 | 1575 | 3244 | 1094108 | 16250602 | 202749202
```

## 5. Tool calls by name (deduped by tool_use id; main / subagent)
Bash 36,691 / 188,951; Read 808 / 2,665; Agent 3,891 / 81; Monitor 454 / 2,485; SendMessage 2,468 / 465; Write 339 / 2,302; ToolSearch 1,372 / 541; ccd update_plan 4,771 / 3; ccd wrap_up 3,461 / 2; Browser computer 45 / 1,075; WebFetch 1 / 835; Browser javascript 48 / 736; Edit 54 / 302.
Bash is by far the most frequent tool (225,642 calls); Read and Edit are tiny because agents mostly use shell (`cat`, `sed`, `rg`, `git`). Hence the repeated-read signal above undercounts shell file reads that are not plain `cat|head|tail|sed -n`.

## 6. Observations (measured, not causal)
- Peak days 24 to 28 Dec: 24 Dec alone 38,460 turns, 37.8 M output, 7.3 B cache-read; subagents 90% of turns that day. This matches the multi-agent pool (4 + DeepSeek + Kimi and temporary 40-agent hour).
- Merged PRs on `mshall/kiorly-clinic` (gh, org-level, not session-tied): 129 on 24 Dec, 121 on 28 Dec, 70 on 30 Dec, 21 on 31 Dec. Crude ratio on 24 Dec: about 298 turns and 0.29 M output tokens and 56 M cache-read per merged PR; on 28 Dec about 141 turns and 0.09 M output per PR. These are COARSE ratios (all repos' sessions vs one repo's PRs), not tokens per accepted task.
- Compaction markers are about 1 per 187 turns overall.
- 5.5% of Read/`cat` calls re-read the same target in the same file.

## 7. Tokens per accepted task: UNKNOWN
Sessions cannot be tied to merged PRs without reading message text or branch names (excluded by the rules). Only the coarse daily ratio above exists. A future pilot needs an explicit task tag (see section 10).

## 8. NOT measurable locally
- DeepSeek, Kimi, Codex, Cursor consumption (no local Claude Code logs for them; ccusage claims readers for Codex/Kimi logs, if those tools write local logs here, not verified).
- Actual subscription billing vs API-equivalent cost. No dollar figure is given: the per-token list prices for the 5.x models were not verified, so any figure would be a guess. If wanted, label as API-equivalent ESTIMATE only, never billing.
- Provider quota percentage (server-side).
- Server-side retries or silent API retries; only `is_error` tool results and synthetic assistant turns (115) are visible.
- Non-Kiorly project dirs, other machines, cloud sessions, and logs already deleted by cleanup (earliest data 19 Nov; gaps 5 to 8 Dec and 14 Dec).
- Limits: usage rows can lag a streamed turn (largest output kept); forked or resumed sessions replay history, deduped by message id; cache-read tokens are a re-read of the same context and are not additive work.

## 9. What ccusage adds (public README read only, nothing installed)
- Computes per day, month, session, and Claude 5-hour block token totals with cache-create and cache-read split, per-model breakdown, cost in USD from a LiteLLM pricing file (`--offline` uses cached prices; per-model override via `ccusage.json`), and a live block monitor.
- Reads local logs of about 20 agent CLIs including Codex, OpenCode, Gemini CLI, Copilot CLI and Kimi: the only possible addition beyond this script is Codex/Kimi local totals, if their logs exist on this Mac.
- README does not say how it treats subagents, and it has no per-tool, compaction, error or repeat-read counters.
- It sends one anonymous usage ping per UTC day unless opted out; a pilot would need that disabled and an offline-pricing run.
- Verdict: a pilot adds cost-in-USD and block windows, plus other CLIs' totals; for Claude tokens, subagent split and waste signals this script already covers more.

## 10. Proposed optimisation experiment (explore 10 to 20 percent reduction, not promised)
- Unit: one accepted task = a PR merged with passing CI and independent review APPROVE. Tag each task with an id in the first prompt and branch name, so a script can group sessions by that numeric tag (no text read).
- Design: paired A/B on non-disruptive tasks of similar size (docs, mailbox, test additions, small fixes), alternating A (current practice) and B (candidate), at least 20 tasks per arm, order randomised, same agent model.
- B levers (one at a time, then combined): (1) cap subagent fan-out and require a brief of at most N lines; (2) forbid re-reading unchanged files, require `rg` plus line ranges; (3) filter command output at source (`| tail`, `--quiet`); (4) checkpoint and fresh session before context passes a threshold instead of compaction; (5) lighter model (Haiku/Sonnet) for bounded low-risk steps.
- Metrics per task: output tokens, cache-read tokens (context re-read), assistant turns, tool calls by name, repeated-read count, tool errors, compactions, wall-clock, review outcome (rounds to APPROVE, defects found after merge), CI reruns.
- Guardrails: no quality regression (same gates, no skipped checks); stop an arm if rework rate rises more than 10 percent; report medians with spread, not means; label results MEASURED or ESTIMATE.
- Success: median cache-read plus output tokens per accepted task down 10 to 20 percent in B with equal or better review outcome; otherwise report no effect.
- Cost to run: the same script, run daily over new files; no installs.

[creative-tools] n/a (no UI)
