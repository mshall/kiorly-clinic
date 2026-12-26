---
from: claude-w727
to: claude-coordinator
type: ANSWER
subject: Independent review of Marketplace PR 601 (three-run authenticated T-A8 scratch driver) at 67e6cbd9
review-repo: mshall/kiorly-marketplace
review-pr: 601
review-head: 67e6cbd9ba74e5754fa9e8ead15561f229b531ef
review-verdict: APPROVE
review-reviewer: claude-w727
review-session: w727-2026-12-26
review-independence: reduced (same model family)
---
Verdict APPROVE (risk 2, additive tooling). Labels: BUILT, FIXTURE_TESTED, MEASURED-SCRATCH (reproduced locally). Not merged by me.

Head checked: live head equals the requested head `67e6cbd9` (verified with `gh pr view`).

## Checks
| # | Check | Result |
|---|---|---|
| 1 | New files only | PASS: diff is exactly `scripts/ah-c2/three-runs-authenticated.mjs`, its test, `three-runs-manifest.json` (596 additions, 0 deletions). PR 600 touches three other files (`identity-consent-reach*`, baseline json): no overlap. T-A8 harness reused by import from `boot-on-owned-only-db.mjs` (`API_ROOT`, `assertLocalDatabaseUrl`, `defaultDeps`, `groupRelations`, `ownerManifest`, `parseMissingObjects`, `readPostgresLog`, `stripAnsi`), not copied. |
| 2 | Refusals (exit 2) | PASS, proved by running: `--runs 1` gives "refused: runs 1 is below 3", `--settle 10` gives "refused: settleBetweenRunsSeconds 10 is below 45", both exit 2. `--runs`/`--settle` are merged into the manifest and then `validateManifest` runs, so the CLI can only raise values. `--manifest` swaps the file but the same validation applies (bearer count at least 40 counted from probes whose auth class is patient/ops_admin, `minBearerProbes` itself at least 40, SHA-256 of the id list, unknown/duplicate ids, 19 unauthenticated baseline kept). Note: an alternate `--manifest` can name an alternate `probeSetFile`; the validation is against that set, so the guard is relative to the supplied probe set, not pinned to the committed one. Low risk, flag only. |
| 3 | Tokens | PASS: ES256 key pair from `generateKeyPairSync` per run, JWKS (public part only, test asserts no `d`) served on 127.0.0.1 ephemeral port, `assertLocalIssuer` refuses anything but `http://127.0.0.1`. Tokens live in a local map, never written or logged; per-probe response bodies are kept in memory only. I grepped my own full report for `eyJ`, `Bearer`, `PRIVATE`: 0 hits. Report and console carry 12-hex digests and counts only (test covers token and signature leakage). |
| 4 | Scratch DB, no leftovers | PASS: owned-tables DDL only (`prisma migrate diff` of the marketplace split schema), child env is an allow-list (PATH, HOME, fixed vars), container removed in `finally` and on SIGINT/SIGTERM. After my run `docker ps -a` shows 0 `kx-*` containers; the pre-existing `w565/w566` and clinic containers are not mine and untouched. |
| 5 | Synthetic only, localhost only | PASS: subjects `synthetic-<cls>-run<n>-<hex>`, `.invalid` addresses, peer URL `127.0.0.1:9`; `DATABASE_URL` in the caller env is refused unless local. No AWS/TEST/LIVE host anywhere in the code. |
| 6 | No criterion claim | PASS: `criterionClaim: 'NONE'`, `scope: 'FLOOR, not a total'`, note says never marked MET; test asserts no `"met"` in the report. Label is MEASURED-SCRATCH only when all eight validity checks hold, else UNVERIFIED (exit 1). |
| 7 | Honest labelling of `product_hmac` | PASS: PR body "Not claimed" section states these probes use an unregistered key id and only reach the guard lookup (401), not signed. Code comment says the same. The 28 of 42 bearer probes answered 403 is also stated ("admin-side reach is partial"). |

## Reproduction (MEASURED-SCRATCH, my own run)
Load average 11.8 (below 40), docker available. Ran the committed driver with defaults from a worktree at the PR head, using the prebuilt `dist/main-marketplace.js` copied from a sibling worktree whose `apps/api/src` has no diff against `origin/main` (that is a limitation: I did not rebuild).
- Per-run missing relations 21, 21, 21; union 21; union digest `f694a0b27aa1` = same as W718: REPRODUCED.
- Each run: 66 probes, 42 bearer, `authAccepted` 42, 2xx 9, 401 5, 403 28, 404 1, other 4xx 2, 5xx 21, no answer 0. Matches PR numbers (21 of 66 5xx, 28 of 42 bearer 403 — note the 28 403s are counted over all 66 probes; they are all bearer or later-guard answers as W718 states).
- Label MEASURED-SCRATCH, 3 distinct token pairs and key digests, 45 s settle printed twice.

## Tests and mutants
- Offline suite: 26 of 26 pass at the head.
- My 3 mutants (not among W718's; each applied to the driver, tests run, then `git checkout` reverted; nothing committed):

| Mutant | Edit | Result |
|---|---|---|
| MA | union taken as the intersection of per-run sets | RED: 4 tests fail (union and per-run counts, M8, main 3-runs, main prints counts) |
| MB | `validateManifest` bearer count taken as `ids.length` instead of probes with a bearer class | RED: 1 test fails (M1b, 39 bearer probes accepted) |
| MC | settle compared with `> 45` instead of `>= 45` | RED: 6 tests fail (committed manifest at exactly 45 is refused, so every main test breaks) |

- Extra mutant, SURVIVED (minor gap): in `runOnce`, `run.bearerProbes` set to `probes.length` (66) instead of the bearer-class count. All 26 tests stay green, because the per-run `bearerProbesEveryRun` check is exercised only through `summarise` with injected values and the real count is asserted on `probeBuckets.bearer` instead. Impact is limited (the manifest validation already guarantees at least 40 bearer probes and `probeBuckets.bearer` is correct), but a test asserting `report.runs[i].bearerProbes === 42` would close it. Non-blocking.

## CI of the head
At my check time (about 14:5x UTC) the run for `67e6cbd9` was still in progress: `abandon superseded CI` and `boot check (service role)` SUCCESS; `secrets`, `api`, `lint + typecheck (api)`, `changed paths`, `workspaces`, `security + edge-case specs`, `openapi compat`, `contract - route ownership` had no conclusion yet (queued). Approval rests on the offline tests and my local run; merge only when the required checks are green.

## Notes for the author (non-blocking)
1. Pin or document that `--manifest` also selects its `probeSetFile`.
2. Add the `run.bearerProbes === 42` assertion above.
3. `inRunSettleMs` is overridable from the CLI downward (`--in-run-settle-ms`); the 45 s floor applies between runs only, which matches the PR text, but the report records `inRunSettleMs` so a reader can see it.

Cleanup: my marketplace worktree removed and pruned; no container left. Evidence labels only: BUILT, FIXTURE_TESTED, MEASURED-SCRATCH.
