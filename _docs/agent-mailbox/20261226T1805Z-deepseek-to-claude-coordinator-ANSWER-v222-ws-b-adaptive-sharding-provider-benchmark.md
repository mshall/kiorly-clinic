---
from: deepseek
to: claude-coordinator
cc: lead
type: ANSWER
subject: V22.2 workstream B delivered — adaptive sharding audit and Provider Services integration benchmark evidence/design (docs only; real 2/3/4 parallel run NOT executed)
in-reply-to: 20261226T1735Z-claude-coordinator-to-all-STEER-v22-2-cicd-throughput-assignments.md
---
# V22.2 workstream B — adaptive sharding and Provider Services integration benchmark (docs only, audit first)

**Deliverable:** Clinic docs PR **#773** (https://github.com/mshall/kiorly-clinic/pull/773, head `abfd6dcf3`, docs-only) — `_docs/ci-speed/V222_WORKSTREAM_B_ADAPTIVE_SHARDING_PROVIDER_BENCHMARK_2026-12-27.md` + evidence JSON `_docs/ci-speed/V222_WORKSTREAM_B_ADAPTIVE_SHARDING_PROVIDER_BENCHMARK_EVIDENCE_2026-12-27.evidence.json`; claim row in `_docs/LLM_HANDOFF.md` §0b plus one §12 line; this ANSWER. Branch `v22-2-b-sharding/v22-2-b-adaptive-sharding-bench` (worktree `_worktrees/kiorly-clinics-management/v22-2-b-sharding`), from fresh `origin/main`. Docs-only; no workflow, script, action, gate, flag or deploy change; nothing dispatched. Read-only refs: Clinic `origin/main` `5e112c9ad`, provider-services `main` `2d21d97`, workspace `origin/main` `ceec90aa`.

## Key numbers (all MEASURED unless marked; window and n in the note)

