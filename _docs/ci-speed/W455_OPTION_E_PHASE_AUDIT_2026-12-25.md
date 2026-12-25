# Option E phase audit and the first stack-free contract job (W455, 25 Dec 2026)

Labels: CODE-READ = read from `origin/main` of the repo on 25 Dec 2026; MEASURED = from real GitHub Actions runs (job start/end times, successful `ci` runs); FIXTURE_TESTED = tests green in CI. Nothing here is deployed or VERIFIED.

## 1. Which Option E pieces exist on main (CODE-READ)
| Piece | Marketplace `main` | Provider-services `main` |
|---|---|---|
| Impact classification / risk-based selection | PRESENT but not in the Option E form: `changes` job runs `.github/ci/changed-zones.mjs` (module import graph, suite labels, FULL on error/unknown/3000+ files), tested by `test-selection-matrix.mjs` (W149). It is ENFORCING on PRs today, not shadow; there is no five-class label and no `impact.json` evidence artifact | MISSING: docs-only regex via the workspace `changes` action; every code change runs every job |
| ci-required with legitimate-skip rules | PRESENT: `aggregate.sh` (selected but skipped = fail, unselected but ran = fail), unit-tested | PRESENT (workspace `aggregate` action, docs-only polarity test) |
| Full two-service suite (10 shards, prepared provider, timing-balanced) | PRESENT, job `two-service` aggregate exists but is NOT in `ci-required` needs; skipped on PRs the selection deems provider-neutral (W149) | n/a (the real pair runs in the marketplace repo) |
| Contract checks | PARTIAL: OpenAPI contract int specs (single and two-service), service-port contract int spec, `openapi-compat` PR job, pay-route regression (unit + two-service) | PARTIAL: OpenAPI contract int spec, signed-port commands contract int spec, handle-reads ratchet |
| Versioned consumer-driven marketplace-to-provider contract artifact, verified in both repos | MISSING | MISSING |
| Stack-free cross-service contract job | ADDED by this lane (below), report-only | n/a |
| Small real-pair smoke (`two-service-smoke`, 3 to 5 min) | MISSING | single-service `build-and-boot-smoke` exists (own DB, signed port call against a stub peer); that is not the real pair |
| Phase C comparison (7 days / 30 PRs, replay, seeded failures) | not started | not started |
| Phase D enforcement, `CI_IMPACT_MODE`, force-full | not started | not started |
`SEPARATION VERIFIED on TEST` (Phase A) is the coordinator's statement and was not re-verified here.

Deviation worth the coordinator's eye: the Option E memo says nothing selective before Phase C proof. Marketplace W149 selection already skips `two-service` on provider-neutral PRs (4 of 11 sampled successful PR runs ran no two-service shard). It was merged before this lane; it was not changed or reverted here.

## 2. Measured CI minutes (MEASURED, successful PR `ci` runs, 25 Dec 2026, job runner minutes summed; wall time includes queueing and is not reported as a CI speed figure)
| Run family | n | Runner minutes per run |
|---|---|---|
| Marketplace PR, full (ten two-service shards ran) | 7 | mean 111.3 (107.9 to 117.0) |
| Marketplace PR, selective (no two-service shards) | 4 | mean 37.1 (34.4 to 40.3) |
| Marketplace PR, docs-only | 1 | 19.3 |
| Provider-services PR | 10 | mean 22.0 (18.3 to 25.5) |
Source runs: marketplace 51715659320, 51700603057, 51696521756, 51696182052, 51694038031, 51692573013, 51688341164, 51688032432, 51687549533, 51671184392, 51652911919, 51652865007; provider 51718684669, 51718431272, 51718377904, 51715390034, 51702915004, 51702881014, 51702822554, 51699067455, 51696216370, 51695724572.

