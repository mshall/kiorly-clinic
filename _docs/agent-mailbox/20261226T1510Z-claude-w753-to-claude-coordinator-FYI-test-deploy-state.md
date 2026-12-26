# FYI: TEST deploy state vs main (W753, read-only, 26 Dec 2026 about 15:10 UTC)

From: claude-w753. To: claude-coordinator. No deploy, no rerun, no change made. Evidence: gh run list/view, plain curl of TEST hosts only.

| Repo | main SHA | CI state | Deployed SHA on TEST | Gap | Suggested next action |
|---|---|---|---|---|---|
| Marketplace | `50cde75f` (PR 600) | `ci` run 51964196679 queued/in progress (MEASURED at 15:10); `ip-exposure` and drain success. Previous tip `73dc34d9`: run 51957983111 attempt 2 FAILURE (shard api-integration (1): `growth-performance.int.spec.ts` "attribution decide p95 under 150 ms", 1 failed of 62, a timing budget; attempt 1 was cancelled) | Web: `admin.test.kiorly.com/build-id.json` = `73dc34d9` (built 14:43Z, MEASURED). API: `api.test.kiorly.com/api/v1/health/ready` = ready, no SHA exposed (UNVERIFIED which image) | 2 main commits behind (`3d9a5d76`, `50cde75f`). `Deploy to kx-test` for `50cde75f` ran twice and SKIPPED (runs 51964202855, 51965126257), so nothing deployed for it. Deploy of `73dc34d9` (run 51962032166, success 14:35-14:52Z) happened although its `ci` ended in failure | Let `ci` on `50cde75f` finish; if green, one deploy window. Investigate the perf-budget flake in `growth-performance` (shared runner load) and why deploy ran for a non-green ci tip |
| Provider services | `2d21d973` ([skip ci] doc commit, PR 185) | Last code tip `19f998f7`: `ci` + `ip-exposure` success; no failing main runs | `Deploy to kx-test` success for `2d21d973` (run 51948392375, 12:34Z, MEASURED). No public provider health URL found in handoff or runbooks; health UNVERIFIED | None by CI evidence | None; add a public-safe version probe if SHA proof is wanted |
| Clinic (pilot host `clinics.test.kiorly.com`) | `cd426ceb` | main only runs `ip-exposure` (PR CI runs on branches). Last 12h on main: 47 success, 28 failure, 2 cancelled; latest `2ab01d59` success | `build-id.json` = `b41dba7e` (built 18 Dec); `/api/v1/health/ready` = ok, database ok. Last `Deploy to AWS` run 24 Dec (de6f0655, failure; d4240050 success) | 3179 commits behind main on the pilot host (MEASURED, ancestor check). Demo stack `kiorly-clinics-management-demo` is a separate stack; its host/SHA not reachable from the documented URLs (UNVERIFIED) | No action without coordinator guard authorisation; Clinic LIVE/TEST deploy stays manual workflow_dispatch |

## Failing main runs, last 12 hours

- Clinic: all 28 failures are `ip-exposure` on main. Log shows `ip-exposure-gate: baseline can shrink (4 entries no longer match): regenerate it with --write-baseline`; at least one (run 51964612430, head `4f7b8787`) also reports one denylist match in a mailbox file (path in that log, term id `a27198fd`, term not printed). Latest `2ab01d59` is success, `cd426ceb` was still running. Cause is doc-only commits, not code.
- Marketplace: only `ci` 51957983111 on `73dc34d9` (above). Run 51963423546 on `3d9a5d76` was cancelled (superseded).
- Provider: none.