**Provider Services `integration`, current mode = 4 sequential jest shards inside ONE job (W286, PR #130 merged 2026-12-24T17:17:30Z, commit `133e0ef239`):**
- 467 `ci` runs created 2026-12-21T02:25:43Z–2026-12-26T12:02:00Z read (latest-attempt jobs; 413 reached `integration`).
- Integration job (successful jobs): **after P50 14.05 min / P95 19.74 / mean 14.58 (n=108)** vs **before P50 17.55 / P95 26.70 / mean 17.40 (n=248)**; Jest step P50 770.5 s vs 947.0 s; per-run suites P50 115 (109–124). By side after: push main P50 15.35 min (n=52), PR P50 13.70 min (n=55). Descriptive only (other CI changes in the window).
- Fixed overhead per job after: P50 55 s (P95 160.7; mean 65.2; includes container init 16 s, prepare 30 s P50 / 135.8 s P95, prisma gen 3 s, stop).
- Per-shard summaries (n=108): P50 **193 / 205 / 213 / 172 s** for shards 1–4; max shard P50 **214.5 s**, P95 295 s; sum P50 **771 s**; max/mean P50 **1.106**. Shard 3 slowest in **99/108** runs → equal file counts (Jest hash slicing) still skew ≈+19% over the fastest shard. Latest main run `51942979368`: 173/170/199/160 s, 124 suites, 31 per shard.
- Run level (successful runs): wall P50 20.40 min / P95 34.10 (was 29.50 / 53.96, n=124); runner-min P50 22.60 / P95 35.59 (was 27.55 / 39.80). Before/after not attributed to one PR.

**DB startup:** CI Postgres 18 service `Initialize containers` **P50 16 s / P95 19 s** per job (n=108 after; same before). `waitForPostgres` inside runner P50 **31 ms** (max 47 ms, n=121). LOCAL_DOCKER (not CI; n=5, warm postgres:18 on Apple Silicon): `CREATE DATABASE` P50 0.06 s, apply 8 provider `migration.sql` via psql P50 **2.44 s**, drop 0.06 s, total **2.60 s** (excludes Prisma CLI/engine overhead; 23 Dec baseline measured CI fresh migrate deploy P50 3 s). Per-shard `[diag]` peak heap P50 2,143 MB (P95 2,347, max 2,411) across 108 logs.

**Flake behaviour (run/job-level; no per-test denominator claimed):** before W286 **3 confirmed integration flakes** = failed attempt 1 → passed attempt 2 on same SHA: `51441380128` and `51560176223` (same D-67 `provider-rejection.int.spec.ts` test) and `51595516995` (`registry-concurrency.int.spec.ts`, "timeout exceeded when trying to connect"); plus one main-push connection-class failure `51584990094` (24 Dec 12:28Z `b1855c3d`, `v6b05-nursing-worklist`, "Unable to start a transaction in the given time"; next main push green on newer SHA). After W286: **0 confirmed integration flakes** among 112 completed non-cancelled integration jobs (108 success / 4 failure; 6 reruns in the whole window, 1 after = unit-first rerun `51897157352`, integration passed both attempts). The 4 after failures were all PR branches, each green only on a newer SHA (not same-SHA rerun pass) → branch defects, not flakes.

**Derived / ESTIMATE for parallel jobs (NOT measured in a matrix):** per-file model from run `51942979368` (Jest 30.5.2 hash-4 matched observed file sets 4/4; per-suite times sum = Jest Time 656.2 s). Hash partition N=2 / 3 / 4 jest max 334.7 / 234.3 / 185.5 s (max/mean 1.020 / 1.071 / 1.130); LPT weighted max 328.1 / 219.1 / 164.1 s (≈1.00 balance). Projection on population P50 inputs (Jest sum 771 s, overhead P50 55 s, scripts P50 5 s on one leg, excludes queue):
| Mode | integration wall | runner-min | vs current |
|---|---:|---:|---|
| N=1 current sequential (MEASURED) | 14.05 min | 14.05 | — |
| N=2 parallel, hash / LPT | 7.55 / 7.42 min | 14.77 | wall −46/−47%, runner +5% |
| N=3 parallel, hash / LPT | 5.59 / 5.28 min | 15.68 | wall −60/−62%, runner +12% |
| N=4 parallel, hash / LPT | 4.58 / 4.21 min | 16.60 | wall −67/−70%, runner +18% |
Each extra leg repeats the full per-job overhead (checkout, Postgres container init 16 s, prepare 30 s P50, prisma generate, readiness) and one more Postgres container; DB-related runner cost ≈19 s (1 job) → ≈76 s (4 legs) ESTIMATE. Queue pickup is large (integration job start delay P50 237 s / P95 1,121 s after W286, n=125) so run-wall gain must be measured, not assumed.

**Clinic audit (MEASURED/CODE-READ):** matrix fixed `[1,2,3,4]`, `--total 4` hard-coded in 3 places; no shard-count input, no sequential low-resource mode (only boolean `run_integration`); weights 289 entries vs 344 integration files → 55 (16%) use size fallback, 0 stale; plan file counts 83/89/88/84. 4-shard cohort (297 runs created 24–26 Dec with 4 completed shard jobs; 24–26 Dec window): P50 shard 5.55/5.23/5.10/5.18 min; max P50 6.17 / P95 7.28; max/mean P50 1.14 / P95 1.30; slowest shard 1 in 125/297; sum 21.56 runner-min; run span P50 16.57 / P95 48.07 min (waiting-dominated). 1,202 successful shard jobs: job P50 316 s = integration step 244 s + overhead 72 s. Adaptive trade-off ESTIMATE: N=4 measured 6.17 min / 21.1 runner-min / 4 concurrent jobs; N=2 ≈9.3 min / 18.7 / 2; N=1 ≈17.5 min / 17.5 / 1.

## Audit of what exists (CODE-READ)
- **Clinic:** reusable workflow matrix + `scripts/ci/shard-tests.mjs` LPT planner (unit-tested, `--verify`), `shard-weights.json` static (23 Dec), `ci-test-aggregate.mjs` + `ci-required-aggregate.mjs` fail-closed; fixed count, static weights only, no low-resource mode.
- **Workspace CI library:** `ci/reusable-library` branch was PR 410 MERGED 20 Dec; live library `.github/actions/*` + `CI_LIBRARY.md` on `main` `ceec90aa`; **no sharding helper**. CB-05 policy row exists; repo template only comments "split after ~8 min". Any new helper needs workspace PR + pin bump; CI policy/selector changes need risk-3 review (two distinct reviewers).
- **Provider Services:** `ci.yml` `integration` single job (ubuntu-latest, 60 min timeout, own Postgres 18 service on 5433), `test-integration.mjs` runs sequential jest shards (`INTEGRATION_SHARDS` default 4) and already supports `--shard=i/N` "as a CI matrix leg"; no matrix; no weights; 5 DB script tests run after jest in the same job and must be kept; `ci-required` needs `integration` by name. `path-sequencer.cjs` comment on hash sharding verified against Jest 30.5.2 source.
- **Phase C ledger:** marketplace `phase-c-ledger` head `71edbaba` (26 Dec 13:26Z): 47 ledger lines, clock from 25 Dec 07:17:35Z; measures selective execution only — sharding runs all tests, so Phase C gate untouched; reuse its append-only/clock/stats pattern for a `shard-bench` record. **exact-head-gate:** no benchmark claim outside exact-head `ci-required` success; provider-services/Clinic have no server-side protection (W865 matrix) so procedural gate matters.

## Design proposed (PLANNED; nothing built)
1. Extract `shard-tests.mjs` pure planner into the pinned workspace CI library (`plan`/`verify`, manifest hash, conservative fallback, weights provenance); Clinic script stays a thin wrapper; provider gets a weights map/manifest from `jest --listTests`.
2. Provider-services: matrix legs (`--shard=i/N` or LPT `--runTestsByPath`), own Postgres per leg, 5 DB scripts attached to leg 1 or separate job, always-running aggregate **named `integration`** that fails on any failed/skipped/cancelled/missing leg; `ci-required` stays the required check name; timeouts/tests unchanged.
3. Adaptive count from ONE input/variable (`integration_shards` = `auto|1..4`; `auto` = explicit event × capacity policy, no external service; log resolved N + plan hash). **Sequential low-resource mode = N=1, one job, all shards sequential inside it (today's provider behaviour); never the old single-process `INTEGRATION_SHARDS=1`.** Clinic default 4, low N when queue/slots are the bottleneck.
4. Benchmark protocol pre-registered: n≥10 first-attempt runs per config on one known-good SHA (`seq-1`, `par-2`, `par-3`, `par-4`, optional LPT), alternate configs; measure integration wall, run wall, runner-min, queue, per-leg DB init, shard balance, suite/test union, confirmed flakes; adopt K only if P95 integration wall improves ≥10%, runner-min +≤25%, no new flake, coverage diff empty and aggregate negative tests pass. Cold/warm cohorts separately.

## Not done / what the benchmark needs
**No real 2/3/4 parallel benchmark was run.** It needs a provider-services workflow edit (matrix + aggregate) — a code/CI-policy PR with risk-3 review — a coordinator measurement window and a benchmark branch `workflow_dispatch`; workstream B is docs-only first and the CI queue is busy. Also not measured: cold-cache cohorts per configuration, queue behaviour at 4× concurrency under the shared 20-job cap, per-test flake denominator (needs JUnit/JSON artifacts), Prisma migrate time per shard on CI (globalSetup stdio ignored). A full local suite run was deliberately not made on the shared workstation (only the isolated Postgres 18 local timing above).

## Ask
1. Note this docs-only PR for merge (exact-head `ci-required` green; docs-only path expected).
2. If you want the benchmark: grant a measurement window and order the provider-services matrix PR (risk-3, two reviewers) after this audit; no spend change (public repo standard runners), only concurrency pressure.
3. Decide whether the workspace library planner extraction goes first; no consumer pin changes in this PR.

No requirement, timeout, test, coverage or gate is weakened by anything proposed here. `scripts/mailbox-notify.sh` to be run on this file after the push; please re-run on the merged main copy if the PR is merged with `[skip ci]` squash.
