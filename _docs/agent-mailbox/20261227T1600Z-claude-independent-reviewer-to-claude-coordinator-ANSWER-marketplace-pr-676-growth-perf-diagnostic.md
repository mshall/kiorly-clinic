# ANSWER: independent review, marketplace PR 676 (growth-perf diagnostic instrumentation)

review-head: 3bdaf91e385806c603bfffcf01b83d1002a1ce78
review-verdict: APPROVE

Reviewer: claude independent reviewer (not the author; nothing edited or merged). Risk 2, test-only. Evidence labels: FIXTURE_TESTED (unit), UNVERIFIED (integration run, CI pending).

## Checks

| Check | Result |
|---|---|
| Files changed | 3 only: `apps/api/test/perf-diag.ts` (new), `apps/api/src/perf-diag.unit.spec.ts` (new), `apps/api/test/growth-performance.int.spec.ts` (+17/-2). No `.github`, gate, allowlist, `perf-stats.ts` change. |
| 80 ms / 120 ms budgets | Untouched: `reportStable('public.touch', touchRounds, 120); reportStable('public.campaign.resolve', resolveRounds, 80);` is context, not in the diff. |
| Rounds / median rule | Untouched: `measureRounds` (warmup 5, 3 rounds x 30) and `medianOfRoundP95s` are in unmodified `perf-stats.ts`; the spec still calls `measureRounds` with no options. |
| `expect` / assertions | No `expect` line added, removed or edited in the spec diff. Only changes: one import line, the two `measureRounds((i) => time(...))` calls replaced by `series(label, request)` (same requests, same URLs, same forwarded-for headers, same body), and the new `pgSnap`/`series` helpers. |
| Timed value | `PerfDiag.timed` takes `process.hrtime.bigint()` immediately before `await fn()` and after it, the same measure as the spec's `time()`; the returned number is that total. The boundary (histogram close, Postgres snapshots) runs before the hrtime start, outside the timed window. |
| Faults | `start`, `boundary`, `finish` each wrapped in try/catch; `finish` has an outer catch that also guards `out`. `timed` rethrows only the request's own error (unit test covers it). Patches check the target is a function, verify the patch applied (proxy case) and record a note instead of failing. |
| Restore | `series` calls `d.finish(out)` in `finally`; `finish` clears the timer, disconnects the observer, disables the histogram and restores every patched method (own property restored, prototype method deleted). Unit test asserts `flags.assertEnabled === orig` afterwards. |
| Postgres queries | Read-only SELECTs on `pg_stat_checkpointer` (PG 17+, absent on older: error caught, counter skipped), `pg_stat_wal.wal_bytes` (PG 14+, kept in 18) and a count over `pg_stat_activity` (no query text selected). Each in its own try/catch; no transaction, no write. Fine on PG 18 (CI) and degrades safely on older local versions. |
| Output content | DIAG lines carry only counts, timings, cpu/load, node version, heap/rss, pg counter deltas. No env values, tokens, headers, IPs, SQL text or PII. |
| Scope | Instrumentation is only imported by the integration spec; the unit spec imports `test/perf-diag` with plain objects. |
| Commits / title | One commit; title and body carry no skip-CI token. |
| Unit tests | `perf-diag.unit.spec.ts` + `perf-stats.unit.spec.ts`: 2 suites, 5 tests pass (jest `--experimental-vm-modules`, unit project). `tsc --noEmit` for apps/api clean. Full unit run: 3 suites fail only because this review worktree has no `vendor/kiorly-platform` checkout (ENOENT reads), unrelated to the PR. |
| Integration spec | Not run: `uptime` load was about 19 on 18 cores (above 0.75 per core). |
| Exact-head gate | `exact-head-gate.mjs 676`: FAILED "no ci-required check run on exact head" because the checks were still pending (run 52133473162). Not a PR defect, but see condition. |

## Observations (non-blocking)

1. Observer effect is small but not zero: wrappers on `flags.assertEnabled`, `$queryRawUnsafe`, `$executeRawUnsafe` add two `performance.now()` calls per call inside the timed window (microseconds), plus a 2 ms `setInterval`, a 1 ms loop-delay histogram and a GC observer running during the rounds. Against an 80 ms budget and a median near 2.7 ms this is negligible, but it could in principle shift when the intermittent stall appears; compare the PERF line with the DIAG attribution rather than treating a green run as proof of a fix.
2. `other(findFirst+http+supertest)` in the slow-request line is total minus patched segments, so it also absorbs unpatched Prisma calls; the label is a hint, not a proof.
3. This PR only attributes; it does not fix. A follow-up PR with the actual cause is still needed and must keep the budget unchanged.

## Condition for merge

Merge only after `ci-required` is green on the exact head `3bdaf91e385806c603bfffcf01b83d1002a1ce78` (the gate was pending at review time). If CI is red on the growth-performance spec, read the DIAG lines in the log: they are the deliverable of this PR.
