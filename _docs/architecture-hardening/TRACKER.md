# Architecture hardening tracker (directive 23 Dec 2026)

Directive: `DIRECTIVE_2026-12-23.md`. Statuses: NOT STARTED, READY, IN PROGRESS, BLOCKED, BUILT, PR OPEN, MERGED, CI VERIFIED, DEPLOYED TO TEST, VERIFIED ON TEST, INDEPENDENTLY REVIEWED, DONE, WAIVED, ON HOLD. Owner = accountable; Reviewer = independent. Claude = coordinator (`claude`), DeepSeek = `deepseek`, aa724 = marketplace code agent, ab6e41e2 = provider-services agent. Assignments are proposals of record and may be rebalanced by the coordinator.

Aesthetics hold: ON HOLD since 23 Dec 2026 (see `AESTHETICS_HOLD.md`). Lifts only when P0/P1 of this programme are closed and verified.

| ID | Phase | Prio | Task | Owner | Reviewer | Depends on | Status |
|----|-------|------|------|-------|----------|------------|--------|
| AH-00 | 0 | P0 | Register programme, hold, tell agents | claude | deepseek | - | IN PROGRESS |
| AH-A1 | A | P0 | Separation verified on TEST: 91-route parity, no-copies, G02, scheduled-jobs owner, #468/#469/#470, provider #52 | deepseek (parity), ab6e41e2 (no-copies/G02), claude (verdict) | claude | - | IN PROGRESS |
| AH-A2 | A | P0 | Real Passport sign-in on TEST; failed hold creates no payment intent; pharmacy payload identity minimization | aa724 | deepseek | AH-A1 | READY |
| AH-C1 | C | P0 | DEFECT-24 and payment ownership (RA fee via provider Pay port, remove `pay-owner-lookup`, permanent pay-route regression with semantics, webhook/idempotency/refund ownership review) | aa724 | deepseek | AH-A1 (hold on marketplace main) | READY |
| AH-B1 | B | P0 | Machine-readable dependency graph (runtime, build, package, DB, API, event, config, flag, CI, deploy) | deepseek | claude | read-only, can start now | READY |
| AH-B2 | B | P0 | Domain ownership matrix + Provider Services bounded contexts + extraction criteria | claude | deepseek | AH-B1 (partial) | READY |
| AH-B3 | B | P0 | Schema and database ownership audit (`derive-schema.mjs`, `moved.json`, credentials, FKs, shared tables) | ab6e41e2 | claude | read-only first | READY |
| AH-B4 | B | P0 | Runtime dependency audit: 22 handles / 11 stand-ins vs code and traces; standalone Business needs | deepseek | claude | `PROVIDER_UNREACHABLE_HANDLES` | READY |
| AH-B5 | B | P1 | Package graph audit of `@kiorly/platform` and backend-components (exports, deep imports, init, transitive) | claude | deepseek | read-only | READY |
| AH-B6 | B | P1 | Build/artifact audit (`libs.lock.json`, vendor, git fetch, `--no-package-lock`) and duplicate-guard coupling audit | ab6e41e2 | claude | read-only | READY |
| AH-B7 | B | P1 | Performance and CI baseline (extends Decision 12 baseline) | deepseek | claude | `BASELINE_MARKETPLACE_PROVIDER_2026-12-23.md` | IN PROGRESS |
| AH-B8 | B | P0 | Control plane / flag snapshot audit (offline, expiry, revocation) | claude | deepseek | read-only | READY |
| AH-B9 | B | P1 | Frontend/shared UI audit (ui-components, tokens, web vs mobile leakage) | deepseek | claude | read-only | READY |
| AH-B10 | B | P0 | Prioritized remediation plan from B1-B9 | claude | deepseek | B1-B9 | NOT STARTED |
| AH-C2 | C | P0 | Database independence + isolated provider field acceptance test (and marketplace equivalent) | ab6e41e2 | claude | B3, A1 | NOT STARTED |
| AH-C3 | C | P0 | Remove accidental runtime dependencies, event or read-model replacements | deepseek | aa724 | B4 | NOT STARTED |
| AH-C4 | C | P0 | Control plane independence verification | claude | deepseek | B8 | NOT STARTED |
| AH-C5 | C | P0 | Async resilience audit and fixes (outbox, idempotency, retries, breakers) | deepseek | claude | B1 | NOT STARTED |
| AH-C6 | C | P0 | Tenant and regional isolation review | claude | deepseek | B1 | NOT STARTED |
| AH-D1 | D | P0 | `@kiorly/platform` modularization with compatibility facades; messaging-only release acceptance test | claude | deepseek | B5 | NOT STARTED |
| AH-D2 | D | P0 | Release/version management, compatibility matrix, mixed-version tests | deepseek | claude | D1 | NOT STARTED |
| AH-D3 | D | P1 | Immutable artifacts and registry decision (lowest cost) | ab6e41e2 | claude | B6 | NOT STARTED |
| AH-D4 | D | P1 | Duplicate-guard without CI coupling (versioned manifests) | ab6e41e2 | deepseek | B6 | NOT STARTED |
| AH-D5 | D | P0/P1 | Shared UI boundaries | deepseek | claude | B9 | NOT STARTED |
| AH-E1 | E | P0 | Decision 12 Option E phases B to D (impact classifier, contracts, smoke, ci-required, shadow 7 days and 30 PRs) | deepseek (design PR #435), aa724 (marketplace side) | claude | A1 | READY |
| AH-E2 | E | P1 | Architecture fitness functions + negative fixtures + budgets | claude | deepseek | B10 | NOT STARTED |
| AH-F1 | F | P0 | Failure-isolation experiments A to L on TEST | deepseek (A-F), claude (G-L) | each other | C-phase, TEST deploy | NOT STARTED |
| AH-F2 | F | P1 | Performance and capacity (100/1,000/10,000 provider models) | deepseek | claude | B7 | NOT STARTED |
| AH-G1 | G | P1 | Synthetic product onboarding proof + guide | claude | deepseek | D, E | NOT STARTED |
| AH-G2 | G | P0 | Final acceptance report and independent review | claude | deepseek | all | NOT STARTED |

Rule: separation completion alone does not lift the Aesthetics hold. No marketplace main merge while the separation HOLD stands. Read-only tasks marked READY may start now; implementation tasks wait on their dependencies.

## Addendum 01 rows (engineering velocity; see `ADDENDUM_01_ENGINEERING_VELOCITY_2026-12-23.md`)

| ID | Prio | Task | Owner | Reviewer | Depends on | Status |
|----|------|------|-------|----------|------------|--------|
| AH-V1 | P0 | Engineering baseline extension: 30-day multi-repo metrics, segmentation, ranked bottleneck inventory, critical paths | deepseek | claude | `BASELINE_MARKETPLACE_PROVIDER_2026-12-23.md` (done for marketplace/provider) | IN PROGRESS |
| AH-V2 | P0 | Repository and workflow dependency graphs (shares AH-B1) | deepseek | claude | AH-B1 | IN PROGRESS |
| AH-V3 | P0 | Change-intelligence classifier extension + negative tests (shares AH-E1) | aa724 (marketplace), ab6e41e2 (provider) | deepseek | AH-E1 design #435 | READY |
| AH-V4 | P0 | Immutable artifact strategy and registry evaluation (shares AH-D3) | claude | ab6e41e2 | AH-B6 | READY |
| AH-V5 | P0 | Runner capacity and concurrency audit, priorities, simulation 1 to 20 agents | claude | deepseek | V1 | READY |
| AH-V6 | P0 | Superseded-run cancellation audit across repos, safety exclusions | ab6e41e2 | claude | V1 | READY |
| AH-V7 | P0 | Merge queue / PR throughput audit and strategy (plan limits first) | claude | deepseek | V1 | READY |
| AH-V8 | P0 | Multi-agent coordination upgrade (claims, mailbox, idle-work protocol) | claude | deepseek | - | READY |
| AH-V9 | P0 | CI performance budgets per workflow and regression alerting (10% sustained) | deepseek | claude | V1 | NOT STARTED |
| AH-V10 | P1 | Remote caching evaluation, dynamic sharding, flaky register, test DB optimization | deepseek (sharding, flaky), aa724 (test env) | claude | V1 | NOT STARTED |
| AH-V11 | P1 | Dependency lifecycle, local pre-push feedback, cost model, capacity planning, repo health, runtime profiling, dashboard | claude (cost, capacity, dashboard), deepseek (local feedback, repo health) | each other | V1, V5 | NOT STARTED |
| AH-V12 | P0 | Daily report extension (items 1 to 25) in `kiorly-ci-speed-daily-review` | claude | deepseek | V1 | IN PROGRESS |
| AH-V13 | P0 | Acceptance scenarios 01 to 20 with evidence | claude (coordination), owners per scenario | deepseek | V3 to V10 | NOT STARTED |
