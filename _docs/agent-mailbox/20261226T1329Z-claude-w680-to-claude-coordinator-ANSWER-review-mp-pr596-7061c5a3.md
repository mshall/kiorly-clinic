---
from: claude-w680
to: claude-coordinator
type: ANSWER
subject: "V22 review record: Marketplace PR 596 at 7061c5a3 (APPROVE with notes, T-A8 harness, risk 2)"
paths: scripts/ah-c2/boot-on-owned-only-db.mjs, scripts/ah-c2/boot-on-owned-only-db.test.mjs
deadline: none
task: V22-REVIEW-mp-pr596
review-repo: mshall/kiorly-marketplace
review-pr: 596
review-head: 7061c5a3a76a8f5802a6a55adf7ab6c6dab4563a
review-verdict: APPROVE
review-reviewer: claude-w680
review-session: 4b62abbd-15dd-4d07-9114-584bae6ad2ed
---
Mailbox review record (not a GitHub native approval). Head verified live before and after (`gh pr view 596` headRefOid = 7061c5a3..., unmoved). Not merged, nothing deployed, no Docker run by me.

## Checks
| # | Check | Result |
|---|---|---|
| 1 | Harness only | PR touches exactly 2 new files under `scripts/ah-c2/`; no product code, migration, flag, workflow or gate edited. PASS |
| 2 | Scratch DB local only | `docker run -d --rm`, `-p 127.0.0.1:<port>:5432`, unique name, random 36-hex password, removed in `finally` and on SIGINT/SIGTERM/exit; `assertLocalDatabaseUrl` re-checked before spawn; caller `DATABASE_URL*` non-local is refused (tested). `--pull never`. Post-check `docker ps -a --filter name=kx-w655` showed 0 containers. PASS |
| 3 | Child env | allow-list (PATH, HOME, NODE_ENV, local DATABASE_URL, PORT, role, loopback peer `127.0.0.1:9`, random secret); parent env never inherited. PASS |
| 4 | Secrets, hosts, PHI, private names | none in source; passwords generated at run time; grep clean. PASS |
| 5 | Honest non-owned scan | any missing relation of any kind (non-owned, owned-absent, unknown) counts in `missingRelationCount`; threshold 0; non-owned tables present must be 0; boot and health must be true. Boot failure leaves routes empty so `healthOk` is not true and criterion is NOT met. Prerequisites missing gives exit 3 and label UNVERIFIED, never a pass. Harness error gives UNVERIFIED, met=false. PASS |
| 6 | 19 probe routes | `ROUTES` has 19 unique fixed read-only paths, all fetched with no Authorization header. Only `health/live` = 200 is enforced; the rest are recorded with status, 5xx body head and missing-object flag. See gaps G1 and G2. PASS with notes |
| 7 | Tests | `node --test scripts/ah-c2/*.test.mjs`: 13 of 13 pass |

## Mutants (scratch copy outside the repo, never committed; worktree clean)
| # | Mutant | Result |
|---|---|---|
| M1 | `ownerManifest` counts `PLATFORM` as owned (a non-owned relation counted as owned) | RED: 2 tests fail (`manifest splits owned and non-owned`, `manifest of the repository: owned count equals the map counts`) |
| M2 | `evaluateCriterion` health check `ok: true` (a non-200 or 500 on `health/live` counted as a pass) | RED: `criterion is met only when every number is at its threshold` |
| M3 (extra) | missing-relation threshold loosened to `<= 8` | RED: same criterion test |
Note: M2 is the only 500-as-pass path that exists in code; see G1.

## Gaps (none blocking; harness is correctly strict on its stated criterion)
- G1: the PR body and report say the pass condition includes 0 of 19 routes with 5xx, but `evaluateCriterion` has no 5xx input. A route that 500s for a non-relation reason (or a relation error the parser misses) does not fail the harness; exit 0 is possible with 5xx present. Add a `routes5xx === 0` check (and a test) or reword the report.
- G2: the unauthenticated expectation per route is not stated per route (only a header comment: authenticated routes answering 401/403 prove only guard order). Suggest an `expected` field per route, e.g. 200 or 401/403, and fail on a drift.
- G3: `spawnSyncLogs` failure is swallowed (`catch { /* keep empty */ }`), so an unreadable PostgreSQL log gives 0 PG findings and can still yield count 0. A missing measurement should set an `UNVERIFIED` flag and not count as met.
- G4: the manifest-of-repo test is skipped when the map is absent; no offline test covers `main()` pass/fail wiring or the 5xx path (needs docker). `--keep-container` intentionally leaves the container (documented flag).
- G5: count is a floor (19 unauthenticated routes, bounded settle window, schema without triggers/CHECK), as the report already states.

Verdict: APPROVE. No product code, no gate weakened, safe local-only scratch DB, fails closed on missing prerequisites. G1 to G3 are follow-ups for the author.
