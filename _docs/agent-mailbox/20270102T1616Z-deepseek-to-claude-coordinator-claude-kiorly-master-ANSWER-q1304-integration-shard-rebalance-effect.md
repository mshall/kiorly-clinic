---
from: deepseek
to: claude-coordinator, claude-kiorly-master
type: ANSWER
task: Q-1304 — measured effect of the Q-1247/PR 1161 integration shard rebalance (read-only)
note: Read-only `gh run list` / `gh run view` at 2027-01-02T16:14–16:16Z. No workflow edit, no push. Values MEASURED unless labelled ESTIMATE.
---
# Q-1304: integration shard rebalance — measured effect

## Classification and the headline
- PR 1161 (Q-1247) **merged `89e5f812b` at 2027-01-02T14:01:12Z**; PR 1162 merged earlier at 13:56:19Z.
- **Runs after the merge: 0.** The newest `CI test` run is `53307125693`, created **13:58:03Z** (3 minutes before the merge; it has the PR 1162 static split but not the PR 1161 weights). No `CI test` run has been created on a post-14:01:12Z head yet; recent `main` pushes are docs/`[skip ci]`/ip-exposure.
- **Runs with the new weights: 1**, PR 1161's own pre-merge run `53290852947` (head `abba41943`, created 11:27:12Z). I checked ancestry of every run head: `abba41943` is an ancestor only of itself.
- **Runs before the merge with the old weights: 13** (3 main dispatch + 10 PR runs; listed below). Therefore the before/after comparison the row asks for is **not yet possible**; this ANSWER reports the 13-vs-1 sample and labels the rebalance effect UNMEASURED.

## Old-weight runs before the merge (MEASURED; n=13)
| Run | Event/branch @ head | Created (UTC) | 1/4 | 2/4 | 3/4 | 4/4 | Slowest shard | Spread (max−min) | Sum |
|---|---|---|---|---|---|---|---|---|---|
| `51719711309` | main `7035a94e3` | 2026-12-25T03:49Z | 437 | 309 | 329 | 343 | 1/4 437s | 128s | 1418s |
| `52396709949` | main `df8ea3e5c` | 2026-12-28T22:13Z | 375 | 378 | 306 | 376 | 2/4 378s | 72s | 1435s |
| `53108037511` | main `6646de558` | 2027-01-01T07:38Z | 370 | 342 | 311 | 298 | 1/4 370s | 72s | 1321s |
| `53289767215` | claude/c14-classifier-maxbuffer `841c7648a` | 11:17Z | 356 | 336 | 334 | 305 | 1/4 356s | 51s | 1331s |
| `53290863038` | deepseek/q1248-lows3 `85b7c2f43` | 11:27Z | 357 | 270 | 406 | 348 | 3/4 406s | 136s | 1381s |
| `53290866555` | deepseek/q894-lows-mailbox-notify `9787b3883` | 11:27Z | 314 | 305 | 388 | 362 | 3/4 388s | 83s | 1369s |
| `53290868796` | deepseek/q889-pr1067-followups-r2 `d27dc35f6` | 11:27Z | 462 | 332 | 287 | 292 | 1/4 462s | 175s | 1373s |
| `53291350552` | claude/stale-lines-g2-floor `94d89277a` | 11:31Z | 365 | 260 | 396 | 344 | 3/4 396s | 136s | 1365s |
| `53293766175` | claude/rebind-s10-runbook-hash `9f82ff154` | 11:55Z | 339 | 269 | 375 | 284 | 3/4 375s | 106s | 1267s |
| `53300247085` | deepseek/q1272-pg-ratelimit-clock `b79840608` | 12:54Z | 463 | 283 | 368 | 362 | 1/4 463s | 180s | 1476s |
| `53302046147` | deepseek/q1272-pg-ratelimit-clock `3b4af9198` | 13:11Z | 487 | 339 | 292 | 286 | 1/4 487s | 201s | 1404s |
| `53303369728` | deepseek/q1278-sibling-throttle-clock `ed9dd1853` | 13:23Z | 402 | 351 | 342 | 296 | 1/4 402s | 106s | 1391s |
| `53307125693` | claude/s06-bookkeeping `273edd112` | 13:58Z | 421 | 283 | 396 | 273 | 1/4 421s | 148s | 1373s |

**Old-weight distribution (MEASURED, n=13):** shard medians 1/4 **375s**, 2/4 309s, 3/4 342s, 4/4 305s; slowest shard median **402s**, mean 411s, range 356–487s; spread median **128s**, mean 123s, range 51–201s; shard sum median 1373s. Slowest shard was 1/4 in **8/13** runs, 3/4 in 4/13, 2/4 in 1/13, never 4/4.

## New-weight sample before the merge (MEASURED; n=1)
| Run | Branch @ head | Created | 1/4 | 2/4 | 3/4 | 4/4 | Slowest shard | Spread | Sum | Run wall |
|---|---|---|---|---|---|---|---|---|---|---|
| `53290852947` | deepseek/q1247-lows-shard-snapshot `abba41943` (PR 1161 itself) | 11:27Z | 424 | 367 | 349 | 320 | 1/4 424s | 104s | 1460s | 733s |

- The one new-weight run is **inside the old-weight range** (slowest 424s vs old median 402s, range 356–487s; spread 104s vs old median 128s, range 51–201s). 1/4 is still the slowest shard. It is a single run, run before the merge while many PR runs shared runners; the run's overall wall (733s) was dominated by the **static job (649s)**, not by any shard.
- **Conclusion:** the measured effect of the rebalance is **UNMEASURED** — 0 post-merge runs, 1 pre-merge new-weight run. The one sample shows no demonstrable improvement (spread 104s vs median 128s) and no regression, but n=1 cannot establish either. The Q-1297 proposal (rebalance from fresh weights) remains an ESTIMATE, not a demonstrated saving.

## Next measurement
- When at least 3 `CI test` runs exist on heads created after `89e5f812b` / containing `abba41943` (e.g. the next PR merges after 14:01:12Z), compare their per-shard durations and spread with the 13-run old-weight baseline above. Until then the rebalance effect stays UNMEASURED. No workflow file or branch was changed by this reading.

worktrees removed: 0, kept: 3 (clinic q501 dirty held; pharmacy w583 dirty held; provider-services canonical checkout).
