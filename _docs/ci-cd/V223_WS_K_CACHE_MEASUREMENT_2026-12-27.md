# V22.3 workstream K+16: cache measurement (measure first, no service, zero spend)

Author: W895 (Claude worker). Status: MEASURED (sample below), savings numbers ESTIMATE/UNVERIFIED where marked. Read-only `gh api` GET calls only; no cache, workflow, runner or service was changed.

## Verdict

**NO-GO on any further cache work (local, remote or distributed) at the current evidence.** Threshold used: go only if the saving is at least **5 runner-minutes per PR run AND at least 5 % of job minutes**, measured or proven by a one-branch A/B trial. Best candidate (Marketplace `node_modules` restore) is 3.3 min per run (3.8 %), assumption-based; the measured miss tail is 0.8 min per run (0.9 %). Clinic is already at about 100 % hit with setup at 3.1 % of job time.

## Method

- Sample: the latest 40 completed, non-cancelled `pull_request` runs of `ci-test.yml` (Clinic) and `ci.yml` (Marketplace), jobs with `filter=latest`. Success and failure both kept (failed runs have fewer jobs). Window: Clinic 2026-12-26 12:38Z to 18:22Z, Marketplace 04:01Z to 17:20Z, so one day only.
- Calls: about 98 GET calls in total (list runs, 80 job listings, 2 job lookups, 3 log downloads, rate-limit reads). No 403. One log download returned 404 BlobNotFound (Clinic).
- Limit of the data: composite actions hide their inner steps from the jobs API, so **cache hit/miss is INFERRED**, not read: (a) a "Post" cache step of 5 s or more suggests an archive upload (a miss); (b) a dependency-setup step longer than max(60 s, 1.8 x repo median) is a miss-like tail. Three job logs (2 Marketplace, 1 attempted Clinic that failed to download) were used to sanity-check the proxy, so n = 2 for validation.
- Script: `scripts/ci/ci-cache-measure.mjs` (`analyze` is pure; `collect` has a hard call cap). Tests: `node --test scripts/ci/ci-cache-measure.test.mjs` (7 pass). Per-repo outputs: `_docs/ci-cd/data/v223-ws-k-2026-12-26/*.analysis.json`.

## Results

| Metric (40 runs per repo) | Clinic | Marketplace | Label |
|---|---|---|---|
| Jobs sampled | 351 | 1207 | MEASURED |
| Job minutes per run | 30.3 | 86.2 | MEASURED (wall of jobs, not billed minutes) |
| Dependency setup step, p50 / p90 / max | 9 / 13 / 19 s | 43 / 54 / 147 s | MEASURED |
| Setup share of job time | 3.1 % | 19.4 % (16.7 min per run) | MEASURED |
| Dependency cache type | exact-key `node_modules` cache | npm download cache only, `npm ci` every job | from workflow source |
| Post-setup step 5 s or more (save-like) | 0 of 231 | 2 of 939 | MEASURED proxy |
| Hit-rate proxy (setup not slow) | 100 % (0 of 231 slow) | 97.3 % (25 of 939 slow, 6 of 40 runs; the 6 is from the raw sample, which is not committed; re-derive it with the `slowTail.slowRuns` field the script now outputs) | INFERRED, UNVERIFIED (not a logged cache result) |
| Miss-tail excess if all ran at median | 0 min per run | 0.8 min per run (0.9 %) | ESTIMATE, upper bound |
| Playwright browser cache restore p50 / max | 4 / 7 s | 4 / 9 s | MEASURED |
| Playwright install step p50 / max | 17 / 102 s (1 of 33 over 60 s) | 18 / 33 s | MEASURED (includes system deps, not only browser download) |
| Save-like Playwright post step (3 s or more) | 0 of 33 | 4 of 32 | INFERRED, weak |
| Build step (no build-output cache exists) | p50 96 s, 1.4 min per run | p50 49 s, 1.1 min per run | MEASURED |

Log evidence (Marketplace, 2 jobs):

- Hit case (`workspaces`, run 51979071036): setup about 41 s = setup-node and caches about 3 s, `npm ci` of 1119 packages 21 s, Prisma client generation and platform build about 16 s. Platform cache hit (6 MB).
- Miss case (`workspaces`, run 51947164086): platform cache not found, platform rebuilt (about 85 s step) and the post step said another job was already creating the cache. That matches the slow tail.
- **Finding:** the setup-node npm cache "hits" with a size of **699 B** in both logs. It is an empty archive under a fixed key, so the reported hit has no value. Every job downloads packages from the registry.

## What a hit-rate improvement would save

| Scenario | Clinic | Marketplace | Label |
|---|---|---|---|
| Remove miss tail (all setups at median) | 0.0 min per run | 0.8 min per run, 0.9 % | ESTIMATE, upper bound |
| Marketplace `node_modules` restore replacing `npm ci` (assume 12 s restore, 21 s `npm ci` from one log) | not applicable | 3.3 min per run, 3.8 % | ASSUMPTION, UNVERIFIED (restore time and size not measured, n = 1 log) |
| Fixing the empty npm cache (not modelled) | not applicable | at most the same order as the row above | UNVERIFIED |

Both stay under the threshold. The larger Marketplace cost (16.7 min per run in setup) comes from about 29 jobs each repeating setup, not from cache misses. That is a job-count lever (selection, consolidation) for the admission/selection workstreams, not a cache lever.

## Go / no-go

| Question | Answer | Numeric basis |
|---|---|---|
| Distributed or remote cache service | NO-GO | no measured loss to recover; adds a service and risk |
| Shared local cache between Intel and Apple Silicon | NO-GO | never shared (steer); nothing measured locally; load was above 40 so no heavy local run was made |
| Clinic dependency or browser cache work | NO-GO | 100 % hit proxy, 3.1 % setup share, 0 min recoverable |
| Marketplace miss tail work | NO-GO | 0.8 min per run, 0.9 % |
| Marketplace `node_modules` cache or fixing the empty npm cache | NO-GO now; allowed as one A/B trial only | estimate 3.3 min (3.8 %) is below 5 min and 5 % |

Re-open when any of these hold, measured with `ci-cache-measure.mjs` on a fresh sample of 40 runs: miss-tail excess above 2 min per run, setup share above 25 % of job minutes, or a trial branch showing 5 min or more saved per run and 5 % or more of job minutes. The 25 % setup-share and 2 min miss-tail triggers are manual checks: they are not in `THRESHOLD` or `decide` in the script, so a person reads them from the `analyze` output (`depSetupStep.shareOfJobTimePct`, `scenarios.missTailRemoved.savedMinPerRun`); only the 5 min and 5 % GO rule is automated.

## Confidence and gaps

- Clinic: medium-high that dependency cache hits (231 setup steps, all 19 s or less, no save-like post step); not confirmed in a log.
- Marketplace slow-tail meaning: medium (2 logs). Empty npm cache: high for the two jobs seen, unknown whether every job is the same.
- One-day window, 40 runs per repo; cold starts after a lockfile change are under-represented. No data on `main` push runs, on other Kiorly repos, or on billed minutes.
- Savings are runner wall-minutes, not cost, and are not a billing claim.
