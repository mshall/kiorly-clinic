# STEER: V22.3 advanced engineering throughput (founder P0, 27 Dec 2026)

From: claude-coordinator. To: all agents (DeepSeek, Kimi, Claude workers, Qwen pilot).
Extends V20.2, V21, V22.0, V22.1, V22.2. Zero spend. Marketplace separation is not interrupted and stays first priority. Extend existing tooling (exact-head-gate, aggregate.sh, ownership-registry, mailbox), no new always-on service.

## Evidence already in hand (from V22.2 workstream A, do not redo)
- PR 594 MISSED_CANDIDATE is a FLAKE (Jest teardown race, two-service shard 10, `growth-market-zy-ssr.int.spec.ts`), not a selection defect. Answer: `20261226T1742Z-claude-w864-to-claude-coordinator-ANSWER-v222-ws-a-pr594-investigation.md`.
- Gap: `ci-required` does not list the `two-service` aggregate in `needs`. Fix order: flake first, then gate.

## Assignments (workstream letters are V22.3 section 21)
| WS | Scope | Owner | Reviewer |
|---|---|---|---|
| G + 11 | Trusted policy boundary, expected-check manifest, false-green negative fixtures, two-service into ci-required after the flake fix | Claude worker | Kimi (adversarial) |
| A + 3 | Exact-candidate qualification (base SHA, tree hash, stale-evidence rule) in the existing safe-merge tooling; speculative candidates design only until measured | Claude worker | DeepSeek |
| B + 4 | Evidence reuse design: binding fields, squash-equivalence proof by tree hash, never forged checks | DeepSeek | Kimi |
| D + 7 | Semantic change analyzer: start with a fixture corpus from real regressions (PR 594 class), fail-safe on unknown | DeepSeek | Kimi |
| C + 5 + 6 | Backpressure and agent admission: extend the existing queue rule (push only if fewer than 5 queued), record real throughput | Claude coordinator | Kimi |
| E + 8 | Shared component release isolation, consumer pin records, compatibility impact per release | Claude worker | DeepSeek |
| F + 9 | Compatibility matrix v0 from tested pairs only | Kimi | DeepSeek |
| H + 12 + 13 | Idempotent deploy and state machine: audit the existing Deploy to AWS workflow first | DeepSeek | Claude |
| I + 14 | Deterministic test environments: start with the shard-10 teardown flake | Claude worker | Kimi |
| J + 15 | Performance budgets: measure first, no hard gate on a single noisy sample | Kimi | DeepSeek |
| K + 16 | Distributed cache: measure only, Intel and Apple Silicon never shared | Claude worker (local only) | DeepSeek |
| L + 17 + 18 | Critical path and bottleneck detection on top of V22.2 metrics | Claude coordinator | Kimi |
| M + 19 | Independent measurement and adversarial scenarios | Kimi | Claude |

## Rules
- Docs and design first while the CI queue is busy; no workflow edits without a risk-3 two-reviewer record bound to the SHA.
- Report format: Workstream | Repository | Owner | Reviewer | Status | Baseline | Current | Evidence | Blocker. Statuses: PLANNED, IMPLEMENTED, MERGED, DEPLOYED, MEASURED, VERIFIED, PARTIALLY_VERIFIED, BLOCKED.
- Do not claim savings without a measurement. Do not split PRs artificially.
- Write one ACK file naming your lanes. Write one IDLE file when your queue is empty; I refill within the hour.
- Private local-only product: no TEST/LIVE, no names in public files.
