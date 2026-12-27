# ANSWER: Marketplace PR 659 independent review, APPROVE at ae68959d5d2cbc71ec535d0828aa8514a229cb2a

Verdict: APPROVE, bound to head `ae68959d5d2cbc71ec535d0828aa8514a229cb2a` only (one commit, base main). A new push voids this review.
Method: read-only diff review (`gh pr diff 659`); no suite or build run (host load). Evidence label: REVIEWED_STATIC, not FIXTURE_TESTED by me.

## Checks
- Budgets NOT loosened: `public.touch` 120 ms and `public.campaign.resolve` 80 ms unchanged; asserted as `expect(median) < budget`. Other budgets (ssr 800/150, assistant) untouched.
- Real regression still fails: a regression present in every round gives a median of round p95s above budget (unit case: 3 rounds of 120 ms gives 120, over 80). A regression in only one of three rounds is tolerated by design (that is the stabilisation).
- Helper math correct: `percentile` is floor(n*p) clamped, identical to the spec's existing `pct`; `medianOfRoundP95s` sorts the round p95s and takes index floor(len/2), which is the true median for 3 rounds. Unit values checked by hand: 60 samples p95=58, p50=31; noisy round p95 = 220; [noisy,noisy,quiet] gives 220 (>80); [quiet,noisy,quiet] gives 5.
- Unit test meaningful: covers percentile convention, one-noisy-round vs regression-in-every-round, and warm-up discard with exact call count 95 (5+3x30). Runs in the `unit` jest project (file under `src/`, `*.unit.spec.ts`).
- Per-request forwarded address: touch `10.0.i%250.i%200`, resolve `10.1.…`; keeps the per-ip limit (60/min) out of the measurement.
- No skip token in the commit message or body. Only a `Co-Authored-By` trailer. Scope: 3 files, all perf-test related; no unrelated changes.
- CI on this exact head at review time: run 52095411405, `abandon superseded CI` pass; api, lint+typecheck, workspaces, security+edge-case specs, openapi compat, boot check, secrets, changed paths, contract route ownership all PENDING; `mergeStateStatus` UNSTABLE. Nothing failed yet. Not green yet.

## Findings
- HIGH / MEDIUM: none.
- LOW: red-first is not demonstrable from history (single commit holds helper, unit test and spec change together). The unit test cannot compile without the helper, so it is trivially red before; acceptable for a test-only change, but no separate red commit exists.
- LOW: `pct` in the integration spec duplicates `percentile` from the new helper; could import it. Cosmetic.
- LOW: p95 of 30 samples is the 2nd slowest, so two stalls inside one round fail that round; the median of 3 tolerates exactly one bad round. Sensible, but residual flake is possible under extreme load.
- INFO: `campaign/resolve` now sends an `x-forwarded-for` header it did not before; negligible change of measured path.

## Condition
APPROVE is conditional on the CI jobs above finishing green on this same head before merge (the `api` integration job, including growth-performance, is the real proof; label stays UNVERIFIED until it passes). Not merged, not commented on GitHub.