## 3. What was built: `contract-route-ownership` (marketplace PR, report-only)
Why this piece: the provider gateway rules in `service-route-map.json` are frozen in the marketplace repo, so no check compared them with what the provider really serves. A new provider-only module whose path is not in a frozen rule is a real 404 through the gateway (the 22 Dec class), and nothing static caught it before the two-service run.
- Inputs, both immutable: the provider's committed OpenAPI at the pinned `provider.ref` (one sparse-checked-out file, no live peer) and the marketplace controller scan (`routes()` of `gen-service-route-map.mjs`).
- Findings: `PROVIDER_OP_ROUTED_TO_MARKETPLACE`, `MARKETPLACE_ROUTE_ROUTED_TO_PROVIDER`. Per-service endpoints (`/health/service`, `/internal/ports/{port}/{op}`) are an exact reviewed exemption. Empty or truncated input exits 2 (fail closed).
- Report-only: job-level and step-level `continue-on-error`, not in `ci-required` needs. The full two-service job, shards, aggregate and the `changes` selection are untouched.
- Result on the real data (MEASURED locally and in CI): 0 findings at `provider.ref` and at provider main; one informational provider rule with no documented operation (`onboarding`). Mutation sweep over the real map: 71 of 84 single-rule removals are caught (the 13 not caught: `pay`, `kiorly-pay`, `admin/payments`, `admin/payouts`, `admin/fee-statements`, `admin/reconciliation/psp`, `me/payments`, `me/refunds`, `me/saved-methods`, `identity/authorize/product`, `identity/governance`, `admin/lab/facility-review/proposals`, `onboarding`: the scan shows a SHARED marketplace-side controller on those paths).
- Stated limit: the scan keeps paths only, not methods, and cannot see runtime wiring of SHARED controllers (the pay routes are SHARED in the scan although a service profile may not register them). The two-service pay-route regression remains the check for that. So the pay family, the exact 22 Dec defect class, is NOT caught by this static job; it stays covered only by the two-service pay-route regression. This job catches the other provider-only families (71 of 84 rules). It is a drift check, not a replacement for any existing test.

## 4. Before and after (MEASURED)
| | Before | After |
|---|---|---|
| New job runner minutes per PR run | 0 | 0.45 (job 27 s, 25 Dec run 51724748408), parallel to `static`, not on the critical path |
| Share of a full marketplace PR run (111.3) / a selective run (37.1) | n/a | about 0.4% / about 1.2% |
| Required-check surface | unchanged | unchanged (job is not required) |
No minute saving is claimed: this is a Phase B addition that buys earlier detection of one defect class, not speed.

## 5. What remains (in order)
1. Phase C evidence for this job: count findings and compare with two-service route failures for 7 days / 30 PRs; do not promote before.
2. Provider repo: the mirror check (provider OpenAPI vs the marketplace route map at the marketplace pin) is NOT built; it needs a provider-side owner and a pinned marketplace artifact (no live peer).
3. Versioned marketplace-to-provider consumer contract artifact in `kiorly-contracts` (design in `PHASE_B_DESIGN_2026-12-23.md` section 3.3), verified in both repos.
4. `two-service-smoke` (real pair, 3 to 5 min) per the design section 4, de-duplicating the boot with the shard job.
5. Classifier in shadow with `impact.json` (five classes, UNKNOWN to FULL) and a provider-side classifier; marketplace selection is already enforcing and needs the Phase C review described in section 1.
6. Decide whether the `two-service` aggregate belongs in `ci-required` (it is not today).

## 6. CI-12C evidence status (founder approval 26 Dec 2026, per coordinator message)
Selective PR CI stays; Phase C proof stays mandatory: seven days AND thirty PRs, shadow full-suite comparison on a representative sample (docs, UI, backend, shared library, API, database, financial, security-sensitive, cross-repo, ambiguous). Never claim proof complete before both the window and the sample are real.
| Item | Status (labels) |
|---|---|
| Deterministic classification, unknown fails closed to full | Marketplace: PRESENT in `changed-zones.mjs` (UNKNOWN/error/3000+ files = full), FIXTURE_TESTED by the selection matrix. Provider: MISSING. Five-class labels and `impact.json`: MISSING |
| Skipped-because-unaffected = pass, skipped-because-broken = fail | Marketplace `aggregate.sh`: PRESENT, FIXTURE_TESTED. Provider: workspace aggregate, docs-only polarity test |
| Non-bypassable checks (secrets, boundaries, data ownership, migrations) | Marketplace: always-on list (`gate secrets api static changes workspaces security-edge boot-check`) PRESENT. Financial and critical-authorization invariants as a named non-bypassable set: not verified here (UNVERIFIED) |
| Shadow full-suite comparison, window and sample | NOT STARTED. Window: 0 of 7 days. Sample: 0 of 30 PRs recorded with selected-vs-full results. Recorded so far: only the runner-minute baseline in section 2 (4 selective and 7 full marketplace PR runs, no comparison pairing) |
| Missed-regression response, rollback to conservative execution test | Not built or tested (needs `CI_IMPACT_MODE`/force-full from the Phase B design) |
| Metrics (P50/P95, queue wait, cache hit, flaky, missed-regression rate, lead time) | Only runner minutes measured here; queue wait is large and visible (this lane's own PR waited about 60 min for runners) but not yet recorded as a series |
This lane's new job is report-only evidence input for Phase C (artifact `contract-route-ownership`, per-PR findings), not a gate. Next owner steps: add the shadow-comparison recorder (selected vs full per PR, missed failures, false positives) and start the window clock only when it exists.
