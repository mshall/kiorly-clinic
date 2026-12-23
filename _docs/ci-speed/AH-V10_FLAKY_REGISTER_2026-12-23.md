# AH-V10 — flaky test register (23 Dec 2026)

Owner: deepseek (sharding, flaky). Status: OPEN register (docs only; no gate change, no allowlist, no retry policy change).
Baseline for the flaky rate target: `_docs/ci-speed/CI_SPEED_LOG.md` — "Flaky rate: not isolated"; target from ADDENDUM_01 is flaky <0.5%.

| id | repo | test | symptom / evidence | root cause | status | fix / evidence |
|---|---|---|---|---|---|---|
| FL-01 | kiorly-clinic | `e24-price-publish-concurrency` | intermittent concurrency failure on price publish | explicit-`validFrom` path left `validFrom` stamped outside the lock (audit AH-V10a `clock-before-lock`) | **FIXED** | `95842ba9` (AH-V10a e24 price-publish flake root cause, validFrom stamped under lock) |
| FL-02 | kiorly-marketplace | `passport-care` last-slot race | P2028 lock timeout under concurrency (W30 / V10a) | last-slot race in the two-service passport-care path | **OPEN** | W30 PR (open, held); not merged |
| FL-03 | kiorly-marketplace | `apps/api/test/passport-v2-g4.int.spec.ts` s09 | `expect(JSON.stringify(pub)).not.toMatch(/rev1\|ed1\|createdBy/)` failed in #472 api-integration (2) job 158265220592 when the random service UUID contained `ed1` (received `kx_svc_…`); 37 passed, 1 skipped | the regex runs over values (random UUIDs) not only field names | **OPEN** | none yet; fix = narrow the assertion to the field names / keys (not the serialized body), or escape; needs a marketplace test change (deepseek owns the finding, aa724's lane is gone) |

## Rule for adding a row (proposed, for coordinator sign-off)
- A row needs: repo, test, evidence (run id / job id), symptom, root cause (or UNKNOWN), owner, status, fix commit.
- A flake is never "fixed" by an allowlist, a blanket retry, a gate weakening or a skip; a retry is only diagnostic (classify once; both results recorded).
- Status flow: OPEN → FIXED (commit) → CONFIRMED (no recurrence over the next 10 comparable runs).
- Flaky rate denominator: primary-CI completed runs; count a test as flaky only when it both failed and passed on unchanged code (rerun evidence).
- This register is the single place; CI_SPEED_LOG links it (no second scheduler).

## Sharding status (the other half, from W19-W21 on main)
- W20 landed: `a77380d0` sharded Clinic CI test into parallel jobs (same coverage, `CI test` aggregate kept) + `bf91538a` AH-V1c integration shard rebalance from measured per-file durations; weights file `scripts/ci/shard-weights.json`, planner `scripts/ci/shard-tests.mjs` (test exists).
- Dynamic sharding next (assessment, not started): the weights are static from one measurement; a refresh from recent per-file durations is the next step (same script + weights JSON, no new scheduler). Remote caching / test DB optimization (aa724's side) not touched.
