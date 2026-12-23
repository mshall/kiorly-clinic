# Decision 12: Option E (founder, approved 23 Dec 2026)

Hybrid risk-based CI, contract testing and targeted real-service integration testing. Starts with Marketplace and Provider Services, designed for later adoption across Kiorly products. Do not interrupt or destabilize the ongoing separation work. Evidence labels only: no completion claims from implementation alone, only CI evidence, regression verification, measured performance and rollback readiness.

## 1. Preserve current coverage
Keep the full two-service suite. No removed tests, no reduced assertions, no blind reduction of the 10 shards. Preserve real provider execution, isolated databases, signed communication, pinned provider SHA, build reuse, timing-based shard distribution and fallback evidence. The 22 Dec pay-route 404 regression becomes a permanent explicit regression test.

## 2. Performance baseline (before changing concurrency)
Measure from recent successful and failed runs: end-to-end PR merge-readiness time; queue time; critical path; provider preparation; cache restore and hit rates; dependency install; Prisma generate and migrations; DB init; provider startup and restarts; jest time per suite and shard; artifact handling; runner consumption; flaky tests; P50, P95, max. Report the actual bottlenecks. Separate wall-clock latency from total runner minutes.

## 3. Smart change impact analysis
Extend the existing `changes` job and aggregate; no competing CI orchestration. Classes: no integration impact, low, medium, high, unknown. Dependency-aware (transitive deps, shared packages, generated code, configuration, runtime wiring, lockfiles), not path matching alone. Unknown, ambiguous, incomplete or failed classification defaults to FULL integration testing. Unit-test the classifier and the aggregation.

## 4. Independent contract testing
Versioned consumer-driven contract verification and schema compatibility for service boundaries; evaluate existing tooling before adding dependencies. Cover HTTP routes, methods, payloads, status codes, errors, authentication, authorization, signed ports, tenancy, regional context, events, idempotency, compatibility. Verify in both consumer and provider CI; provider changes are checked against supported consumer contracts before merge. Immutable versioned contract artifacts; no live peer repos, live environments or synchronous cross-repo pipelines for normal PRs. Keep test doubles aligned with verified contracts.

## 5. Small real-service smoke suite
Real Marketplace + real Provider together: payment and pay-route registration, booking, provider discovery, authentication, signed service communication, tenant isolation, critical routing, representative failure handling. Verify business outcomes and response semantics, not only non-404. Target 3 to 5 minutes (subject to measured feasibility). Reuse preparation, no duplicate setup.

## 6. Full two-service execution policy
Full suite on: cross-service contract changes; ports and route ownership; routing and runtime wiring; provider reference changes; relevant shared dependency changes; authentication and authorization; cross-service payments; relevant DB ownership and migrations; integration harness; unknown or uncertain impact; main during separation stabilization; nightly; production release candidates; manual dispatch. Medium risk: relevant contracts + targeted integration suites + smoke. Low-risk isolated: applicable independent tests and contract checks without booting unnecessary peers. After stabilization evaluate reducing redundant main runs from measured evidence and immutable artifact provenance. Unverified deployment candidates never bypass required release validation.

## 7. Enforce through ci-required
The aggregate verifies every selected mandatory job succeeded. Legitimate skips must be explicitly authorized by the tested classifier. Missing, unexpectedly skipped, cancelled or failed mandatory checks block merge. Do not rely on agent discipline or manual merge rules alone. Support merge queues if enabled.

## 8. Optimize without sacrificing quality
Investigate: immutable prebuilt provider artifacts; build once and reuse; safe dependency caching; DB init optimization; fewer provider restarts; historical duration-based shard balancing; runner contention and queue latency; parallel independent checks; cancellation of superseded PR runs; duplicate elimination; targeted test selection; cache invalidation correctness; cold-cache reliability. A cache is never the sole source of correctness; keep a reliable rebuild or artifact recovery path. Benchmark shard counts before choosing.

## 9. Safe rollout
- Phase A: complete and verify separation correctness; current full protection stays active.
- Phase B: contracts, smoke and impact classification in SHADOW mode beside the full suite.
- Phase C: compare selected vs full execution for at least 7 days and 30 representative PRs, whichever is longer; historical regression replay and deliberately seeded integration failures in isolated tests; zero unexplained missed regressions required.
- Phase D: enable selective execution, enforced through ci-required; keep a force-full override and immediate rollback. A missed regression restores full execution for the affected scope and the classification is fixed before re-enabling.

## 10. Targets (engineering targets, report honestly)
Normal PR P95 <= 8 min; medium-risk P95 <= 10 min; high-risk P95 <= 15 min after optimization; contract verification <= 2 min; real-service smoke <= 5 min; material runner-minute reduction; zero reduction in regression detection capability.

## 11. Platform-wide
Reusable CI pattern for all Kiorly products and shared platforms; each product stays independently buildable, testable, versionable, deployable. Reusable versioned workflows, shared policy tooling and contracts. No centralized runtime dependency, no mandatory all-product CI, no circular pipelines, no distributed monolith. Audit existing shared infrastructure before new repos or tools. Marketplace and Provider first; no expansion into unrelated products until the pattern is proven and separation milestones are protected.

## 12. Daily CI report additions
Before vs after P50 and P95; merge-readiness time; full-suite execution percentage; legitimately skipped runs; runner minutes saved; cache hit rate; shard imbalance; flaky test rate; contract failures detected; real integration failures detected; missed regression count; classification accuracy; evidence links; remaining improvements.

Constraints that never change (AGENTS.md CI speed rule): GitHub Free, zero incremental spend, no gate weakening, required check names and ci-required semantics preserved.
